import { isKnownSiteHome } from "../runtime-core/apps/appAgent";
import type { AskAction } from "./browserActions";

export function allowVoiceNavigation(href: string): boolean {
  if (isKnownSiteHome(href)) return true;
  let url: URL;
  try { url = new URL(href); } catch { return false; }
  if (url.username || url.password || url.hash) return false;
  const param = url.origin === "https://www.youtube.com" && url.pathname === "/results" ? "search_query"
    : url.origin === "https://www.google.com" && url.pathname === "/search" ? "q" : undefined;
  const query = [...url.searchParams];
  return !!param && query.length === 1 && query[0][0] === param && !!query[0][1].trim();
}

export function canRunVoiceTask(steps: readonly AskAction[]) {
  const sites = steps.filter((step) => step.type === "site");
  return sites.length <= 1 && steps.length - sites.length <= 1 && sites.every(({ href }) => allowVoiceNavigation(href));
}
