import type { AvatarArt, CharacterPrefs, Chibi } from "../character/config";
import type { LangId } from "../learning/content";

/**
 * The classroom teachers: ONE avatar per language. A teacher is only a look, a name and a voice; the lessons, the pass rules and the privacy
 * rules are the same whoever teaches. Names are labels, not logic.
 * Keep the saved voice profile key independent of the teacher's appearance.
 */
export interface Teacher {
  lang: LangId;
  /** a first name to greet with */
  name: string;
  art: AvatarArt;
  chibi: Chibi;
  /** the teacher's own speed and pitch, on top of the voice installed for the language */
  voice: { rate: number; pitch: number };
  /** the colours of this teacher's board: it matches the avatar, so the room feels like theirs */
  board: { bg: string; frame: string; chalk: string; accent: string };
  /** one line about the teacher, for the picker */
  blurb: string;
}

export const TEACHERS: Record<LangId, Teacher> = {
  fr: {
    lang: "fr", name: "Camille", art: "bob", chibi: "ribbon-girl",
    voice: { rate: 1, pitch: 1.1 },
    board: { bg: "#1f3d33", frame: "#8a6a43", chalk: "#f3f1e7", accent: "#ffd58a" },
    blurb: "Patient and bright. Starts with the sounds and the accents.",
  },
  ko: {
    lang: "ko", name: "Jun", art: "dark", chibi: "hoodie-boy",
    voice: { rate: 0.95, pitch: 0.82 },
    board: { bg: "#1d2b46", frame: "#6b7a99", chalk: "#eef3ff", accent: "#9fd0ff" },
    blurb: "Calm and exact. Builds Hangul one block at a time.",
  },
  zh: {
    lang: "zh", name: "Wei", art: "drawn", chibi: "tie-boy",
    voice: { rate: 0.95, pitch: 0.9 },
    board: { bg: "#3a1f27", frame: "#9b6a4a", chalk: "#fff1e6", accent: "#ff9d9d" },
    blurb: "Steady and clear. Takes tones slowly.",
  },
  ja: {
    lang: "ja", name: "Hana", art: "drawn", chibi: "silver-haired-girl",
    voice: { rate: 1, pitch: 1.2 },
    board: { bg: "#2c2547", frame: "#8d7bb5", chalk: "#f6f1ff", accent: "#ffc7e6" },
    blurb: "Warm and playful. Makes kana feel easy.",
  },
};

export const teacherFor = (lang: LangId): Teacher => TEACHERS[lang];

/** Pick the saved companion and voice profile independently of the course language. */
export const selectedTeacherPrefs = (base: CharacterPrefs): CharacterPrefs => ({ ...base, enabled: true, view: "expanded" });

/**
 * The character preferences used while this teacher speaks: the user's own settings (animation level, online voice, their chosen Windows voice for
 * that art), with the teacher's look and voice on top. The user's saved preferences are never changed.
 */
export function teacherPrefs(base: CharacterPrefs, lang: LangId): CharacterPrefs {
  const t = TEACHERS[lang];
  const mine = base.voices[t.art];
  return {
    ...base,
    art: t.art,
    chibi: t.chibi,
    enabled: true,
    view: "expanded",
    personality: "friendly",
    voices: { ...base.voices, [t.art]: { voiceURI: mine.voiceURI, rate: t.voice.rate, pitch: t.voice.pitch } },
  };
}
