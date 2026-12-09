import { useEffect, useRef, useState, type ReactNode } from "react";
import { AvatarStage } from "../character/AvatarStage";
import { LABELS } from "../character/config";
import { desktop } from "../desktop";
import { LANGUAGES, type LangId } from "../learning/content";
import type { useTeacher } from "../learning/ui/teacher";
import { useTeacherVoiceInstall } from "../learning/ui/useTeacherVoiceInstall";
import type { Prefs } from "../state/settings";
import { aiAnswerToLocal, buildConversationRequest, remember, type Turn } from "./askAi";
import { answerConversation } from "./conversation";
import { modelExercise, respondToRepeat, type Exercise, type PracticeTurn } from "./guidedPractice";
import { LessonBoard } from "./LessonBoard";
import { parseCommand, type LocalAnswer } from "./qa";
import { readingMs, type Utterance } from "./script";
import { selectedTeacherPrefs, TEACHERS, teacherPrefs } from "./teachers";
import { useClassVoice } from "./useClassVoice";
import "../styles/classroom.css";

/** "Which language do you want to learn?": one teacher card per language */
export function TeacherPicker({ value, onPick, prefs }: { value: LangId | null; onPick(l: LangId): void; prefs: Prefs }) {
  return (
    <div className="teacher-cards" role="radiogroup" aria-label="Which language do you want to learn?">
      {(Object.keys(TEACHERS) as LangId[]).map((l) => {
        const t = TEACHERS[l];
        return (
          <button key={l} role="radio" aria-checked={value === l} className={value === l ? "teacher-card on" : "teacher-card"} onClick={() => onPick(l)}>
            <AvatarStage character={teacherPrefs(prefs.character, l)} expression="idle" cloud={null} className="card-stage" />
            <strong>{LANGUAGES[l].name}</strong>
            <span className={`script-${l}`}>{LANGUAGES[l].nativeName}</span>
            <small>{t.name} · {t.blurb}</small>
          </button>
        );
      })}
    </div>
  );
}

interface Props {
  lang: LangId;
  prefs: Prefs;
  teacher: ReturnType<typeof useTeacher>;
  voiceOptions: ReactNode;
  onLanguage(lang: LangId): void;
}

interface Reply {
  lines: Utterance[];
  exercise?: Exercise;
}
const practiceReply = (turn: PracticeTurn): Reply => ({
  lines: turn.lines.map(({ utterance }) => utterance),
  exercise: turn.exercise,
});

export function Classroom({ lang, prefs, teacher, voiceOptions, onLanguage }: Props) {
  const character = selectedTeacherPrefs(prefs.character);
  const speaker = LABELS.chibi[character.chibi];
  const name = LANGUAGES[lang].name;
  const [answer, setAnswer] = useState<LocalAnswer | null>(null);
  const [caption, setCaption] = useState("");
  const [typed, setTyped] = useState("");
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [needsVoice, setNeedsVoice] = useState(false);
  const [dialogue, setDialogue] = useState<{ id: number; speaker: string; text: string; learner: boolean }[]>([]);
  const transcript = useRef<HTMLOListElement>(null);
  const follow = useRef(true);
  const nextLine = useRef(0);
  const generation = useRef(0);
  const history = useRef<Turn[]>([]);
  const exercise = useRef<Exercise>();
  const waiter = useRef<{ start(): void; finish(): void } | null>(null);
  const voiceInstall = useTeacherVoiceInstall(lang, teacher);
  const { onSpeech, stop: stopSpeech } = teacher;
  const target = answer?.say.find(line => line.voice === "target");

  useEffect(() => {
    const list = transcript.current;
    if (list && follow.current) list.scrollTop = list.scrollHeight;
  }, [dialogue]);
  useEffect(() => onSpeech(event => {
    if (event.type === "start") waiter.current?.start();
    if (event.type === "end") waiter.current?.finish();
  }), [onSpeech]);
  useEffect(() => () => {
    ++generation.current;
    stopSpeech();
    waiter.current?.finish();
  }, [stopSpeech]);

  const addLine = (text: string, learner = false) => {
    const line = { id: ++nextLine.current, speaker: learner ? "You" : speaker, text, learner };
    setDialogue(lines => [...lines, line].slice(-120));
  };

  const speak = (line: Utterance): Promise<boolean> => new Promise(resolve => {
    let started = false;
    let timer = 0;
    const wait = {
      start: () => { started = true; },
      finish: () => {
        if (waiter.current !== wait) return;
        window.clearTimeout(timer);
        waiter.current = null;
        resolve(started);
      },
    };
    waiter.current = wait;
    setCaption(line.text);
    addLine(line.text);
    const ok = line.voice === "target" ? teacher.say(line.text, lang, { rate: line.rate }) : teacher.sayNative(line.text);
    if (!ok) wait.finish();
    else if (waiter.current === wait) timer = window.setTimeout(() => {
      stopSpeech();
      wait.finish();
    }, readingMs(line.text, line.voice) * 3 + 16000);
  });

  async function prepareReply(question: string, isCurrent: () => boolean, guided: boolean): Promise<Reply | undefined> {
    if (!isCurrent()) return;
    setNotice("");
    setNeedsVoice(false);
    voiceInstall.clearNote();
    addLine(question, true);
    const command = parseCommand(question);
    const wantsPractice = /^(?:let me (?:try|repeat|say it)|my turn|can i (?:try|repeat|say it))[.!?]*$/i.test(question);
    if (target && (command === "repeat" || command === "slower" || wantsPractice)) {
      const model = command === "slower" ? { ...target, rate: .65 } : target;
      return guided ? practiceReply(modelExercise({ model })) : { lines: [model] };
    }

    const previous = history.current;
    let result = answerConversation(question, lang, previous);
    let failure = "";
    if (!result && desktop) {
      const status = await desktop.envStatus().catch(() => null);
      if (!isCurrent()) return;
      if (status?.ai.ready) {
        const reply = await desktop.languageAsk(buildConversationRequest(question, lang, previous));
        if (!isCurrent()) return;
        if (reply.ok) result = aiAnswerToLocal(question, reply);
        else failure = reply.message;
      }
    }
    history.current = remember(previous, { role: "user", text: question });
    if (!result) {
      return { lines: [{ id: "conversation:unavailable", voice: "native",
        text: failure || "I can help with everyday phrases such as good morning. For other questions, connect an AI provider in Settings." }] };
    }
    history.current = remember(history.current, {
      role: "assistant",
      text: [result.text, result.slide.main, result.slide.meaning].filter(Boolean).join(" ").slice(0, 600),
    });
    setAnswer(result);
    const sample = result.say.find(line => line.voice === "target");
    if (!sample || !guided) return { lines: result.say };
    const exerciseReply = practiceReply(modelExercise({ model: sample }));
    return { ...exerciseReply, lines: [...result.say.filter(line => line.voice === "native"), ...exerciseReply.lines] };
  }

  async function playReply(reply: Reply, isCurrent: () => boolean): Promise<void> {
    for (const line of reply.lines) {
      if (!isCurrent()) return;
      const played = await speak(line);
      if (line.voice === "target" && !played) {
        if (isCurrent()) setNeedsVoice(true);
        return;
      }
    }
    if (isCurrent() && reply.exercise) {
      exercise.current = reply.exercise;
      voice.armRepeat(reply.exercise.model.text);
    }
  }

  const voice = useClassVoice<Reply>(prefs, lang, {
    ask: (question, isCurrent, stop) => {
      if (parseCommand(question) === "pause") { stop(); return Promise.resolve(undefined); }
      return prepareReply(question, isCurrent, true);
    },
    speak: playReply,
    onRepeat: result => {
      if (result.text) addLine(result.text, true);
      const active = exercise.current;
      exercise.current = undefined;
      return active ? practiceReply(respondToRepeat([], active, result)) : undefined;
    },
    pause: () => {
      exercise.current = undefined;
      stopSpeech();
      waiter.current?.finish();
    },
  });

  async function ask(question: string) {
    const stamp = ++generation.current;
    const isCurrent = () => stamp === generation.current;
    setWorking(true);
    try {
      const reply = await prepareReply(question, isCurrent, false);
      if (reply && isCurrent()) await playReply(reply, isCurrent);
    } catch {
      if (isCurrent()) setNotice("The teacher could not answer. Try asking again.");
    } finally {
      if (isCurrent()) setWorking(false);
    }
  }

  function playSample(model: Utterance, practice: boolean) {
    setNeedsVoice(false);
    voiceInstall.clearNote();
    if (voiceOn || practice) {
      void voice.start(practice ? practiceReply(modelExercise({ model })) : { lines: [model] });
      return;
    }
    const stamp = ++generation.current;
    setWorking(true);
    const isCurrent = () => stamp === generation.current;
    void playReply({ lines: [model] }, isCurrent).finally(() => { if (isCurrent()) setWorking(false); });
  }

  const voiceOn = voice.phase !== "off";
  const canPlay = !working && !voiceInstall.pending && (!voiceOn || voice.phase === "listening");
  const phaseMessage = voice.phase === "starting" ? "Opening the microphone…"
    : voice.phase === "transcribing" ? "Transcribing…"
    : voice.phase === "thinking" || working && !teacher.speaking ? "Thinking…"
    : voice.phase === "speaking" ? `${speaker} is replying…`
    : voice.phase === "listening" ? (voice.repeatPhrase ? "Say the phrase, then pause." : "Ask anything about the language.")
    : prefs.speechEngine === "cloud" ? "Voice transcription uses Groq." : "Voice transcription stays on this PC.";

  return (
    <section className="classroom classroom-conversation" style={{ ["--board-accent" as string]: TEACHERS[lang].board.accent }}>
      <header className="class-scene-head">
        <div><h1>{name} with {speaker}</h1><p>Ask how to say a word or sentence.</p></div>
        <div className="row">
          <label className="learn-character">Language
            <select value={lang} onChange={event => onLanguage(event.target.value as LangId)}>
              {(Object.keys(LANGUAGES) as LangId[]).map(id => <option key={id} value={id}>{LANGUAGES[id].name}</option>)}
            </select>
          </label>
          <details className="learning-options" onToggle={event => { if (event.currentTarget.open && voiceOn) voice.stop(); }}>
            <summary>Voice options</summary>
            <div className="learning-options-body">{voiceOptions}</div>
          </details>
        </div>
      </header>

      <div className="classroom-split">
        <div className="class-lesson-side">
          <div className="class-desk-scene">
            <AvatarStage character={character}
              expression={voice.phase === "listening" ? "listening" : voice.phase === "thinking" ? "thinking" : teacher.expression}
              cloud={null} className="class-desk-teacher" highDetail />
            <div className="class-desk-prop" aria-hidden="true" />
          </div>
          <div className="smartboard" aria-label="Phrase board">
            {answer ? <LessonBoard slide={answer.slide} lang={lang} /> :
              <p className="board-empty">Try “How do I say good morning?” or “How do I say I want to drink water?”</p>}
          </div>
          <section className="class-dialogue" aria-label="Teacher dialogue">
            <div className="class-speaker">{speaker}</div>
            <p className="class-line" aria-live="polite">{voice.repeatPhrase
              ? <>Your turn. Say <strong lang={LANGUAGES[lang].tts}>{voice.repeatPhrase}</strong>.</>
              : caption || "What would you like to learn to say?"}</p>
            {voice.repeatPhrase ? <button type="button" disabled={!canPlay} onClick={() => {
              exercise.current = undefined;
              voice.clearRepeat();
            }}>Ask something else</button> : target && <div className="class-transport">
              <button type="button" disabled={!canPlay} onClick={() => playSample(target, false)}>Hear it again</button>
              <button type="button" disabled={!canPlay || !voice.available} onClick={() => playSample(target, true)}>Practise out loud</button>
            </div>}
          </section>
        </div>

        <section className="class-conversation-panel" aria-labelledby="class-transcript-title">
          <header className="class-transcript-head">
            <h2 id="class-transcript-title">Conversation</h2>
            <button type="button" className="class-voice-button" aria-pressed={voiceOn}
              disabled={!voiceOn && (!voice.available || working || voiceInstall.pending)}
              onClick={() => { if (voiceOn) voice.stop(); else void voice.start(); }}>{voiceOn ? "Stop voice chat" : "Start voice chat"}</button>
          </header>
          <ol className="class-transcript" ref={transcript} role="log" aria-label="Conversation transcript" tabIndex={0}
            onScroll={event => {
              const list = event.currentTarget;
              follow.current = list.scrollHeight - list.clientHeight - list.scrollTop < 40;
            }}>
            {dialogue.length ? dialogue.map(line => <li key={line.id} data-learner={line.learner}>
              <strong>{line.speaker}</strong><span>{line.text}</span>
            </li>) : <li className="class-transcript-empty">Start voice chat or type your first question.</li>}
          </ol>
          <form className="class-composer" aria-label="Ask your teacher" onSubmit={event => {
            event.preventDefault();
            if (working || voiceOn || !typed.trim()) return;
            const question = typed.trim();
            setTyped("");
            void ask(question);
          }}>
            <label className="sr-only" htmlFor="class-question">Your question</label>
            <textarea id="class-question" value={typed} onChange={event => setTyped(event.target.value)} maxLength={300} rows={1}
              readOnly={voiceOn} placeholder={voiceOn ? "Voice chat is on" : "Ask how to say something…"}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }} />
            <div className="class-composer-actions">
              <span className="class-composer-status" role="status">{phaseMessage}</span>
              <button type="submit" className="primary" disabled={working || voiceOn || !typed.trim()}>Send</button>
            </div>
          </form>
          {(notice || voice.message || (!needsVoice && teacher.voiceNote)) &&
            <p className="class-notice" role="status">{notice || voice.message || teacher.voiceNote}</p>}
          {needsVoice && <div className="class-notice">
            <p role="status">{voiceInstall.note || teacher.voiceNote || `A ${name} voice is needed to hear this phrase.`}</p>
            {desktop && !teacher.hasWindowsVoice(lang) && <button type="button" disabled={voiceInstall.pending}
              onClick={() => { if (voiceOn) voice.stop(); void voiceInstall.install(); }}>
              {voiceInstall.pending ? "Downloading voice…" : `Download ${name} Windows voice`}
            </button>}
          </div>}
        </section>
      </div>
    </section>
  );
}
