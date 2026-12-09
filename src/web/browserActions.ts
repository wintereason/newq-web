import { siteUrl } from "../runtime-core/apps/appAgent";

const OPEN_BROWSER = /^(?:open|launch|start)\s+(?:(?:google )?chrome|(?:microsoft )?edge|brave|firefox|(?:a )?(?:new )?(?:browser|tab))(?:\s*,\s*(?:and(?: then)?\s+|then\s+)?|\s+(?:and(?: then)?|then|to)\s+|$)/i;
const OPEN_SITE = /^(?:open|visit|go to|navigate to)\s+/i;
const SEARCH_YOUTUBE = /^(?:search\s+(?:for\s+)?|find\s+)(.+?)\s+on\s+youtube$/i;
const YOUTUBE_SEARCH = /^(?:search\s+(?:on\s+)?youtube|youtube\s+search)(?:\s+(?:for\s+)?(.+))?$/i;
const YOUTUBE_VIDEOS = /^find\s+(?:youtube\s+)?videos\s+(?:about|on)\s+(.+)$/i;
const WEB_SEARCH = /^(?:search\s+(?:the\s+web|(?:on\s+)?google)\s+(?:for\s+)?|search\s+(?:for\s+)?|google\s+)(.+)$/i;
const GOOGLE = siteUrl("google")!.url;
const YOUTUBE = siteUrl("youtube")!.url;

function searchLink(base: string, path: string, param: string, query: string, service: string) {
  const url = new URL(path, base);
  url.searchParams.set(param, query);
  return { href: url.href, label: `Search ${service} in a new tab` };
}

export function browserAction(prompt: string): { href: string; label: string } | undefined {
  const request = prompt.trim().replace(/^please\s+/i, "");
  const browser = request.match(OPEN_BROWSER);
  const command = browser ? request.slice(browser[0].length).trim() : request;
  if (browser && !command) return { href: GOOGLE, label: "Open Google in a new tab" };

  const youtube = command.match(YOUTUBE_VIDEOS) ?? command.match(SEARCH_YOUTUBE) ?? command.match(YOUTUBE_SEARCH);
  if (youtube) {
    const query = youtube[1]?.trim();
    return query && query.toLowerCase() !== "for"
      ? searchLink(YOUTUBE, "/results", "search_query", query, "YouTube")
      : { href: YOUTUBE, label: "Open YouTube in a new tab" };
  }
  const opening = command.match(OPEN_SITE);
  const site = siteUrl(opening ? command.slice(opening[0].length) : command);
  if (site) return { href: site.url, label: `Open ${site.host === "youtube.com" ? "YouTube" : site.host} in a new tab` };
  if (/^search\s+(?:on\s+)?google$/i.test(command)) return { href: GOOGLE, label: "Open Google in a new tab" };

  const query = command.match(WEB_SEARCH)?.[1].trim();
  return query ? searchLink(GOOGLE, "/search", "q", query, "Google") : undefined;
}

const ACTIVITIES = [
  { id: "record", label: "Write or record in Studio", names: /^(?:newq )?studio$|^(?:a )?(?:draft|recording|meeting notes|text editor|notepad)(?: in (?:newq )?studio)?$/i },
  { id: "dictate", label: "Open Dictation", names: /^(?:dictate|dictation|transcribe my voice)$/i },
  { id: "study", label: "Open Study Hub", names: /^study hub$|^(?:a |my |this )?(?:pdf|document|presentation|study notes|file|file picker)$/i },
  { id: "learn", label: "Open Language Teacher", names: /^(?:a language|language teacher|a language lesson)$/i },
] as const;

export { ACTIVITIES };
export type Activity = (typeof ACTIVITIES)[number]["id"];

export function resolveAskCommand(text: string, spoken = false) {
  const command = text.trim().replace(/^please\s+/i, "");
  const normalized = spoken ? command.replace(/[.!?]+$/, "").trim() : command;
  const note = command.match(/^(?:write|create|add)\s+(?:a\s+)?(?:note|draft)\s*(?::|saying\s+|with\s+the\s+text\s+)\s*(.+)$/is)?.[1].trim();
  if (note && note.length <= 2000) return { type: "draft", text: note, label: "Write the note in Studio" } as const;
  const target = normalized.replace(/^(?:open|start|launch|go to|import|read|summarize|make|learn)\s+(?:the\s+)?/i, "");
  const activity = ACTIVITIES.find(({ names }) => names.test(target));
  if (activity) return { type: "activity", id: activity.id } as const;
  const link = browserAction(normalized);
  return link ? { type: "site", ...link } as const : undefined;
}

export type AskAction = NonNullable<ReturnType<typeof resolveAskCommand>>;

/** Validate every step before handing a task to the browser tools. A browser name qualifies the first web action. */
export function resolveAskTask(text: string, spoken = false): AskAction[] | undefined {
  const request = text.trim().replace(/^please\s+/i, "");
  const browser = request.match(OPEN_BROWSER);
  const task = browser ? request.slice(browser[0].length) || request : request;
  const parts = task.split(/\s*,?\s+(?:and then|then|and also)\s+(?=(?:please\s+)?(?:open|start|launch|go|search|find|import|read|summarize|make|learn|dictate|write|create|add)\b)(?=(?:[^"“”]*["“”][^"“”]*["“”])*[^"“”]*$)/i);
  if (parts.length > 6) return;
  const steps = parts.map((part) => resolveAskCommand(part, spoken));
  if (steps.every((step): step is AskAction => step !== undefined)) return steps;
}
