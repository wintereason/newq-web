import type { CharacterPrefs } from "../../character/config";
import { CHARACTER_VOICE_HINTS, characterOnlineId, characterVoice } from "../../character/replyVoice";
import { pickVoice, type SpeakOptions, type VoiceLike } from "../../voice/tts";
import { LANGUAGES, type LangId } from "../content";

export function teachingPlayback(
  voices: VoiceLike[], character: CharacterPrefs, lang: LangId | "en", onlineReady: boolean, rate?: number,
): SpeakOptions {
  const profile = characterVoice(character);
  const hints = CHARACTER_VOICE_HINTS[character.chibi];
  const locale = lang === "en" ? "en" : LANGUAGES[lang].tts;
  const candidates = voices.filter((voice) => {
    const tag = voice.lang.toLowerCase().replaceAll("_", "-");
    return voice.localService !== false && (lang === "zh"
      ? /^(cmn|zh)(-|$)/.test(tag) && !/(?:^|-)(hk|mo|yue)(?:-|$)/.test(tag)
      : tag.split("-")[0] === lang);
  });
  const chosen = pickVoice(candidates, profile.voiceURI, locale, hints.prefer, hints.slot) ?? candidates[0];
  return {
    voiceURI: chosen?.voiceURI ?? null,
    lang: locale,
    rate: rate ?? (lang === "en" ? profile.rate : .85 * profile.rate),
    pitch: profile.pitch,
    maxChars: 400,
    requireLocalVoice: true,
    onlineVoiceId: onlineReady ? characterOnlineId(character) : undefined,
    onlineLanguage: onlineReady ? lang : undefined,
  };
}
