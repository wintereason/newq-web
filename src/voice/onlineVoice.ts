import { desktop } from "../desktop";
import type { Speaker, SpeakOptions } from "./tts";
import type { CharacterPrefs } from "../character/config";
import { CHARACTER_VOICE_HINTS, characterOnlineId, characterVoice, onlineRepliesEnabled } from "../character/replyVoice";

export function avatarReplyVoice(character: CharacterPrefs, language: string, rate = 1): SpeakOptions {
  const profile = characterVoice(character);
  return {
    voiceURI: profile.voiceURI,
    rate: profile.rate * rate,
    pitch: profile.pitch,
    lang: language === "auto" ? "en" : language,
    ...CHARACTER_VOICE_HINTS[character.chibi],
    onlineVoiceId: onlineRepliesEnabled(character) ? characterOnlineId(character) : undefined,
    matchLocalLanguage: true,
  };
}

/**
 * Give a Speaker the optional online voice. The desktop shell makes the audio (it alone holds the key) and answers
 * "no key" when none is set, in which case the Speaker simply speaks with the Windows voice. Outside the desktop app there is nothing to attach.
 */
export function attachOnlineVoice(speaker: Speaker): void {
  const d = desktop;
  if (!d?.ttsOnline) return;
  speaker.setOnline({ synth: (text, voiceId, language, speed) => d.ttsOnline(text, voiceId, language, speed) });
}
