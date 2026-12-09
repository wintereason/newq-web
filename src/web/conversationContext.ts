import { resolveAskTask, type AskAction } from "./browserActions";

export interface VoiceTurn {
  command: string;
  steps?: AskAction[];
}

function lastStep(turns: readonly VoiceTurn[], type: AskAction["type"]) {
  return [...turns].reverse().flatMap((turn) => [...(turn.steps ?? [])].reverse()).find((step) => step.type === type);
}

/** Resolve explicit references against earlier turns in this window. */
export function resolveVoiceTurn(text: string, turns: readonly VoiceTurn[] = [], spoken = false): VoiceTurn {
  const command = text.trim();
  const followUp = command.replace(/[.!?]+$/, "");
  const priorSite = lastStep(turns, "site");
  const priorDraft = lastStep(turns, "draft");
  const previousUrl = priorSite?.type === "site" ? new URL(priorSite.href) : undefined;

  const addition = command.match(/^add\s+to\s+(?:that|the|my)\s+(?:note|draft)\s*(?::|saying\s+)?\s+(.+)$/is)?.[1].trim();
  if (addition) {
    const note = priorDraft?.type === "draft" ? `${priorDraft.text}\n\n${addition}` : "";
    return { command, steps: note && note.length <= 2000 ? [{ type: "draft", text: note, label: "Write the note in Studio" }] : undefined };
  }

  if (/^(?:do that again|repeat (?:that|the last task))$/i.test(followUp)) {
    return { command, steps: [...turns].reverse().find((turn) => turn.steps?.length)?.steps };
  }

  const replacement = followUp.match(/^search\s+(?:for\s+)?(.+?)\s+(?:there|instead)$/i)?.[1];
  if (replacement) {
    const provider = previousUrl?.hostname === "www.youtube.com" ? "YouTube"
      : previousUrl?.hostname === "www.google.com" ? "Google" : undefined;
    return { command, steps: provider ? resolveAskTask(`search ${provider} for ${replacement}`) : undefined };
  }

  const switchProvider = followUp.match(/^search\s+(?:for\s+)?(?:that|the same thing)\s+on\s+(youtube|google)$/i)?.[1];
  if (switchProvider) {
    const query = previousUrl?.searchParams.get("search_query") ?? previousUrl?.searchParams.get("q");
    return { command, steps: query ? resolveAskTask(`search ${switchProvider} for ${query}`) : undefined };
  }

  return { command, steps: resolveAskTask(command, spoken) };
}
