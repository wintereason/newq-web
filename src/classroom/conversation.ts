import { allLessons, LANGUAGES, type LangId } from "../learning/content";
import { normalizeAnswer } from "../learning/text";
import { answerFromCourse, entriesOf, type LocalAnswer } from "./qa";
import type { Turn } from "./askAi";

type Phrase = { text: string; roman?: string; note: string };
const phrases: Record<LangId, [morning: Phrase, water: Phrase]> = {
  fr: [
    { text: "Bonjour", note: "Use this polite greeting in the morning and during the day." },
    { text: "Je veux boire de l’eau.", note: "This is a direct way to say you want to drink water." },
  ],
  ja: [
    { text: "おはようございます", roman: "Ohayō gozaimasu", note: "This is the polite morning greeting." },
    { text: "水が飲みたいです。", roman: "Mizu ga nomitai desu", note: "This is a polite way to say you want to drink water." },
  ],
  ko: [
    { text: "좋은 아침이에요", roman: "Joeun achimieyo", note: "This means good morning. For an everyday greeting, Koreans often say hello instead." },
    { text: "물을 마시고 싶어요.", roman: "Mureul masigo sipeoyo", note: "This is a polite way to say you want to drink water." },
  ],
  zh: [
    { text: "早上好", roman: "Zǎoshang hǎo", note: "Use this to greet someone in the morning." },
    { text: "我想喝水。", roman: "Wǒ xiǎng hē shuǐ", note: "This is a natural way to say you want to drink water." },
  ],
};
const meanings = ["Good morning", "I want to drink water"] as const;
const lessonEntries = allLessons().map(lesson => ({ lang: lesson.lang, entries: entriesOf([lesson]) }));

function phraseAnswer(phrase: Phrase, meaning: string): LocalAnswer {
  return {
    text: phrase.note,
    slide: { kind: "answer", source: "phrasebook", title: "Say it like this", main: phrase.text, roman: phrase.roman, meaning },
    say: [
      { id: "phrase:explanation", text: phrase.note, voice: "native" },
      { id: "phrase:model", text: phrase.text, voice: "target" },
    ],
  };
}

function askedPhrase(question: string, previous?: string): string {
  const q = question.trim();
  if (/^(?:and\s+)?how (?:do|can|would) (?:i|you|we) say (?:that|it)[.!?]*$/i.test(q)) return previous ?? q;
  return q
    .replace(/(?:[,.;!?]\s*(?:and\s+)?|\s+and\s+)how (?:do|can|would) (?:i|you|we|u) say (?:that|it)[.!?]*$/i, "")
    .replace(/^(?:(?:can|could|would) you )?(?:teach me (?:some )?(?:simple |basic )?(?:words?|phrases?) (?:like|such as) |teach me (?:how to say )?|(?:how (?:do|can|would) (?:i|you|we)|how to) say |translate |say )/i, "")
    .replace(/^(?:the )?(?:word|phrase|sentence)\s+/i, "")
    .replace(/\s+(please|thank you)[.!?]*$/i, "")
    .replace(/\s+in (?:french|japanese|korean|mandarin(?: chinese)?|chinese)[.!?]*$/i, "");
}

export function answerConversation(question: string, lang: LangId, history: readonly Turn[]): LocalAnswer | null {
  const previous = [...history].reverse().find(turn => turn.role === "user")?.text;
  const phrase = askedPhrase(question, previous);
  const key = normalizeAnswer(phrase);
  const index = meanings.findIndex(meaning => normalizeAnswer(meaning) === key);
  if (index === 0 || index === 1) return phraseAnswer(phrases[lang][index], meanings[index]);

  const entries = lessonEntries.filter(group => group.lang === lang).flatMap(group => group.entries);
  const direct = answerFromCourse(question, { entries });
  if (direct) return direct;
  return /^[\p{L}\p{N}]/u.test(phrase.trim()) && phrase.trim().length <= 140
    ? answerFromCourse("How do I say " + phrase.replace(/[.!?]+$/, "") + " in " + (lang === "zh" ? "Mandarin" : LANGUAGES[lang].name), { entries })
    : null;
}
