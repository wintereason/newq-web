import { sketchFromText } from "../shared/studyDiagram.mjs";
import type { Step } from "../study/contracts";

/** One topic of an imported document, ready for the whiteboard. */
export interface StudyTopic {
  title: string;
  text: string;
  shapes: Step["shapes"];
}

const MAX_TEXT = 700;
const SENTENCE = /(?<=[.!?。！？])\s+|\n+/u;

const clean = (line: string) => line.replace(/\s+/g, " ").trim();

function titleOf(text: string): string {
  const first = clean(text.split(SENTENCE)[0] ?? text);
  return first.length <= 64 ? first : first.slice(0, 63).replace(/\s+\S*$/, "") + "…";
}

/** Group sentences so each topic stays a readable size. */
function chunk(text: string, max: number): string[] {
  const parts = text.split(SENTENCE).map(clean).filter(Boolean);
  const out: string[] = [];
  let current = "";
  for (const part of parts) {
    if (current && current.length + part.length + 1 > max) {
      out.push(current);
      current = "";
    }
    current = current ? current + " " + part : part;
  }
  if (current) out.push(current);
  return out;
}

/**
 * Turns an imported document into topics for the website's Study whiteboard:
 * a title, the explanation text, and a small 2D sketch of each topic.
 * Pure and local: nothing leaves the browser, so it also works on a static
 * deployment with no AI service.
 */
export function topicsFromDocument(text: string, max = 12): StudyTopic[] {
  const raw = String(text ?? "");
  const lines = raw.split(/\r?\n/).map(clean).filter(Boolean);
  if (!lines.length || max < 1) return [];

  const headings = /^#{1,6}\s+\S/m.test(raw);
  const sections: { title: string; body: string[] }[] = [];
  if (headings) {
    let current: { title: string; body: string[] } | undefined;
    for (const line of lines) {
      const heading = line.match(/^#{1,6}\s+(.*)$/);
      if (heading) {
        if (current) sections.push(current);
        current = { title: clean(heading[1]), body: [] };
      } else if (current) {
        current.body.push(line);
      } else {
        current = { title: "", body: [line] };
      }
    }
    if (current) sections.push(current);
  } else {
    // No headings: group the prose into three-sentence topics.
    const sentences = lines.join(" ").split(SENTENCE).map(clean).filter(Boolean);
    for (let index = 0; index < sentences.length; index += 3) {
      sections.push({ title: "", body: [sentences.slice(index, index + 3).join(" ")] });
    }
  }

  const topics: StudyTopic[] = [];
  for (const section of sections) {
    const body = section.body.join("\n").trim();
    if (!body) continue;
    for (const part of chunk(body, MAX_TEXT)) {
      const title = section.title || titleOf(part);
      topics.push({ title, text: part, shapes: sketchFromText(part) });
      if (topics.length >= max) return topics;
    }
  }
  return topics;
}
