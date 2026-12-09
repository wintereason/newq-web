import { useCallback, useEffect, useRef, useState } from "react";
import { desktop } from "../desktop";
import type { Prefs } from "../state/settings";
import type { LangId } from "../learning/content";
import { VoiceConversation, type ConversationPhase } from "../study/voiceConversation";
import { SegmentedListener } from "../studio/segmentedListener";
import { classroomSpeechLanguage, classroomTranscript, type RepeatAttempt, type RepeatResult } from "./repeat";

type Heard = ReturnType<typeof classroomTranscript>;
type Phase = "off" | "starting" | ConversationPhase;

export function useClassVoice<Reply>(prefs: Prefs, lang: LangId, options: {
  ask(question: string, current: () => boolean, stop: () => void): Promise<Reply | undefined>;
  speak(reply: Reply, current: () => boolean): Promise<void>;
  pause(): void;
  onRepeat(result: RepeatResult): Reply | undefined;
}) {
  const handlers = useRef(options);
  handlers.current = options;
  const live = useRef<{ listener: SegmentedListener; conversation: VoiceConversation<Reply, Heard> }>();
  const [phase, setPhase] = useState<Phase>("off");
  const [message, setMessage] = useState("");
  const repeat = useRef<RepeatAttempt>();
  const [repeatPhrase, setRepeatPhrase] = useState<string>();
  const clearRepeat = useCallback(() => { repeat.current = undefined; setRepeatPhrase(undefined); }, []);
  const armRepeat = (phrase: string) => {
    if (!live.current || !phrase.trim()) return;
    repeat.current = { phrase };
    setRepeatPhrase(phrase);
    setMessage("");
  };
  const release = useCallback(() => {
    const session = live.current;
    live.current = undefined;
    repeat.current = undefined;
    session?.conversation.stop();
    session?.listener.stop();
  }, []);
  const stop = useCallback(() => {
    release();
    clearRepeat();
    setPhase("off");
    handlers.current.pause();
  }, [clearRepeat, release]);

  useEffect(() => release, [release]);
  useEffect(() => { if (live.current) stop(); }, [stop, lang, prefs.microphoneId, prefs.speechEngine]);

  async function start(first?: Reply) {
    if (live.current) {
      if (first) await live.current.conversation.prompt(first);
      return;
    }
    const bridge = desktop;
    if (!bridge) return;
    handlers.current.pause();
    setPhase("starting");
    setMessage("");
    const current = () => live.current?.conversation === conversation;
    const report = (message: string) => { if (current()) { stop(); setMessage(message); } };
    const listener = new SegmentedListener({
      deviceId: prefs.microphoneId, echoCancellation: true, phrasePauseMs: 850,
      onSegment: ({ audio }) => { void conversation.receive(audio); },
      onIncomplete: () => {
        if (current()) setMessage(repeat.current ? "Say the phrase once, then pause." : "Try a shorter question, then pause.");
      },
      onEnded: () => report("The microphone disconnected."),
    });
    const conversation = new VoiceConversation<Reply, Heard>({
      blockCapture: (blocked) => listener.setCaptureBlocked(blocked),
      transcribe: async (audio) => {
        const attempt = repeat.current;
        const result = await bridge.sttTranscribe(audio, classroomSpeechLanguage(attempt ? lang : undefined), prefs.speechEngine);
        if (!current() || repeat.current !== attempt) return;
        if (!result.ok) {
          if (!attempt) throw new Error(result.reason || "NewQ could not transcribe that question.");
          setMessage(result.reason || "Speech recognition could not check that phrase. Try again.");
          return;
        }
        const turn = classroomTranscript(result.text ?? "", attempt, lang);
        if (turn.kind === "repeat" || turn.text) return turn;
      },
      ask: async (turn) => {
        setMessage("");
        if (turn.kind === "question") return handlers.current.ask(turn.text, current, stop);
        clearRepeat();
        return handlers.current.onRepeat(turn.result);
      },
      speak: (reply) => handlers.current.speak(reply, current),
      cancelQuestion: () => {}, // the request may finish, but current() prevents stale replies
      onPhase: setPhase,
      onError: (error) => report(error instanceof Error ? error.message : "Voice chat could not complete the question."),
      afterPlayback: () => new Promise<void>((resolve) => setTimeout(resolve, 250)),
    });
    live.current = { listener, conversation };
    try {
      if (prefs.speechEngine === "local") {
        const status = await bridge.sttStatus();
        if (!current()) return;
        if (!status?.cached && !prefs.localModelConsent) throw new Error("Set up speech recognition in Language & voice to use voice chat.");
        if (status?.state !== "ready") {
          const loaded = await bridge.sttLoad();
          if (!loaded.ok) throw new Error("The local speech model could not load. Check Language & voice and try again.");
        }
      }
      if (!current()) return;
      await listener.start();
      if (!current()) return;
      if (first) await conversation.prompt(first);
      else setPhase("listening");
    } catch (error) {
      if (error instanceof Error && error.name === "NotAllowedError") {
        report("Microphone access was denied. Check Windows microphone privacy settings for desktop apps.");
      } else if (error instanceof Error && ["NotFoundError", "OverconstrainedError"].includes(error.name)) {
        report("The selected microphone is unavailable. Choose a connected microphone in Language & voice.");
      } else {
        report(error instanceof Error ? error.message : "Could not start voice chat.");
      }
    }
  }

  return { phase, message, available: Boolean(desktop && navigator.mediaDevices?.getUserMedia), start, stop,
    repeatPhrase, armRepeat, clearRepeat };
}
