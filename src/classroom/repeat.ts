import { LANGUAGES, type LangId } from "../learning/content";
import { cleanHeard, matchesAny } from "../learning/text";

export interface RepeatResult { text: string; matched: boolean; mode: "spoken" | "typed" }
export interface RepeatAttempt { phrase: string }

export const classroomSpeechLanguage = (repeat: LangId | undefined) => repeat ? LANGUAGES[repeat].stt : "auto";

export function checkRepeat(raw: string, expected: string, mode: RepeatResult["mode"], lang?: LangId): RepeatResult {
  const text = cleanHeard(raw);
  const candidates = /^il y a six pommes\.?$/i.test(expected) ? [expected, "Il y a 6 pommes"] : [expected];
  // Speech recognition can return traditional characters for the same Mandarin word.
  const comparison = (value: string) => lang === "zh"
    ? value.replace(/[媽馬罵嗎]/gu, (char) => ({ 媽: "妈", 馬: "马", 罵: "骂", 嗎: "吗" })[char] ?? char)
    : value;
  return { text, matched: matchesAny(comparison(text), candidates.map(comparison)), mode };
}

export function classroomTranscript(raw: string, attempt: RepeatAttempt | undefined, lang?: LangId) {
  return attempt ? { kind: "repeat" as const, result: checkRepeat(raw, attempt.phrase, "spoken", lang) }
    : { kind: "question" as const, text: cleanHeard(raw, 300) };
}
