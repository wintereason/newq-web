import type { CharacterPrefs, Chibi, VoiceProfile } from "./config";

export const CHARACTER_VOICE_NAMES: Record<Chibi, string> = {
  "hoodie-boy": "Eddie",
  "ribbon-girl": "Maisie",
  "tie-boy": "Caleb",
  "silver-haired-girl": "Jade",
};

export const NATURAL_VOICE: VoiceProfile = { voiceURI: null, rate: 1, pitch: 1 };

export const CHARACTER_VOICE_HINTS = {
  "hoodie-boy": { prefer: ["Guy", "David", "Ryan", "Ravi"], slot: 0 },
  "ribbon-girl": { prefer: ["Aria", "Zira", "Sonia", "Heera"], slot: 1 },
  "tie-boy": { prefer: ["Mark", "George", "Daniel", "Ravi"], slot: 2 },
  "silver-haired-girl": { prefer: ["Jenny", "Hazel", "Libby", "Heera"], slot: 3 },
} satisfies Record<Chibi, { prefer: string[]; slot: number }>;

export const characterVoice = (character: CharacterPrefs): VoiceProfile =>
  character.chibiVoices[character.chibi] ?? NATURAL_VOICE;

export const characterOnlineId = (character: CharacterPrefs): string => "avatar:" + character.chibi;

export const onlineRepliesEnabled = (character: CharacterPrefs): boolean =>
  character.art === "drawn" ? character.drawnOnlineVoice : character.onlineVoice;
