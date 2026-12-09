import { useEffect, useState } from "react";
import { ACTIVITIES, resolveAskTask, type Activity, type AskAction } from "./browserActions";
import { useVoiceCommand } from "./useVoiceCommand";
import { VoiceActionLink } from "./VoiceActionLink";

const UNSUPPORTED_COMMAND = "I couldn't match that request to a web tool. Try one of the actions below.";

export function BrowserAsk({ open, writeNote, prepareTask, initialPrompt, clearInitialPrompt, microphoneId }: {
  open(action: Activity): void;
  writeNote(text: string): void;
  prepareTask(steps: AskAction[]): void;
  initialPrompt?: string;
  clearInitialPrompt?: () => void;
  microphoneId: string | null;
}) {
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState("");
  const [link, setLink] = useState<{ href: string; label: string }>();
  useEffect(() => {
    if (!initialPrompt) return;
    setInput(initialPrompt.trim());
    setLink(undefined);
    setFeedback(UNSUPPORTED_COMMAND);
    clearInitialPrompt?.();
  }, [initialPrompt, clearInitialPrompt]);

  function runCommand(text: string, spoken = false) {
    setLink(undefined);
    setFeedback("");
    const steps = resolveAskTask(text, spoken);
    if (steps && steps.length > 1) {
      prepareTask(steps);
      return;
    }
    const action = steps?.[0];
    if (action?.type === "activity") {
      open(action.id);
    } else if (action?.type === "draft") {
      writeNote(action.text);
    } else if (action?.type === "site") {
      if (spoken) {
        // Recognition finishes after user activation expires. The current tab can still navigate.
        window.location.assign(action.href);
      } else {
        window.open(action.href, "_blank", "noopener,noreferrer");
        setLink(action);
      }
    } else {
      setFeedback(UNSUPPORTED_COMMAND);
    }
  }

  const voice = useVoiceCommand(microphoneId, (command) => {
    setInput(command);
    runCommand(command, true);
  });

  return (
    <>
      <header className="page-head">
        <h1>Ask NewQ</h1>
        <p className="lead">Speak or type a task. Connect steps with “then” to use several NewQ tools.</p>
      </header>
      <section className="panel web-tool">
        <form className="web-tool" onSubmit={(event) => {
          event.preventDefault();
          if (!voice.busy && input.trim()) runCommand(input);
        }}>
          <label htmlFor="browser-ask">What would you like to do?</label>
          <div className="web-tool-actions">
            <input id="browser-ask" placeholder="Open Chrome and search YouTube for guitar lessons" maxLength={2048}
              value={input} onChange={(event) => { setInput(event.target.value); setLink(undefined); setFeedback(""); }}
              disabled={voice.busy} required />
            <button type="submit" className="primary" disabled={voice.busy}>Run command</button>
            {voice.busy
              ? <button type="button" onClick={voice.cancel}>Cancel voice</button>
              : <button type="button" onClick={() => { setFeedback(""); setLink(undefined); void voice.start(); }}>Speak command</button>}
            <VoiceActionLink className="voice-action-link" />
          </div>
        </form>
        <p className="hint">Try “Search YouTube for photosynthesis, then write a note saying plants use sunlight.” Speak in English.</p>
        {(feedback || voice.message) && <p role="status">{feedback || voice.message}</p>}
        {link && <p>Tab stayed closed? <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a></p>}
        <div className="web-tool-actions">
          {ACTIVITIES.map(({ id, label }) => <button type="button" key={id} onClick={() => open(id)}>{label}</button>)}
        </div>
      </section>
    </>
  );
}
