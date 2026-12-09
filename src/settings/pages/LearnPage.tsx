import { useEffect, useMemo, useState } from "react";
import { CHIBIS, LABELS, type Chibi } from "../../character/config";
import { LANGUAGES, NATIVE_LANGUAGES, courseFor, levelsAvailable, type LangId, type Lesson } from "../../learning/content";
import { desktop } from "../../desktop";
import { addGoal, defaultTarget, goalProgress, recommendNext, removeGoal, summaryText, vocabLearned } from "../../learning/goals";
import { ensureCourse, isLevelUnlocked, levelStatus, selectCourse, startAttempt } from "../../learning/progress";
import type { Goal, LessonProgress } from "../../learning/state";
import { ActivityRunner } from "../../learning/ui/ActivityRunner";
import { useLearning } from "../../learning/ui/useLearning";
import { useTeacher } from "../../learning/ui/teacher";
import { useTeacherVoiceInstall } from "../../learning/ui/useTeacherVoiceInstall";
import { InterviewPanel } from "../../learning/ui/InterviewPanel";
import { Classroom, TeacherPicker } from "../../classroom/Classroom";
import { selectedTeacherPrefs } from "../../classroom/teachers";
import { SpeakingBoard } from "../../classroom/SpeakingBoard";
import type { PageProps } from "../SettingsApp";
import "../../styles/learn.css";

const STATUS: Record<LessonProgress["status"], string> = { locked: "Locked", available: "Ready", in_progress: "In progress", revision_required: "Revision needed", passed: "Passed" };
const MODES = [["class", "Conversation"], ["course", "Level path"], ["speaking", "Speaking practice"]] as const;
type Section = typeof MODES[number][0] | "goals" | "interview";
const GOAL_KINDS: { kind: Goal["kind"]; label: (lang: string) => string }[] = [
  { kind: "vocab_count", label: () => "Learn vocabulary words" },
  { kind: "writing_system", label: () => "Master the writing system" },
  { kind: "lessons_count", label: () => "Complete lessons" },
  { kind: "level_pass", label: () => "Pass the beginner level" },
  { kind: "interview_complete", label: () => "Complete a conversation interview" },
  { kind: "pronunciation_practice", label: () => "Practise speaking" },
];

/** NewQ as a language teacher: courses, lessons that must be passed, goals, and the final interview. */
export function LearnPage({ prefs, set }: PageProps) {
  const { store, state, update } = useLearning();
  const [newLang, setNewLang] = useState<LangId>("fr");
  const character = useMemo(() => selectedTeacherPrefs(prefs.character), [prefs.character]);
  const online = prefs.character.teacherOnlineVoice;
  const teacher = useTeacher(character, online);
  const setOnlineVoice = (enabled: boolean) => set({ character: { ...prefs.character, teacherOnlineVoice: enabled } });
  const [tab, setTab] = useState<Section>("class");
  const [conversationLang, setConversationLang] = useState<LangId>();
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // keep the orchestrator's read-only learning tool current (memory only, a short text with no name in it)
  useEffect(() => { if (state) desktop?.setLanguageSummary(summaryText(state)); }, [state]);
  const [name, setName] = useState("");
  const selectTab = (next: Section) => {
    if (next === tab) return;
    teacher.stop(); setTab(next); setRunning(false); setLessonId(null); setMsg(null);
  };

  const modeBar = (
    <div className="learn-mode-bar">
        <nav aria-label="Learning modes">
          {MODES.map(([mode, label]) => <button key={mode} type="button" aria-current={tab === mode ? "page" : undefined}
            onClick={() => selectTab(mode)}>{label}</button>)}
        </nav>
        <label className="learn-character">Teacher character <select value={character.chibi} onChange={(event) => {
          teacher.stop(); set({ character: { ...prefs.character, chibi: event.target.value as Chibi } });
        }}>{CHIBIS.map((chibi) => <option key={chibi} value={chibi}>{LABELS.chibi[chibi]}</option>)}</select></label>
      </div>
  );

  if (tab === "class") {
    const lang = conversationLang ?? state?.settings.lang ?? "fr";
    return <div className="learn-workspace">
      {modeBar}
      <Classroom key={lang + ":" + character.chibi} lang={lang} prefs={prefs} teacher={teacher}
        onLanguage={(next) => { teacher.stop(); setConversationLang(next); }}
        voiceOptions={<TeacherAudio key={lang} lang={lang} teacher={teacher} online={online} setOnline={setOnlineVoice} />} />
    </div>;
  }

  if (!state) {
    return (
      <>
        {modeBar}
        <header className="page-head"><h1>Learn a language</h1><p className="lead">Learn the writing system, practise useful words, and have a conversation when you are ready. Your progress stays with your profile on this PC.</p></header>
        <section className="panel">
          <h2 className="tight">Start learning</h2>
          <label className="field">Your name (for your own profile)
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ana" maxLength={40} />
          </label>
          <p className="field-label">Which language do you want to learn? Pick your teacher.</p>
          <TeacherPicker value={newLang} onPick={setNewLang} prefs={prefs} />
          <TeacherAudio key={newLang} lang={newLang} teacher={teacher} online={online} setOnline={setOnlineVoice} />
          <label className="field">My language (explanations are written in)
            <select disabled value="en"><option value="en">{NATIVE_LANGUAGES[0].name}</option></select>
          </label>
          <p className="hint">Writing system: {LANGUAGES[newLang].script}. Only English explanations are written so far.</p>
          <div className="row"><button className="primary" onClick={() => { store.createProfile(name || "Learner", newLang); update((s) => s); }}>Create my profile and begin</button></div>
        </section>
      </>
    );
  }

  const { lang, level } = state.settings;
  const info = LANGUAGES[lang];
  const course = courseFor(lang, level);
  const lessonObj = course.lessons.find((l) => l.id === lessonId) ?? null;
  const next = recommendNext(state);
  const nextLesson = "lessonId" in next ? next.lessonId : null;
  const st = levelStatus(state, lang, level);
  const sessionKey = `${store.activeId()}:${lang}:${level}:${character.chibi}`;

  const begin = (l: Lesson) => {
    teacher.stop();
    setMsg(null);
    let err: string | null = null;
    update((s) => { const r = startAttempt(s, l.id, Date.now(), Math.floor(Math.random() * 1e9)); if (!r.ok) { err = r.reason; return s; } return r.state; });
    if (err) { setMsg(err); return; }
    setLessonId(l.id); setRunning(true);
  };

  const learningOptions = (
    <>
      <nav className="learning-options-nav" aria-label="Learning sections">
        {(["goals", "interview"] as const).map((t) => <button key={t} type="button" aria-current={tab === t ? "page" : undefined} onClick={(event) => {
          event.currentTarget.closest("details")?.removeAttribute("open");
          selectTab(t);
        }}>{t === "goals" ? "Goals" : "Final interview"}</button>)}
      </nav>
      <details className="learning-suboptions">
        <summary>Learner and voice</summary>
        <label className="field">Learner
          <select value={store.activeId() ?? ""} onChange={(e) => {
            teacher.stop(); store.switchProfile(e.target.value); update((s) => s); setLessonId(null); setRunning(false);
          }}>
            {store.profiles().map((p) => <option key={p.id} value={p.id}>{p.name} ({LANGUAGES[p.lang as LangId]?.name})</option>)}
          </select>
        </label>
        <button type="button" onClick={() => {
          const n = window.prompt("Name of the new learner:");
          if (n) { teacher.stop(); store.createProfile(n, lang); update((s) => s); setLessonId(null); setRunning(false); }
        }}>Add learner</button>
        <TeacherAudio key={lang} lang={lang} teacher={teacher} online={online} setOnline={setOnlineVoice} />
      </details>
    </>
  );

  return (
    <div className="learn-workspace">
      {modeBar}
      <header className="learning-heading">
        <div><h1>Learn {info.name}</h1><p className="hint">{level} level</p></div>
        <details className="learning-options">
          <summary>Learning options</summary>
          <div className="learning-options-body">{learningOptions}</div>
        </details>
      </header>

      {tab === "course" && !running && (
        <>
          <section className="panel learn-next">
            <div className="row between">
              <div><h2>Next step</h2><p>{next.text}</p></div>
              {(next.kind === "resume" || next.kind === "lesson" || next.kind === "revision") && (
                <button className="primary" onClick={() => {
                  const l = course.lessons.find((x) => x.id === next.lessonId);
                  if (!l) return;
                  if (next.kind === "lesson") { teacher.stop(); setLessonId(l.id); }
                  else begin(l);
                }}>{next.kind === "resume" ? "Resume" : next.kind === "revision" ? "Start revision" : "Study next stage"}</button>
              )}
              {next.kind === "interview" && <button className="primary" onClick={() => setTab("interview")}>Go to the interview</button>}
            </div>
          </section>

          <section className="panel">
            <fieldset className="chips"><legend>Language</legend>
              <div>{(Object.keys(LANGUAGES) as LangId[]).map((l) => (
                <button key={l} className={l === lang ? "chip on" : "chip"} aria-pressed={l === lang} onClick={() => {
                  teacher.stop(); setLessonId(null);
                  update((s) => { const levelsOk = levelsAvailable(l); return ensureCourse({ ...s, settings: { ...s.settings, lang: l, level: levelsOk.includes(s.settings.level) ? s.settings.level : "beginner" } }, Date.now()); });
                }}>{LANGUAGES[l].name}</button>
              ))}</div>
            </fieldset>
            <fieldset className="chips"><legend>Level</legend>
              <div>{levelsAvailable(lang).map((lv) => {
                const u = isLevelUnlocked(state, lang, lv);
                return <button key={lv} className={lv === level ? "chip on" : "chip"} aria-pressed={lv === level} disabled={!u.unlocked} title={u.unlocked ? "" : u.reason}
                  onClick={() => { teacher.stop(); const r = selectCourse(state, lang, lv, Date.now()); if (r.ok) update(() => r.state); else setMsg(r.reason); }}>{lv}</button>;
              })}</div>
            </fieldset>
            <div className="course-progress">
              <div className="row between"><strong>Course progress</strong><span>{st.lessonsPassed} of {st.lessonsTotal} lessons passed</span></div>
              {st.lessonsTotal > 0 && <progress aria-label="Lessons passed" max={st.lessonsTotal} value={st.lessonsPassed} />}
              {st.hasContent && st.lessonsPassed === st.lessonsTotal && <p>{st.complete ? "Level complete." : "All lessons passed. Complete the final interview to finish this level."}</p>}
              <p className="hint">{vocabLearned(state)} words learned{st.interviewRequired && (st.interviewDone ? " ? Interview complete" : " ? Interview pending")}</p>
            </div>
            <p className="hint">{info.typingNote}</p>
            {msg && <p className="error">{msg}</p>}
          </section>

          <section className="panel">
            <h2 className="tight">Your learning path</h2>
            <ol className="lessons">
              {course.lessons.map((l, index) => {
                const p = state.lessons[l.id];
                const s = p?.status ?? "locked";
                return (
                  <li key={l.id} className={`lesson ${s}`} data-recommended={l.id === nextLesson}>
                    <span className="lesson-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <div>
                      <strong>{l.title}</strong> <span className={`badge ${s === "passed" ? "ok" : s === "revision_required" ? "warn" : ""}`}>{STATUS[s]}</span>
                      <p className="hint">{l.objective}</p>
                      {l.id === nextLesson && <p className="hint">Recommended next</p>}
                      {s === "locked" && index > 0 && <p className="hint">Pass {course.lessons[index - 1].title} to open this stage.</p>}
                      {p && p.attempts.length > 0 && <p className="hint">Best score {Math.round(p.bestScore * 100)}% · {p.attempts.length} attempt{p.attempts.length === 1 ? "" : "s"}</p>}
                    </div>
                    <div className="row">
                      <button disabled={s === "locked"} onClick={() => { teacher.stop(); setLessonId(l.id); setRunning(false); }}>{lessonId === l.id ? "Viewing board" : "Study board"}</button>
                      <button className="primary" disabled={s === "locked"} onClick={() => begin(l)}>{p?.active ? "Resume" : s === "passed" ? "Practise again" : s === "revision_required" ? "Revise" : "Practise"}</button>
                    </div>
                  </li>
                );
              })}
            </ol>
            {course.lessons.length === 0 && <p className="hint">This level has no lessons yet.</p>}
          </section>

          {lessonObj && state.lessons[lessonObj.id]?.status !== "locked" && <>
            <SpeakingBoard key={`${sessionKey}:${lessonObj.id}`} lessons={[lessonObj]} lang={lang} prefs={prefs} teacher={teacher} stage />
            <div className="row class-stage-challenge"><button className="primary" onClick={() => begin(lessonObj)}>Start or resume stage challenge</button></div>
          </>}

          <section className="panel">
            <h2 className="tight">Course settings</h2>
            <label className="field">Pass mark: {Math.round(state.settings.passScore * 100)}%
              <input type="range" min="50" max="100" step="5" value={Math.round(state.settings.passScore * 100)} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, passScore: Number(e.target.value) / 100 } }))} />
            </label>
            <label className="check-row"><input type="checkbox" checked={state.settings.requireRevision} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, requireRevision: e.target.checked } }))} /> <span>After a failed lesson, require a passed revision before retaking it</span></label>
            <label className="check-row"><input type="checkbox" checked={state.settings.interviewRequired} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, interviewRequired: e.target.checked } }))} /> <span>Require the final interview before the next level opens</span></label>
            <label className="field">Mastery: a word counts as learned after being right in {state.settings.masteryNeeded} of the last {Math.max(state.settings.masteryWindow, state.settings.masteryNeeded)} finished attempts (and in the latest one)
              <input type="range" min="2" max="6" value={state.settings.masteryNeeded} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, masteryNeeded: Number(e.target.value) } }))} />
            </label>
            <label className="field">Attempts looked at for mastery: {Math.max(state.settings.masteryWindow, state.settings.masteryNeeded)}
              <input type="range" min="3" max="10" value={Math.max(state.settings.masteryWindow, state.settings.masteryNeeded)} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, masteryWindow: Number(e.target.value) } }))} />
            </label>
            <label className="field">Things to say in the interview for it to count as completed: {state.settings.interviewMinTurns}
              <input type="range" min="2" max="20" value={state.settings.interviewMinTurns} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, interviewMinTurns: Number(e.target.value) } }))} />
            </label>
          </section>
        </>
      )}

      {tab === "course" && running && lessonObj && (
        <ActivityRunner lesson={lessonObj} state={state} update={update} teacher={teacher} prefs={prefs} onExit={() => { setRunning(false); teacher.stop(); }} />
      )}

      {tab === "speaking" && <SpeakingBoard key={sessionKey} lessons={course.lessons} lang={lang} prefs={prefs} teacher={teacher} />}

      {tab === "goals" && <GoalsPanel state={state} update={update} lang={lang} />}
      {tab === "interview" && <InterviewPanel key={`${store.activeId()}:${lang}:${level}`} state={state} update={update} teacher={teacher} prefs={prefs} profileId={store.activeId()} />}
    </div>
  );
}

const voiceSamples: Record<LangId, string> = { fr: "Bonjour !", ja: "\u3053\u3093\u306b\u3061\u306f", ko: "\uc548\ub155\ud558\uc138\uc694", zh: "\u4f60\u597d" };

function TeacherAudio({ lang, teacher, online, setOnline }: { lang: LangId; teacher: ReturnType<typeof useTeacher>; online: boolean; setOnline(enabled: boolean): void }) {
  const { pending, note, install, clearNote } = useTeacherVoiceInstall(lang, teacher);
  const name = LANGUAGES[lang].name;
  const hasWindows = teacher.hasWindowsVoice(lang);
  const available = hasWindows || (online && teacher.onlineReady);
  useEffect(() => teacher.stop, [teacher.stop, lang]);
  return <div>
    <label className="check-row">
      <input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} />
      <span>Use {teacher.onlineVoiceName} for teaching</span>
    </label>
    <p className="hint">Online speech sends the teacher’s spoken lines to ElevenLabs. Use the Windows pronunciation option for installed language voices.</p>
    <div className="row">
      {available && <button onClick={() => { clearNote(); teacher.say(voiceSamples[lang], lang); }}>Hear the {name} teacher</button>}
      {!hasWindows && <button disabled={pending || !desktop || !teacher.voicesLoaded} onClick={install}>{pending ? "Installing" : "Download"} {name} Windows voice</button>}
    </div>
    <span className="hint" role="status">{teacher.voiceNote || note || (online && !teacher.onlineReady ? "The online teacher voice is unavailable. NewQ will use an installed Windows voice for the lesson language when available." : "")}</span>
  </div>;
}

function GoalsPanel({ state, update, lang }: { state: NonNullable<ReturnType<typeof useLearning>["state"]>; update: ReturnType<typeof useLearning>["update"]; lang: LangId }) {
  const [kind, setKind] = useState<Goal["kind"]>("vocab_count");
  const [target, setTarget] = useState<number>(defaultTarget("vocab_count", lang));
  useEffect(() => setTarget(defaultTarget(kind, lang)), [kind, lang]);
  const fixed = kind === "level_pass" || kind === "interview_complete" || kind === "writing_system";
  return (
    <>
      <section className="panel">
        <h2 className="tight">My goals</h2>
        {state.goals.length === 0 && <p className="hint">No goals yet. Set a measurable one below.</p>}
        <ul className="goals">
          {state.goals.map((g) => {
            const p = goalProgress(g, state);
            return (
              <li key={g.id}>
                <div className="row between"><strong>{g.label}</strong><button onClick={() => update((s) => removeGoal(s, g.id))}>Remove</button></div>
                <progress max={p.target} value={p.current} aria-label={g.label} />
                <span className="hint">{p.current} of {p.target}{p.done ? " — reached" : ""}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="panel">
        <h2 className="tight">Add a goal</h2>
        <label className="field">Goal
          <select value={kind} onChange={(e) => setKind(e.target.value as Goal["kind"])}>{GOAL_KINDS.map((g) => <option key={g.kind} value={g.kind}>{g.label(lang)}</option>)}</select>
        </label>
        {!fixed && <label className="field">How many
          <input type="number" min={1} max={500} value={target} onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 1))} />
        </label>}
        <p className="hint">Targets count real progress: words answered correctly in several lessons, lessons passed, interviews completed.</p>
        <div className="row"><button className="primary" onClick={() => {
          const g = GOAL_KINDS.find((x) => x.kind === kind)!;
          update((s) => addGoal(s, { kind, lang, level: kind === "level_pass" ? "beginner" : undefined, target: fixed ? defaultTarget(kind, lang) : target, label: `${g.label(lang)}${fixed ? "" : `: ${target}`} (${LANGUAGES[lang].name})` }, Date.now()));
        }}>Add goal</button></div>
      </section>
    </>
  );
}

