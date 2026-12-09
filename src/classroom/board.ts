/**
 * What the smartboard shows. A slide is plain data: the screen draws it, the tests read it. Course slides and everyday phrases are written into the app. AI answers are labelled on the board.
 */
export interface BoardExample { text: string; roman?: string; meaning: string }

export interface BoardSlide {
  kind: "title" | "item" | "recap" | "answer";
  /** the lesson, or the question being answered */
  title: string;
  itemId?: string;
  /** a line under the title */
  subtitle?: string;
  /** the big thing on the board: the letter, the word or the sentence in its own script */
  main?: string;
  roman?: string;
  meaning?: string;
  /** the learner-friendly pronunciation guide (authored) */
  guide?: string;
  example?: BoardExample;
  /** the recap: every item of the lesson as a small tile */
  grid?: Array<{ text: string; roman?: string; meaning?: string }>;
  /** several lines of plain text (an answer) */
  lines?: string[];
  /** "3 of 12" */
  progress?: { index: number; total: number };
  /** Content source shown on the board. */
  source: "course" | "ai" | "phrasebook";
}

export const AI_LABEL = "AI answer: it may contain mistakes";
export const COURSE_LABEL = "From your course";
export const PRONUNCIATION_NOTE = "NewQ checks the words it hears. It cannot verify pronunciation or tones.";
