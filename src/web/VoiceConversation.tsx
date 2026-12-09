import { useEffect, useRef, useState } from "react";
import { VOICE_HOLD_KEYS, type Prefs } from "../state/settings";
import { ACTIVITIES, type Activity, type AskAction } from "./browserActions";
import { useVoiceCommand } from "./useVoiceCommand";
import { resolveVoiceTurn, type VoiceTurn } from "./conversationContext";
import { canRunVoiceTask } from "./voiceAutoAction";

const BAR_SHAPE = [0.24, 0.54, 0.37, 0.83, 0.61, 1, 0.72, 0.92, 0.48, 0.68, 0.33, 0.45, 0.22];
const TURN_LIMIT = 30;

export function VoiceConversation({ active, microphoneId, holdKey, setHoldKey, open, writeNote, prepareTask }: {
  active: boolean;
  microphoneId: string | null;
  holdKey: Prefs["voiceHoldKey"];
  setHoldKey(key: Prefs["voiceHoldKey"]): void;
  open(action: Activity): void;
  writeNote(text: string): void;
  prepareTask(steps: AskAction[]): void;
}) {
  const turns = useRef<VoiceTurn[]>([]);
  const holdPad = useRef<HTMLButtonElement>(null);
  const resultTab = useRef<{ window: Window; used: boolean }>();
  const [lastCommand, setLastCommand] = useState("");
  const [result, setResult] = useState("");
  const [review, setReview] = useState<AskAction[]>();
  const held = useRef<"key" | "pointer">();
  const [holding, setHolding] = useState(false);

  function runCommand(command: string) {
    const turn = resolveVoiceTurn(command, turns.current, true);
    turns.current = [...turns.current, turn].slice(-TURN_LIMIT);
    setLastCommand(turn.command);
    setReview(undefined);
    if (!turn.steps?.length) {
      closeUnusedResult();
      setResult("I couldn't match that command. Try naming a website or a NewQ tool.");
      return;
    }

    if (canRunVoiceTask(turn.steps)) {
      const site = turn.steps.find((step) => step.type === "site");
      if (!site || openResult(site.href)) {
        if (!site) closeUnusedResult();
        for (const step of turn.steps) {
          if (step.type === "activity") open(step.id);
          if (step.type === "draft") writeNote(step.text);
        }
        setResult(site ? `Opened ${new URL(site.href).hostname.replace(/^www\./, "")}.` : "Opened your NewQ tool.");
        return;
      }
    }

    closeUnusedResult();
    setResult("Review this action before continuing.");
    setReview(turn.steps);
  }

  function closeUnusedResult() {
    if (!resultTab.current || resultTab.current.used) return;
    resultTab.current.window.close();
    resultTab.current = undefined;
  }

  function openResult(href: string): boolean {
    const tab = resultTab.current;
    if (!tab || tab.window.closed) return false;
    try {
      tab.window.location.href = href;
      tab.used = true;
      return true;
    } catch { return false; }
  }

  const voice = useVoiceCommand(microphoneId, runCommand, true);

  function prepareResultTab() {
    if (!resultTab.current || resultTab.current.window.closed) {
      // A click can open a result tab. Speech recognition completes asynchronously.
      const tab = window.open("about:blank", "_blank");
      if (tab) {
        tab.opener = null;
        tab.document.title = "NewQ results";
        tab.document.body.textContent = "NewQ will open website results in this tab.";
        resultTab.current = { window: tab, used: false };
      }
    }
  }

  function startHold(source: "key" | "pointer") {
    if (held.current || voice.busy) return;
    held.current = source;
    setHolding(true);
    setResult("");
    setReview(undefined);
    void voice.start(true);
  }

  function endHold(source: "key" | "pointer") {
    if (held.current !== source) return;
    held.current = undefined;
    setHolding(false);
    if (!voice.busy) return;
    prepareResultTab();
    void voice.release();
  }

  function cancelHold() {
    held.current = undefined;
    setHolding(false);
    voice.cancel();
  }

  const handlers = useRef({ startHold, endHold, cancelHold });
  handlers.current = { startHold, endHold, cancelHold };
  useEffect(() => {
    if (!active) return;
    const onDown = (event: KeyboardEvent) => {
      if (event.code === "Escape" && held.current) { handlers.current.cancelHold(); return; }
      if (event.code !== holdKey || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,a,button:not(.voice-hold-pad),[contenteditable]")) return;
      event.preventDefault();
      if (!event.repeat) handlers.current.startHold("key");
    };
    const onUp = (event: KeyboardEvent) => {
      if (event.code !== holdKey || held.current !== "key") return;
      event.preventDefault();
      handlers.current.endHold("key");
    };
    const onBlur = () => { if (held.current) handlers.current.cancelHold(); };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
      handlers.current.cancelHold();
    };
  }, [active, holdKey]);

  useEffect(() => {
    if (voice.busy || holding || !voice.message) return;
    closeUnusedResult();
  }, [voice.busy, holding, voice.message]);

  useEffect(() => () => {
    closeUnusedResult();
  }, []);

  function renderReview(steps: AskAction[]) {
    if (steps.length > 1) return <button type="button" onClick={() => prepareTask(steps)}>Review {steps.length} steps</button>;
    const step = steps[0];
    if (step.type === "site") return <a href={step.href} target="_blank" rel="noopener noreferrer">{step.label}</a>;
    if (step.type === "draft") return <button type="button" onClick={() => writeNote(step.text)}>{step.label}</button>;
    return <button type="button" onClick={() => open(step.id)}>{ACTIVITIES.find(({ id }) => id === step.id)?.label}</button>;
  }

  return (
    <section className="voice-console" aria-label="Voice to Action" hidden={!active}>
      <h1>Voice to Action</h1>
      <div className="voice-wave" aria-hidden="true" data-active={voice.level > 0.02}>
        {BAR_SHAPE.map((weight, index) => <span key={index} style={{ height: `${3 + voice.level * weight * 30}px` }} />)}
      </div>
      <div className="voice-console-tools">
        <button ref={holdPad} className="primary voice-hold-pad" type="button" aria-pressed={holding}
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            startHold("pointer");
          }}
          onPointerUp={() => endHold("pointer")}
          onPointerCancel={cancelHold}
        >Hold to speak</button>
        <label>Shortcut <select value={holdKey} disabled={voice.busy || holding}
          onChange={(event) => {
            const key = VOICE_HOLD_KEYS.find((candidate) => candidate === event.target.value);
            if (key) {
              setHoldKey(key);
              holdPad.current?.focus();
            }
          }}>
          {VOICE_HOLD_KEYS.map((key) => <option key={key} value={key}>{key === "KeyV" ? "V" : key}</option>)}
        </select></label>
        {lastCommand && <button type="button" onClick={() => { turns.current = []; setLastCommand(""); setResult(""); setReview(undefined); }}>Clear context</button>}
      </div>
      <p role="status">{voice.message || (holding ? "Hold while speaking." : `Hold ${holdKey === "KeyV" ? "V" : holdKey} to speak.`)}</p>
      {lastCommand && <p className="voice-last-command">{lastCommand}</p>}
      {result && <p role="status">{result}</p>}
      {review && renderReview(review)}
    </section>
  );
}
