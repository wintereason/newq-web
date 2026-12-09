import { useEffect, useReducer, useRef, useState } from "react";
import { desktop } from "../../desktop";
import { CAN_START_VOICE, companionReducer, initialCompanionState } from "../../state/companionState";
import { parseRuntimeEvent } from "../../types/runtime-events";
import { TaskPanel } from "../../components/TaskPanel";
import { useWorkBudget, workBudgetText, workLimitMessage } from "../../bar/useWorkBudget";
import { AskContext } from "./AskContext";

/** Typed commands: "how much space is on D", "open Calculator". NewQ checks the target and asks when more information or confirmation is needed. */
export function AskPage({ reviewWorkflows, initialPrompt, clearInitialPrompt }: {
  reviewWorkflows: (ids: string[]) => void;
  initialPrompt?: string;
  clearInitialPrompt?: () => void;
}) {
  const [state, dispatch] = useReducer(companionReducer, initialCompanionState);
  const [draft, setDraft] = useState("");
  const [submitError, setSubmitError] = useState("");
  const budget = useWorkBudget();
  const epoch = useRef<number | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (!initialPrompt) return;
    setDraft(initialPrompt);
    clearInitialPrompt?.();
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [initialPrompt, clearInitialPrompt]);

  useEffect(() => {
    if (!budget || epoch.current === budget.epoch) return;
    if (epoch.current !== undefined) dispatch({ type: "local.reset" });
    epoch.current = budget.epoch;
  }, [budget]);

  useEffect(() => {
    if (!desktop) return;
    const off = desktop.onRuntimeEvent((raw) => { const e = parseRuntimeEvent(raw); if (e) dispatch(e); });
    return () => { off(); dispatch({ type: "local.reset" }); };
  }, []);

  const submit = (text: string) => {
    const t = text.trim().slice(0, 2000);
    if (!desktop || !t || (stateRef.current.ui === "asking" && stateRef.current.clarification?.contextRequestId) || !CAN_START_VOICE.has(stateRef.current.ui)) return false;
    const sid = `typed${++seq.current}`;
    dispatch({ type: "voice.started", sessionId: sid });
    dispatch({ type: "voice.stopped", sessionId: sid });
    dispatch({ type: "transcript.ready", sessionId: sid, text: t });
    setSubmitError("");
    void desktop.submitTranscript(sid, t).then((result) => {
      if (result.workflowIds?.length) { reviewWorkflows(result.workflowIds); return; }
      if (result.accepted) return;
      dispatch({ type: "local.reset" });
      setSubmitError(result.message || workLimitMessage(result.budget) || "Finish the current task and try again.");
      setDraft((previous) => previous || t);
    }).catch(() => {
      dispatch({ type: "local.reset" });
      setSubmitError("NewQ couldn't start that request.");
      setDraft((previous) => previous || t);
    });
    return true;
  };

  const canUseContext = Boolean(desktop) && CAN_START_VOICE.has(state.ui) && !workLimitMessage(budget);
  const canAsk = canUseContext && !(state.ui === "asking" && state.clarification?.contextRequestId);
  const hasTask = state.ui !== "idle" || Boolean(state.answer || state.result);

  return (
    <div className="ask-workspace">
      <header className="page-head">
        <h1>Ask NewQ</h1>
        <p className="lead">Ask about your PC or describe what you want to get done.</p>
      </header>
      <section className="panel ask-composer">
        {budget && <p className="hint">{workBudgetText(budget)}</p>}
        {submitError && <p className="hint" role="status">{submitError}</p>}
        <form className="ask" onSubmit={(e) => { e.preventDefault(); if (submit(draft)) setDraft(""); }}>
          <label htmlFor="ask-prompt">What can I help with?</label>
          <div className="ask-input">
            <input id="ask-prompt" ref={inputRef} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask a question or describe a task" maxLength={500} disabled={!desktop} />
            <button className="primary" type="submit" disabled={!canAsk || !draft.trim()}>Ask</button>
          </div>
        </form>
        {desktop ? (
          <div className="ask-examples" aria-label="Example requests">
            {["How much space is left?", "Take me to YouTube", "Find the file I just downloaded"].map(example => (
              <button key={example} type="button" onClick={() => { setDraft(example); inputRef.current?.focus(); }}>{example}</button>
            ))}
          </div>
        ) : <p className="hint">Open NewQ on Windows to use desktop actions.</p>}
      </section>
      <AskContext disabled={!canUseContext} />
      {hasTask && <div className="taskarea">
        <TaskPanel
          state={state}
          onConfirm={(ok) => { const id = state.confirmation?.taskId; if (id) desktop?.respondConfirmation(id, ok); else dispatch({ type: "local.dismiss" }); }}
          onAnswer={(t) => submit(t)}
          onDismiss={() => { desktop?.cancelTask(); dispatch({ type: "local.dismiss" }); }}
          onWake={() => dispatch({ type: "local.wake" })}
        />
      </div>}
    </div>
  );
}
