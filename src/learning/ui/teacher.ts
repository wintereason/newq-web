import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ExpressionId } from "../../character/face";
import { MouthSync } from "../../character/speechMouth";
import { useSpokenCloud } from "../../character/SpeechCloud";
import { LANGUAGES, type LangId } from "../content";
import { Speaker, type SpeechEvent } from "../../voice/tts";
import { teachingPlayback } from "./teacherPlayback";
import { PERSONAS } from "../../character/personality";
import type { CharacterPrefs } from "../../character/config";
import { CHARACTER_VOICE_NAMES } from "../../character/replyVoice";
import { attachOnlineVoice } from "../../voice/onlineVoice";
import { desktop } from "../../desktop";

/**
 * Momo as a teacher on screen: it uses the opted-in online voice or a matching Windows voice (the same speech code the
 * rest of Momo uses), its mouth and captions follow the real playback, and its face reacts to what the learner just did.
 */
export function useTeacher(character: CharacterPrefs, useOnlineVoice: boolean) {
  const mouth = useMemo(() => new MouthSync(), []);
  const speaker = useRef<Speaker | null>(null);
  if (!speaker.current) { speaker.current = new Speaker(); attachOnlineVoice(speaker.current); }
  const spoken = useSpokenCloud();
  const speaking = useSyncExternalStore(mouth.subscribe.bind(mouth), () => mouth.speaking);
  const [reaction, setReaction] = useState<ExpressionId | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [voices, setVoices] = useState<string | null>(null);
  const [onlineKey, setOnlineKey] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const watchers = useRef(new Set<(e: SpeechEvent) => void>());
  const mounted = useRef(false);
  const refreshWindowsVoices = useCallback(() => {
    setVoices(JSON.stringify(speaker.current!.voices().map(v => [v.voiceURI, v.lang, v.localService])));
  }, []);

  useEffect(() => {
    const sp = speaker.current!;
    mounted.current = true;
    let active = true;
    sp.listen((e) => {
      mouth.handle(e); spoken.handle(e);
      if (e.type === "start" || e.type === "end") setVoiceNote(sp.playbackNote);
      watchers.current.forEach((w) => w(e));
    });
    const load = () => {
      refreshWindowsVoices();
      void desktop?.envStatus().then((status) => { if (active) setOnlineKey(!!status?.speech.onlineVoiceKey); })
        .catch(() => { if (active) setOnlineKey(false); });
    };
    load();
    window.addEventListener("focus", load);
    window.speechSynthesis?.addEventListener?.("voiceschanged", load);
    return () => { active = false; mounted.current = false; window.removeEventListener("focus", load); sp.listen(null); sp.stop(); window.speechSynthesis?.removeEventListener?.("voiceschanged", load); window.clearTimeout(timer.current); };
  }, [mouth, refreshWindowsVoices]); // eslint-disable-line react-hooks/exhaustive-deps

  const onlineReady = onlineKey && speaker.current.onlineAvailable;
  const hasWindowsVoice = useCallback((lang: LangId): boolean =>
    Boolean(teachingPlayback(speaker.current!.voices(), character, lang, false).voiceURI), [character, voices]);

  const canSpeak = (lang: LangId) => hasWindowsVoice(lang) || (useOnlineVoice && onlineReady);

  const play = useCallback((text: string, lang: LangId | "en", opts?: { rate?: number; queue?: boolean }) => {
    if (!mounted.current) return false;
    const sp = speaker.current!;
    const playback = teachingPlayback(sp.voices(), character, lang, useOnlineVoice && onlineReady, opts?.rate);
    const name = lang === "en" ? "English" : LANGUAGES[lang].name;
    if (!playback.voiceURI && !playback.onlineVoiceId) {
      setVoiceNote(`No ${name} Windows voice is available. Install a matching voice or enable online teaching speech.`);
      return false;
    }
    setVoiceNote(null);
    const playing = sp.speak(text, playback, !opts?.queue);
    if (!playing) setVoiceNote(sp.playbackNote ?? `Could not play the ${name} teacher voice.`);
    return playing;
  }, [character, useOnlineVoice, onlineReady]);
  const say = useCallback((text: string, lang: LangId, opts?: { rate?: number; queue?: boolean }) =>
    play(text, lang, opts), [play]);
  const sayNative = useCallback((text: string) => play(text, "en"), [play]);
  const stop = useCallback(() => {
    if (speaker.current) speaker.current.lastOnlineError = null;
    speaker.current?.stop();
    setVoiceNote(null);
  }, []);
  useEffect(() => { stop(); }, [stop, character.chibi, useOnlineVoice]);
  /** watch the real speech events (the classroom moves on when a line has really ended); returns the way to stop watching */
  const onSpeech = useCallback((fn: (e: SpeechEvent) => void) => { watchers.current.add(fn); return () => { watchers.current.delete(fn); }; }, []);

  /** show a reaction for a moment ("happy" after a right answer) */
  const react = useCallback((e: ExpressionId, ms = 2600) => {
    setReaction(e);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setReaction(null), ms);
  }, []);

  const expression: ExpressionId = speaking ? "speaking" : reaction ?? PERSONAS[character.personality].idle;
  return { mouth, cloud: spoken.cloud, expression, speaking, say, sayNative, stop, onSpeech, react, hasWindowsVoice, canSpeak, refreshWindowsVoices, voiceNote, onlineReady, onlineVoiceName: CHARACTER_VOICE_NAMES[character.chibi], voicesLoaded: voices !== null };
}
