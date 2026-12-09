import { normalizeAnswer } from "../learning/text";
import { itemsOf } from "../learning/activities";
import type { Lesson, LangId } from "../learning/content";
import type { BoardSlide } from "./board";
import { PRONUNCIATION_NOTE } from "./board";
import type { Teacher } from "./teachers";

/**
 * A lesson as a class: the teacher greets, goes through every item (shows it on the board, says it in the language, then explains it in
 * English), and closes with a recap. Built ONLY from the authored course: no AI, nothing invented, so a meaning or a pronunciation note on the board
 * is always one that was written and checked in the repository.
 */
export interface Utterance {
  id: string;
  text: string;
  /** "target" = said in the language being learned (with its installed voice); "native" = said in English with the teacher's own voice */
  voice: "target" | "native";
  exampleOf?: string;
  /** target speech is slowed down so a beginner can follow it */
  rate?: number;
}
export interface Step {
  id: string;
  kind: "intro" | "item" | "recap";
  itemId?: string;
  slide: BoardSlide;
  say: Utterance[];
}

type Item = ReturnType<typeof itemsOf>[number];

const SLOW = 0.72;
const NORMAL = 0.88;
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
/** "hello; good day" -> "hello" for a short spoken line; the board shows all of it */
const firstMeaning = (m: string) => clean(m.split(/[;/]/)[0]);

function itemStep(lesson: Lesson, item: Item, index: number, total: number, literal: boolean): Step {
  const writing = lesson.kind === "writing";
  const say: Utterance[] = [{ id: `${item.id}:say`, text: item.say, voice: "target", rate: literal ? NORMAL : SLOW }];
  if (!literal || !writing) say.push({
    id: `${item.id}:explain`,
    voice: "native",
    text: writing
      ? clean(`This character is read ${item.roman ? `"${item.roman}"` : "like this"}. ${item.guide}.`)
      : clean(`It means "${firstMeaning(item.meaning)}".${literal ? "" : ` To say it: ${item.guide}.`}`),
  });
  if (item.example && (!literal || normalizeAnswer(item.example.text) !== normalizeAnswer(item.say))) {
    say.push({ id: `${item.id}:example`, text: item.example.text, voice: "target", rate: NORMAL, exampleOf: item.id });
    say.push({ id: `${item.id}:example-meaning`, voice: "native", text: clean(`The example means "${item.example.meaning.replace(/[.。]$/u, "")}".`), exampleOf: item.id });
  }
  return {
    id: `item:${item.id}`,
    kind: "item",
    itemId: item.id,
    say,
    slide: {
      kind: "item", source: "course", title: lesson.title, itemId: item.id, subtitle: lesson.kind === "writing" ? "Writing" : "Vocabulary",
      main: item.text, roman: item.roman, meaning: writing ? undefined : item.meaning, guide: item.guide,
      example: item.example, progress: { index: index + 1, total },
    },
  };
}

export function buildLessonScript(lesson: Lesson, teacher: Pick<Teacher, "name">, lang: LangId, delivery: "explained" | "literal" = "explained"): Step[] {
  const literal = delivery === "literal";
  const items = itemsOf(lesson);
  const steps: Step[] = [];
  steps.push({
    id: "intro",
    kind: "intro",
    say: [
      { id: "intro:hello", voice: "native", text: literal
        ? `Hello, I'm ${teacher.name}. I'll read each word or sentence from the board. Then it's your turn.`
        : clean(`Hello, I'm ${teacher.name}. Today's lesson is ${lesson.title}. ${lesson.objective}`) },
      ...(!literal && lang === "zh" ? [{ id: "intro:tones", voice: "native" as const, text: "Mandarin is tonal: the pitch of a word changes its meaning. I will say each one slowly." }] : []),
    ],
    slide: { kind: "title", source: "course", title: lesson.title, subtitle: lesson.objective, lines: [`${items.length} ${lesson.kind === "writing" ? "symbols" : "words"} today`, PRONUNCIATION_NOTE] },
  });
  items.forEach((it, i) => steps.push(itemStep(lesson, it, i, items.length, literal)));
  steps.push({
    id: "recap",
    kind: "recap",
    say: [{ id: "recap:done", voice: "native", text: "That's the whole lesson. Ask me anything about it, say repeat to hear a part again, or press Practise to test yourself." }],
    slide: {
      kind: "recap", source: "course", title: lesson.title, subtitle: "Today's lesson",
      grid: items.map((it) => ({ text: it.text, roman: it.roman, meaning: lesson.kind === "writing" ? undefined : firstMeaning(it.meaning) })),
    },
  });
  return steps;
}

/** how long (ms) a line stays on screen when there is no voice to speak it: reading time, never less than a second and a half */
export function readingMs(text: string, voice: "target" | "native"): number {
  const chars = clean(text).length;
  return Math.max(1500, Math.min(9000, 900 + chars * (voice === "target" ? 140 : 55)));
}
