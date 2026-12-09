import { useCallback, useEffect, useRef, useState } from "react";
import { MIC_MESSAGES, MicSession, browserMicDeps } from "../../voice/micSession";
import { LiveVoice } from "../../voice/liveVoice";
import { createWhisperAdapter, whisper } from "../../voice/whisperClient";
import { desktop } from "../../desktop";
import type { Prefs } from "../../state/settings";
import { LANGUAGES, type LangId } from "../content";
import { cleanHeard } from "../text";

type SpeechResult = { text: string } | { message: string } | null;

export type MicPhase = "idle" | "starting" | "listening" | "transcribing";

/**
 * Speaking practice through Momo's existing microphone and speech recognition: one capture at a time, audio kept only in
 * memory and never saved, transcribed in the learner's target language. Resolves with the text the recognizer heard, or an
 * honest reason it could not listen.
 */
export function useSpeechInput(lang: LangId | null, prefs: Prefs, opts?: { /** transcribe in this language instead of the course's (the classroom listens to English questions) */ stt?: string }) {
  const [phase, setPhase] = useState<MicPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const live = useRef<LiveVoice | null>(null);
  const pending = useRef<{ resolve(t: SpeechResult): void } | null>(null);
  const cfg = useRef({ lang, prefs, stt: opts?.stt });
  cfg.current = { lang, prefs, stt: opts?.stt };

  if (!live.current) {
    const deps = browserMicDeps();
    if (deps) {
      const mic = new MicSession(deps, () => {}, () => live.current?.deviceLost());
      const adapter = createWhisperAdapter(undefined, () => {
        const { stt, lang: course } = cfg.current;
        return stt ?? (course ? LANGUAGES[course].stt : cfg.current.prefs.speechLanguage);
      }, () => desktop ? cfg.current.prefs.speechEngine : "local");
      live.current = new LiveVoice(
        (raw) => {
          const e = raw as { type?: string; message?: string };
          if (e.type === "voice.started") setPhase("listening");
          else if (e.type === "voice.stopped") setPhase("transcribing");
          else if (e.type === "runtime.error") { setError(e.message ?? MIC_MESSAGES.mic_failed); setPhase("idle"); pending.current?.resolve({ message: e.message ?? MIC_MESSAGES.mic_failed }); pending.current = null; }
        },
        mic, () => adapter,
        // hallucinated silence ("...") and runaway loops are not something the learner said: they become "nothing heard"
        (_sid, text) => { setPhase("idle"); const heard = cleanHeard(text); pending.current?.resolve(heard ? { text: heard } : { message: MIC_MESSAGES.empty_audio }); pending.current = null; },
        () => cfg.current.prefs.microphoneId, 250,
      );
    }
  }

  const available = !!live.current;
  /** is the speech engine ready (a model on this PC, or cloud speech chosen)? */
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    if (!desktop) { setReady(available); return; }
    if (prefs.speechEngine === "cloud") { setReady(Boolean(desktop?.sttTranscribe)); return; }
    if (prefs.localModelConsent) { setReady(true); return; }
    let active = true;
    setReady(null);
    void whisper.isCached().then(c => { if (active) setReady(c); }).catch(() => { if (active) setReady(false); });
    return () => { active = false; };
  }, [available, prefs.speechEngine, prefs.localModelConsent]);

  const begin = useCallback(async (): Promise<void> => {
    if (live.current?.busy) return;
    setError(null);
    if (!live.current) { setError(MIC_MESSAGES.mic_unavailable); return; }
    setPhase("starting");
    if (!desktop || cfg.current.prefs.speechEngine === "local") void whisper.load().catch(() => {});
    await live.current.start();
  }, []);
  /** stop listening and wait for what was heard (null if nothing could be transcribed) */
  const finish = useCallback((): Promise<SpeechResult> => new Promise((resolve) => {
    if (!live.current?.busy || pending.current) { resolve(null); return; }
    setPhase("transcribing");
    pending.current = { resolve };
    void live.current?.stop();
  }), []);
  const cancel = useCallback(() => { live.current?.cancel(); setPhase("idle"); pending.current?.resolve(null); pending.current = null; }, []);

  useEffect(() => {
    setPhase("idle");
    setError(null);
    return () => { live.current?.cancel(); pending.current?.resolve(null); pending.current = null; };
  }, [lang, prefs.speechEngine, prefs.microphoneId]);

  return { phase, error, available, ready, begin, finish, cancel };
}
