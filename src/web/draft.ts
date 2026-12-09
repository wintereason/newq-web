export function sentences(text: string): string[] {
  return text.trim().split(/(?<=[.!?。！？])\s+|\n+/u).map((line) => line.trim()).filter(Boolean);
}

export function formatBrowserDraft(text: string, kind: string): string {
  const source = text.trim();
  if (!source || kind === "transcript") return source;
  const lines = sentences(source);
  if (kind === "notes") return lines.map((line) => `- ${line}`).join("\n");
  return lines.slice(0, 4).join(" ");
}
