import { useEffect, useState } from "react";
import { desktop } from "../../desktop";
import type { WorkflowControl, WorkflowDraft, WorkflowInput, WorkflowRequest, WorkflowReview, WorkflowRun, WorkflowStep, WorkflowSummary, WorkflowWindow } from "../../workflows/contracts";

function Steps({ steps, order, change }: { steps: WorkflowStep[]; order: number[]; change?: (order: number[]) => void }) {
  function move(position: number, offset: number) {
    const next = [...order];
    [next[position], next[position + offset]] = [next[position + offset], next[position]];
    change?.(next);
  }
  return (
    <ol>
      {order.map((index, position) => {
        const step = steps[index];
        return <li key={index}>
          <span>{step.kind === "text" ? `Fill ${step.label} with ${step.inputLabel}` : `Switch ${step.label} from ${step.before} to ${step.after}`}</span>
          {change && <div className="ask-examples">
            <button type="button" disabled={position === 0} onClick={() => move(position, -1)} aria-label={`Move ${step.label} up`}>Up</button>
            <button type="button" disabled={position === order.length - 1} onClick={() => move(position, 1)} aria-label={`Move ${step.label} down`}>Down</button>
            <button type="button" onClick={() => change(order.filter((item) => item !== index))} aria-label={`Remove ${step.label}`}>Remove</button>
          </div>}
        </li>;
      })}
    </ol>
  );
}

type Editor = { record?: WorkflowSummary; steps: WorkflowStep[]; order: number[]; name: string; description: string };

export function WorkflowsPage({ openAsk, requestedIds, clearRequested }: { openAsk: () => void; requestedIds?: string[]; clearRequested: () => void }) {
  const [items, setItems] = useState<WorkflowSummary[]>([]);
  const [draft, setDraft] = useState<WorkflowDraft>();
  const [chooser, setChooser] = useState<{ windows: WorkflowWindow[]; workflow?: WorkflowSummary }>();
  const [windowId, setWindowId] = useState("");
  const [editor, setEditor] = useState<Editor>();
  const [review, setReview] = useState<WorkflowReview>();
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState<WorkflowRun>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState<WorkflowSummary>();
  const [controls, setControls] = useState<WorkflowControl[]>();
  const [inputFields, setInputFields] = useState<WorkflowControl[]>();
  const [controlId, setControlId] = useState("");
  const [inputLabel, setInputLabel] = useState("");
  const [runInputs, setRunInputs] = useState<Record<number, WorkflowInput>>({});
  const [capturing, setCapturing] = useState(false);
  const requiredInputs = review?.workflow.steps.flatMap((step, index) => step.kind === "text" ? [{ step, index }] : []) ?? [];

  async function request(input: WorkflowRequest) {
    try {
      const result = await desktop?.workflows(input);
      if (!result?.ok) { setMessage(result?.message || "Open the desktop app to manage workflows."); return; }
      if (result.message) setMessage(result.message);
      return result;
    } catch { setMessage("NewQ couldn't finish that workflow request."); }
  }

  async function load() {
    if (!desktop) return;
    const result = await request({ kind: "list" });
    if (result) { setItems(result.workflows ?? []); setDraft(result.draft); }
  }

  useEffect(() => { void load(); }, []);

  async function choose(workflow?: WorkflowSummary) {
    setBusy(true);
    setMessage("");
    setReview(undefined);
    setRunInputs({});
    setRun(undefined);
    try {
      const result = await request({ kind: "windows" });
      if (result?.windows?.length) { setChooser({ windows: result.windows, workflow }); setWindowId(""); }
      else if (result) setMessage("Open the target app, then choose its window.");
    } finally { setBusy(false); }
  }

  async function selectWindow() {
    if (!chooser || !windowId) return;
    setBusy(true);
    setMessage("");
    try {
      const workflow = chooser.workflow;
      const result = await request(workflow ? { kind: "prepare", id: workflow.id, revision: workflow.revision, windowId }
        : { kind: "teach", windowId });
      if (result) {
        setChooser(undefined);
        setReview(result.review);
        await load();
      }
    } finally { setBusy(false); }
  }

  function edit(steps: WorkflowStep[], record?: WorkflowSummary) {
    setEditor({ record, steps, order: steps.map((_, index) => index), name: record?.name ?? "", description: record?.description ?? "" });
    setMessage("");
  }

  async function save() {
    if (!editor || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { record, name, description, order, steps } = editor;
      const inputLabels = order.flatMap((index) => {
        const step = steps[index];
        return step.kind === "text" ? [{ index, label: step.inputLabel }] : [];
      });
      const result = await request({ kind: "save", draft: { id: record?.id, revision: record?.revision, name, description, stepIndices: order, inputLabels } });
      if (result) { setEditor(undefined); await load(); }
    } finally { setBusy(false); }
  }

  async function changeDefinition(action: WorkflowRequest) {
    setBusy(true);
    setMessage("");
    try { if (await request(action)) { setDeleting(undefined); await load(); } }
    finally { setBusy(false); }
  }

  async function startRun() {
    if (!review || running || requiredInputs.some(({ index }) => !runInputs[index]?.value)) return;
    const ticket = review.ticket;
    const inputs = requiredInputs.map(({ index }) => runInputs[index]);
    setRunning(true);
    setRun(undefined);
    setMessage("Bring the reviewed window to the foreground within 20 seconds. Once the run starts, mouse or keyboard input stops it.");
    try {
      setRunInputs({});
      const result = await request({ kind: "run", ticket, inputs });
      if (result?.run) { setRun(result.run); setMessage(result.message || ""); }
      setReview(undefined);
      await load();
    } finally { setRunning(false); }
  }

  async function chooseControl() {
    setBusy(true);
    setMessage("");
    setControlId("");
    setInputFields(undefined);
    try {
      const result = await request({ kind: "controls" });
      if (result?.controls?.length) setControls(result.controls);
      else if (result) setMessage("The selected window has no eligible checkbox or toggle to capture.");
    } finally { setBusy(false); }
  }

  async function chooseInputField() {
    setBusy(true);
    setMessage("");
    setControls(undefined);
    setControlId("");
    setInputLabel("");
    try {
      const result = await request({ kind: "input-fields" });
      if (result?.controls?.length) setInputFields(result.controls);
      else if (result) { setInputFields(undefined); setMessage("No eligible text fields were found in the selected window."); }
    } finally { setBusy(false); }
  }

  async function addInput() {
    if (!controlId || !inputLabel.trim()) return;
    setBusy(true);
    setMessage("");
    try {
      if (await request({ kind: "add-input", controlId, inputLabel })) {
        setInputFields(undefined);
        await load();
      }
    } finally { setBusy(false); }
  }

  async function captureClick() {
    if (!controlId || capturing) return;
    setCapturing(true);
    setMessage("Switch to the teaching window, wait a moment, then click the selected toggle once. Press Escape to cancel.");
    try {
      await request({ kind: "capture", controlId });
      setControls(undefined);
      await load();
    } finally { setCapturing(false); }
  }

  const locked = busy || running || capturing;
  const shown = requestedIds ? items.filter(({ id }) => requestedIds.includes(id)) : items;
  return (
    <div className="ask-workspace">
      <header className="page-head"><h1>Workflows</h1></header>
      {!desktop && <p className="hint">Open NewQ on Windows to use workflows.</p>}
      <section className="panel ask-composer" aria-label="Workflow teaching">
        <button type="button" disabled={!desktop || locked || !!draft} onClick={() => void choose()}>Teach a workflow</button>
        {draft && <>
          <h2>{draft.teaching ? `Teaching in ${draft.app}` : `Review steps from ${draft.app}`}</h2>
          {draft.teaching && <p className="hint">Use Ask NewQ or capture one physical click to teach a checkbox or toggle in the selected window. NewQ records the step after it verifies the state changed.</p>}
          {!!draft.gaps && <p className="hint">Unverified or unsupported actions omitted from this draft: {draft.gaps}.</p>}
          <Steps steps={draft.steps} order={draft.steps.map((_, index) => index)} />
          <div className="ask-examples">
            {draft.teaching ? <>
              <button type="button" onClick={openAsk}>Open Ask NewQ</button>
              <button type="button" disabled={locked} onClick={() => void chooseControl()}>Choose a toggle to capture</button>
              <button type="button" disabled={locked} onClick={() => void chooseInputField()}>Add text input</button>
              <button type="button" disabled={locked} onClick={() => void changeDefinition({ kind: "stop-teaching" })}>Stop teaching</button>
            </> : <button type="button" disabled={locked || !draft.steps.length} onClick={() => edit(draft.steps)}>Review and save</button>}
            <button type="button" disabled={locked} onClick={() => { setEditor(undefined); void changeDefinition({ kind: "discard-draft" }); }}>Discard draft</button>
          </div>
        </>}
      </section>
      {controls && draft?.teaching && <section className="panel ask-composer" aria-label="Capture a physical workflow step">
        <label htmlFor="workflow-control">Control to capture</label>
        <select id="workflow-control" value={controlId} disabled={capturing} onChange={(event) => setControlId(event.target.value)}>
          <option value="">Select a toggle</option>
          {controls.map((control) => <option key={control.id} value={control.id}>{control.label}</option>)}
        </select>
        <div className="ask-examples">
          <button type="button" disabled={locked || !controlId} onClick={() => void captureClick()}>Capture one click</button>
          <button type="button" onClick={() => capturing ? void request({ kind: "cancel-capture" }) : setControls(undefined)}>Cancel</button>
        </div>
      </section>}
      {inputFields && draft?.teaching && <form className="panel ask-composer ask" aria-label="Declare workflow input"
        onSubmit={(event) => { event.preventDefault(); void addInput(); }}>
        <label htmlFor="workflow-input-field">Target text field</label>
        <select id="workflow-input-field" value={controlId} onChange={(event) => setControlId(event.target.value)}>
          <option value="">Select a field</option>
          {inputFields.map((field) => <option key={field.id} value={field.id}>{field.label}</option>)}
        </select>
        <label htmlFor="workflow-input-label">Name to show at run time</label>
        <input id="workflow-input-label" value={inputLabel} maxLength={120} onChange={(event) => setInputLabel(event.target.value)} />
        <div className="ask-examples">
          <button type="submit" disabled={locked || !controlId || !inputLabel.trim()}>Add input step</button>
          <button type="button" disabled={locked} onClick={() => setInputFields(undefined)}>Cancel</button>
        </div>
      </form>}
      {chooser && <section className="panel ask-composer" aria-label="Choose workflow window">
        <label htmlFor="workflow-window">Choose the app window</label>
        <select id="workflow-window" value={windowId} onChange={(event) => setWindowId(event.target.value)}>
          <option value="">Select a window</option>
          {chooser.windows.map((window) => <option key={window.id} value={window.id}>{window.label} ({window.application})</option>)}
        </select>
        <div className="ask-examples">
          <button type="button" disabled={locked || !windowId} onClick={() => void selectWindow()}>{chooser.workflow ? "Review run" : "Start teaching"}</button>
          <button type="button" disabled={locked} onClick={() => setChooser(undefined)}>Cancel</button>
        </div>
      </section>}
      {editor && <form className="panel ask-composer ask" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <label htmlFor="workflow-name">Name</label>
        <input id="workflow-name" value={editor.name} maxLength={120} onChange={(event) => setEditor({ ...editor, name: event.target.value })} />
        <label htmlFor="workflow-description">Description</label>
        <textarea id="workflow-description" value={editor.description} maxLength={400} onChange={(event) => setEditor({ ...editor, description: event.target.value })} />
        <Steps steps={editor.steps} order={editor.order} change={(order) => setEditor({ ...editor, order })} />
        {editor.order.map((index, position) => {
          const step = editor.steps[index];
          return step.kind === "text" && <div className="ask" key={index}>
            <label htmlFor={`workflow-edit-input-${index}`}>Input name for step {position + 1} · {step.label}</label>
            <input id={`workflow-edit-input-${index}`} required maxLength={120} value={step.inputLabel}
              onChange={(event) => {
                const steps = [...editor.steps];
                steps[index] = { ...step, inputLabel: event.target.value };
                setEditor({ ...editor, steps });
              }} />
          </div>;
        })}
        <div className="ask-examples">
          <button type="submit" disabled={locked || !editor.name.trim() || !editor.order.length}>Save workflow</button>
          <button type="button" disabled={locked} onClick={() => setEditor(undefined)}>Cancel edit</button>
        </div>
      </form>}
      {review && <section className="panel ask-composer">
        <h2>Run {review.workflow.name}</h2>
        <p>Window: {review.windowLabel}</p>
        <Steps steps={review.workflow.steps} order={review.workflow.steps.map((_, index) => index)} />
        {!running && requiredInputs.map(({ step, index }) => {
          const input = runInputs[index] ?? { index, value: "", replace: false };
          return <fieldset key={index} className="ask">
            <legend>Step {index + 1} · {step.label}</legend>
            <label htmlFor={`workflow-value-${index}`}>{step.inputLabel}</label>
            <input id={`workflow-value-${index}`} autoComplete="off" spellCheck={false} maxLength={500} value={input.value}
              onChange={(event) => setRunInputs({ ...runInputs, [index]: { ...input, value: event.target.value } })} />
            <label className="check-row"><input type="checkbox" checked={input.replace}
              onChange={(event) => setRunInputs({ ...runInputs, [index]: { ...input, replace: event.target.checked } })} /> Allow replacing existing text in this field</label>
          </fieldset>;
        })}
        <div className="ask-examples">
          <button type="button" disabled={locked || requiredInputs.some(({ index }) => !runInputs[index]?.value)} onClick={() => void startRun()}>Run reviewed steps</button>
          <button type="button" onClick={() => {
            if (running) void request({ kind: "cancel-run" });
            else { setReview(undefined); setRunInputs({}); }
          }}>Cancel</button>
        </div>
      </section>}
      {message && <p className="hint" role="status">{message}</p>}
      {run && <p role="status">{run.status === "verified" ? "Run verified" : run.status === "uncertain" ? "Stopped after an uncertain action" : "Run stopped"}. Verified steps: {run.verified}.</p>}
      {requestedIds && <div className="ask-examples">
        <p>{requestedIds.length > 1 ? "Choose which matching workflow to review." : "Review the saved workflow before running it."}</p>
        <button type="button" onClick={clearRequested}>Show all workflows</button>
      </div>}
      {shown.map((workflow) => <section key={workflow.id} className="panel ask-composer">
        <h2>{workflow.name}</h2>
        {workflow.description && <p>{workflow.description}</p>}
        <p className="hint">{workflow.application.label} · {workflow.steps.length} {workflow.steps.length === 1 ? "step" : "steps"}
          {workflow.lastRun && ` · Last run ${workflow.lastRun.status}`}</p>
        <div className="ask-examples">
          <button type="button" disabled={locked} onClick={() => void choose(workflow)}>Review run</button>
          <button type="button" disabled={locked} onClick={() => edit(workflow.steps, workflow)}>Edit</button>
          {deleting?.id === workflow.id ? <>
            <button type="button" disabled={locked} onClick={() => void changeDefinition({ kind: "remove", id: workflow.id, revision: workflow.revision })}>Confirm deletion</button>
            <button type="button" onClick={() => setDeleting(undefined)}>Keep workflow</button>
          </> : <button type="button" disabled={locked} onClick={() => setDeleting(workflow)}>Delete</button>}
        </div>
      </section>)}
      {!shown.length && desktop && <p className="hint">{requestedIds ? "The requested workflow is unavailable." : "No saved workflows yet."}</p>}
    </div>
  );
}
