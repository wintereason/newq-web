import type { LangId, Level, Lesson } from "../learning/content";
import type { LanguageAskAnswer } from "../desktop";
import { AI_LABEL } from "./board";
import type { Entry, LocalAnswer } from "./qa";

/**
 * Asking the AI a question the authored course could not answer (only when the AI is on). This file decides EXACTLY what leaves the screen:
 * the language, the level, the lesson title, the item on the board (authored text), the question, and at most the last six turns of this class.
 * Never a name, never progress, never audio, never anything from the screen. The history lives in memory and is dropped when the class ends.
 */
export interface Turn { role: "user" | "assistant"; text: string }
export const MAX_HISTORY = 6;
export const MAX_QUESTION = 300;
export const MAX_TURN = 600;

const one = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);

export function buildAskRequest(question: string, o: { lang: LangId; level: Level; lesson: Pick<Lesson, "title" | "kind">; current?: Entry | null; history: readonly Turn[] }) {
  const cur = o.current?.item;
  return {
    language: o.lang,
    level: o.level,
    lesson: {
      title: one(o.lesson.title, 80),
      kind: o.lesson.kind,
      ...(cur ? { current: { text: one(cur.text, 80), ...(cur.roman ? { roman: one(cur.roman, 80) } : {}), ...(o.current!.kind === "vocab" ? { meaning: one(cur.meaning, 120) } : {}), guide: one(cur.guide, 160) } } : {}),
    },
    question: one(question, MAX_QUESTION),
    history: o.history.slice(-MAX_HISTORY).map((t) => ({ role: t.role, text: one(t.text, MAX_TURN) })),
  };
}

export function buildConversationRequest(question: string, language: LangId, history: readonly Turn[]) {
  return {
    mode: "conversation" as const,
    language,
    question: one(question, MAX_QUESTION),
    history: history.slice(-MAX_HISTORY).map((t) => ({ role: t.role, text: one(t.text, MAX_TURN) })),
  };
}

/** keep the class's memory short: the last few turns, in memory only */
export const remember = (history: readonly Turn[], ...add: Turn[]): Turn[] => [...history, ...add].slice(-MAX_HISTORY);

/** the AI's answer as the class shows it: on its own kind of slide, labelled, and never merged into a lesson slide */
export function aiAnswerToLocal(question: string, a: Extract<LanguageAskAnswer, { ok: true }>): LocalAnswer {
  const { answer, example } = a.answer;
  return {
    text: answer,
    say: [
      { id: "ai:native", voice: "native", text: answer },
      ...(example ? [{ id: "ai:example", voice: "target" as const, text: example.text, rate: 0.8 }] : []),
    ],
    slide: {
      kind: "answer", source: "ai", title: one(question, 80),
      lines: [answer, AI_LABEL + (a.cloud ? ` · asked ${a.source}, online` : ` · asked ${a.source}, on this PC`)],
      ...(example ? { main: example.text, roman: example.roman, meaning: example.meaning } : {}),
    },
  };
}
