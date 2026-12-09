import { itemsOf } from "../learning/activities";
import type { Lesson } from "../learning/content";
import { normalizeAnswer } from "../learning/text";
import type { BoardSlide } from "./board";
import { PRONUNCIATION_NOTE } from "./board";
import type { Utterance } from "./script";

/**
 * Questions asked to the teacher while the class is running, answered FIRST from the authored course on this PC, with no AI and nothing sent
 * anywhere. Only when the course has no answer does the classroom ask the AI (and only if it is switched on; see askAi.ts). The matching is
 * deliberately strict: it answers only when the thing asked about IS in the course, and otherwise says nothing, so a wrong meaning is never invented.
 */
export type Command = "repeat" | "slower" | "next" | "back" | "pause" | "resume" | "practise";

const squash = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[’‘`´]/g, "'").replace(/[.,!?;:"“”()\[\]]/g, " ").replace(/\s+/g, " ").trim();

/** a spoken or typed instruction to the class itself ("repeat that", "slower", "next"). Only short sentences count: a long question is a question. */
export function parseCommand(raw: string): Command | null {
  const q = squash(raw).replace(/^(ok|okay|please|hey|so|um|uh|can you|could you|would you|will you)\s+/g, "").replace(/\s+(please|thanks|thank you)$/g, "").trim();
  if (!q || q.split(" ").length > 6) return null;
  if (/^(repeat|again|once more|one more time|say that again|say it again|say this again|play that again|play it again|repeat that|repeat it|repeat this|say that once more|say it once more)$/.test(q)) return "repeat";
  if (/^(slower|more slowly|slow down|say it slower|say that slower|a bit slower|too fast|speak slower|say it more slowly|can you slow down)$/.test(q)) return "slower";
  if (/^(next|next one|the next one|go on|carry on|move on|next word|next letter|skip|go to the next one)$/.test(q)) return "next";
  if (/^(back|go back|previous|the previous one|before that|go to the previous one|previous one)$/.test(q)) return "back";
  if (/^(stop|pause|wait|hold on|one moment|just a moment|one second|hang on)$/.test(q)) return "pause";
  if (/^(resume|continue|continue the lesson|keep going|keep playing|play on|start|start again|start the lesson|start lesson|begin the lesson|go)$/.test(q)) return "resume";
  if (/\b(practi[cs]e|test me|quiz me)\b/.test(q)) return "practise";
  return null;
}

type Item = ReturnType<typeof itemsOf>[number];
export interface Entry { lessonId: string; kind: Lesson["kind"]; item: Item }
export const entriesOf = (lessons: readonly Lesson[]): Entry[] => lessons.flatMap((l) => itemsOf(l).map((item) => ({ lessonId: l.id, kind: l.kind, item })));

export interface LocalAnswer {
  /** said in English by the teacher, and shown in the cloud */
  text: string;
  slide: BoardSlide;
  /** what to say: the word in the language, then the explanation */
  say: Utterance[];
}

const LANG_WORDS = "english|french|korean|chinese|mandarin|japanese";
const firstMeaning = (m: string) => m.split(/[;/]/)[0].replace(/\s+/g, " ").trim();
const meaningParts = (m: string) => m.split(/[;,/]/).map((p) => normalizeAnswer(p.replace(/^to\s+/i, "")).trim()).filter(Boolean);

type Intent = { kind: "meaning" | "say" | "pronounce" | "example"; phrase: string } | { kind: "this" } | null;

function intentOf(q: string): Intent {
  let m: RegExpMatchArray | null;
  const trim = (p: string) => p.replace(new RegExp(`\\s+in\\s+(${LANG_WORDS})$`), "").replace(/^(the (word|letter|symbol|character|phrase)|a|an|the)\s+/, "").replace(/^["']|["']$/g, "").trim();
  if (/^(what is this|what('| i)?s this|what does this mean|what is it|what does it mean|explain this|explain that|tell me about this|what is that|what does that mean)$/.test(q)) return { kind: "this" };
  if ((m = q.match(/^(?:what (?:does|do) (.+) mean|what is the meaning of (.+)|what(?:'s| is) the meaning of (.+)|meaning of (.+)|what does (.+) mean in english)$/))) { const p = trim(m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]); return p ? { kind: "meaning", phrase: p } : null; }
  if ((m = q.match(/^(?:how (?:do|would|can|should) (?:you|i|we) (?:pronounce|read) (.+)|how to (?:pronounce|read) (.+)|pronunciation of (.+)|how is (.+) pronounced|how (?:do|can) i say (.+) correctly)$/))) { const p = trim(m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]); return p ? { kind: "pronounce", phrase: p } : null; }
  if ((m = q.match(/^(?:how (?:do|would|can) (?:you|i|we) say (.+)|how to say (.+)|translate (.+)|what is (.+) in (?:${LANG_WORDS})|how do you say (.+) in (?:${LANG_WORDS}))$/))) { const p = trim(m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]); return p ? { kind: "say", phrase: p } : null; }
  if ((m = q.match(/^(?:give me |show me |can i have |i want )?an? example(?: of (.+)| with (.+))?$/))) return m[1] || m[2] ? { kind: "example", phrase: trim(m[1] ?? m[2]) } : { kind: "this" };
  if ((m = q.match(/^use (.+) in a sentence$/))) return { kind: "example", phrase: trim(m[1]) };
  if ((m = q.match(/^what is (.+)$/))) { const p = trim(m[1]); return p && !/^(this|that|it)$/.test(p) ? { kind: "meaning", phrase: p } : { kind: "this" }; }
  return null;
}

function slideFor(title: string, e: Entry): BoardSlide {
  return { kind: "answer", source: "course", title: title.slice(0, 80), itemId: e.item.id, main: e.item.text, roman: e.item.roman, meaning: e.kind === "vocab" ? e.item.meaning : undefined, guide: e.item.guide, example: e.item.example };
}

function explain(intent: NonNullable<Intent>, e: Entry): { text: string; spokenTarget: string | null; example?: boolean } {
  const w = e.item;
  const roman = w.roman ? ` (${w.roman})` : "";
  switch (intent.kind) {
    case "meaning": return { text: e.kind === "vocab" ? `"${w.text}"${roman} means "${firstMeaning(w.meaning)}".` : `"${w.text}" is read "${w.roman ?? w.text}". ${w.guide}.`, spokenTarget: w.say };
    case "say": return { text: `You say "${w.text}"${roman}.`, spokenTarget: w.say };
    case "pronounce": return { text: `Say it like this: ${w.guide}. That is a written hint: I cannot hear whether you say it right.`, spokenTarget: w.say };
    case "example": return w.example
      ? { text: `For example: ${w.example.text}${w.example.roman ? ` (${w.example.roman})` : ""}. That means "${w.example.meaning}".`, spokenTarget: w.example.text, example: true }
      : { text: `I don't have an example for "${w.text}" in this lesson.`, spokenTarget: null };
    case "this": return { text: e.kind === "vocab" ? `This is "${w.text}"${roman}, meaning "${firstMeaning(w.meaning)}". ${w.guide}.` : `This is "${w.text}", read "${w.roman ?? w.text}". ${w.guide}.`, spokenTarget: w.say };
  }
}

/**
 * Answer from the course, or null. `current` is the item on the board right now (what "this" means); `lessonId` is the lesson being taught, whose
 * items win when a word appears in several lessons.
 */
export function answerFromCourse(question: string, o: { entries: readonly Entry[]; current?: Entry | null; lessonId?: string }): LocalAnswer | null {
  const q = squash(question).replace(/\s+(please|thanks|thank you)$/g, "").replace(/^(ok|okay|please|hey|so|um|uh|can you tell me|could you tell me|tell me|i want to know|i wanna know)\s+/g, "").trim();
  const intent = intentOf(q);
  if (!intent || q.length > 160) return null;

  let hit: Entry | null = null;
  let several: Entry[] = [];
  if (intent.kind === "this" || (intent.kind === "example" && !("phrase" in intent && intent.phrase))) {
    hit = o.current ?? null;
  } else if ("phrase" in intent) {
    const p = normalizeAnswer(intent.phrase);
    if (!p) return null;
    const exact = o.entries.filter((e) =>
      intent.kind === "say"
        ? meaningParts(e.item.meaning).includes(p) && e.kind === "vocab"
        : [e.item.text, ...(e.item.roman ? [e.item.roman] : []), ...e.item.accept].some((a) => normalizeAnswer(a) === p),
    );
    // the same word in several lessons is one answer; different words that match are asked about
    const distinct = new Map<string, Entry>();
    for (const e of exact) { const k = normalizeAnswer(e.item.text); const had = distinct.get(k); if (!had || (e.lessonId === o.lessonId && had.lessonId !== o.lessonId)) distinct.set(k, e); }
    const list = [...distinct.values()];
    if (list.length === 1) hit = list[0];
    else if (list.length > 1) {
      const inLesson = list.filter((e) => e.lessonId === o.lessonId);
      if (inLesson.length === 1) hit = inLesson[0]; else several = list.slice(0, 3);
    }
  }
  if (several.length > 1) {
    const text = `I found a few: ${several.map((e) => `${e.item.text}${e.item.roman ? ` (${e.item.roman})` : ""}, ${firstMeaning(e.item.meaning)}`).join("; ")}. Which one do you mean?`;
    return { text, say: [{ id: "ans:several", voice: "native", text }], slide: { kind: "answer", source: "course", title: q.slice(0, 80), lines: several.map((e) => `${e.item.text}${e.item.roman ? ` (${e.item.roman})` : ""} · ${firstMeaning(e.item.meaning)}`) } };
  }
  if (!hit) return null;
  const ex = explain(intent, hit);
  const say: Utterance[] = [];
  if (ex.spokenTarget) say.push({ id: "ans:target", text: ex.spokenTarget, voice: "target", rate: ex.example ? 0.88 : 0.72 });
  say.push({ id: "ans:native", text: ex.text, voice: "native" });
  const slide = slideFor(question, hit);
  if (ex.example && hit.item.example) {
    slide.main = hit.item.example.text;
    slide.roman = hit.item.example.roman;
    slide.meaning = hit.item.example.meaning;
    slide.guide = undefined;
    slide.example = undefined;
  }
  if (intent.kind === "pronounce") slide.lines = [PRONUNCIATION_NOTE];
  return { text: ex.text, say, slide };
}

/** what the teacher says when the course has no answer and the AI cannot be asked */
export const NOT_IN_COURSE = (aiOn: boolean): string =>
  aiOn
    ? "I don't have that in this lesson."
    : "I can only answer from this lesson. Switch on the AI in Settings if you want me to answer other questions (nothing is sent unless you do).";
