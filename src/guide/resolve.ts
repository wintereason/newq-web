import { GUIDE_FACTS, GUIDE_PAGES, pageLabel, type GuidePage, type GuidePageId } from "./knowledge";

/** What the home guide answers with. `page` = a NewQ page that helps with this. */
export interface GuideReply {
  title: string;
  answer: string;
  page?: GuidePageId;
  steps?: string[];
  /** the user clearly asked to go there, so the page opens at once */
  open?: boolean;
  suggestions?: string[];
}

export const GUIDE_SUGGESTIONS: readonly string[] = [
  "What can Study Hub do?",
  "How do I change my voice?",
  "Open privacy settings",
  "What languages can I learn?",
];

const MIN_SCORE = 2;
const OPEN_INTENT = /\b(open|go to|take me|show me|bring up|launch|where(?:'s| is| can i find))\b/i;
const GREETING = /^(?:hi|hello|hey|yo|namaste|good (?:morning|afternoon|evening))\b/i;
const HELP = /\b(?:what can you do|who are you|how can you help|what are you|help)\b/i;

const normalize = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^a-z0-9\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-phrase match, allowing a plural "s" on the last word. */
function phraseMatches(text: string, phrase: string): boolean {
  const p = normalize(phrase);
  if (!p) return false;
  return new RegExp(`(?:^|\\s)${escapeRegExp(p)}s?(?=\\s|$)`).test(text);
}

function scoreEntry(text: string, entry: { keywords: readonly string[]; label?: string }): number {
  let score = 0;
  for (const keyword of entry.keywords) {
    if (!phraseMatches(text, keyword)) continue;
    const words = keyword.trim().split(/\s+/).length;
    score += words * 2;
    if (entry.label && normalize(keyword) === normalize(entry.label)) score += 2;
  }
  return score;
}

export interface ResolveOptions {
  /** true in the website build, where some Windows-only pages do not exist */
  web?: boolean;
}

function pageReply(page: GuidePage, open: boolean, web: boolean): GuideReply {
  if (web && page.webAvailable === false) {
    return {
      title: page.label,
      answer: `${page.summary} This one is in the Windows app.`,
      steps: [...page.steps],
    };
  }
  return {
    title: page.label,
    answer: page.summary,
    page: page.id,
    steps: [...page.steps],
    open,
  };
}

const GREETING_REPLY: GuideReply = {
  title: "Hi, I'm your NewQ guide",
  answer: "Ask me about a NewQ feature, or tell me what you want to do and I'll open the right page with steps. Anything outside NewQ goes to Ask NewQ.",
  suggestions: [...GUIDE_SUGGESTIONS],
};

const HELP_REPLY: GuideReply = {
  title: "What I can do",
  answer: "I know my way around NewQ: I can explain a feature, open its page, and give you the steps. For general questions or tasks on your PC I hand over to Ask NewQ.",
  suggestions: [...GUIDE_SUGGESTIONS],
};

/**
 * Answers a message from the home guide's own knowledge, or returns null when
 * the question is not about NewQ and should go to Ask NewQ.
 */
export function resolveGuide(raw: string, options: ResolveOptions = {}): GuideReply | null {
  const text = normalize(raw);
  if (!text) return null;
  if (GREETING.test(text) && text.split(" ").length <= 5) return GREETING_REPLY;
  if (HELP.test(text)) return HELP_REPLY;

  let page: GuidePage | undefined;
  let pageScore = 0;
  for (const entry of GUIDE_PAGES) {
    const score = scoreEntry(text, entry);
    if (score > pageScore) {
      page = entry;
      pageScore = score;
    }
  }

  let fact: (typeof GUIDE_FACTS)[number] | undefined;
  let factScore = 0;
  for (const entry of GUIDE_FACTS) {
    const score = scoreEntry(text, { keywords: entry.keywords, label: entry.title });
    if (score > factScore) {
      fact = entry;
      factScore = score;
    }
  }

  const open = OPEN_INTENT.test(raw);
  if (page && pageScore >= MIN_SCORE && pageScore >= factScore) return pageReply(page, open, options.web === true);
  if (fact && factScore >= MIN_SCORE) return { title: fact.title, answer: fact.answer };
  return null;
}

/** Short label for a page card button ("Open Study Hub"). */
export const openLabel = (id: GuidePageId): string => `Open ${pageLabel(id)}`;
