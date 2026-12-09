import { useEffect, useRef, useState } from "react";
import { desktop, type TaskContextReview, type TaskContextState, type TaskContextWindow } from "../../desktop";

export function AskContext({ disabled }: { disabled: boolean }) {
  const [text, setText] = useState("");
  const [question, setQuestion] = useState("");
  const [windows, setWindows] = useState<TaskContextWindow[]>([]);
  const [windowId, setWindowId] = useState("");
  const [fileName, setFileName] = useState("");
  const [pickingFile, setPickingFile] = useState(false);
  const [pickingRegion, setPickingRegion] = useState(false);
  const [regionId, setRegionId] = useState("");
  const [status, setStatus] = useState<TaskContextState>({ typed: false, voice: false });
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [message, setMessage] = useState("");
  const [review, setReview] = useState<TaskContextReview | null>(null);
  const [sharing, setSharing] = useState(false);
  const [attachment, setAttachment] = useState<{ requestId: string; ticket: number }>();
  const revision = useRef(0);
  const source = regionId ? { regionId } : windowId ? { windowId } : { text };
  const hasSource = Boolean(regionId || windowId || text.trim());
  const picking = pickingFile || pickingRegion;
  const pending = status.pending;
  const attached = pending && status.pendingArmed && attachment?.requestId === pending.requestId ? attachment : undefined;

  function reset(kind: "pause" | "clear") {
    revision.current++;
    setBusy(false);
    setPickingFile(false);
    setPickingRegion(false);
    setRegionId("");
    setAttachment(undefined);
    setReview(null);
    setSharing(false);
    setAnswer("");
    setText("");
    setQuestion("");
    setWindows([]);
    setWindowId("");
    setFileName("");
    setMessage(kind === "pause" ? "Context paused." : "Context cleared.");
  }

  useEffect(() => {
    const api = desktop;
    if (!api) return;
    let mounted = true;
    let updated = false;
    const off = api.onTaskContext((next) => {
      if (!mounted) return;
      updated = true;
      setStatus({ typed: next.typed, voice: next.voice, pending: next.pending, pendingArmed: next.pendingArmed });
      if (next.reset) reset(next.reset);
    });
    void api.taskContext({ kind: "status" }).then((result) => {
      if (mounted && !updated && result.ok) setStatus({ typed: result.typed === true, voice: result.voice === true, pending: result.pending, pendingArmed: result.pendingArmed });
    }).catch(() => {});
    return () => {
      mounted = false;
      revision.current++;
      off();
      void api.taskContext({ kind: "cancel-cloud-review" }).catch(() => {});
      void api.taskContext({ kind: "cancel-region" }).catch(() => {});
      void api.taskContext({ kind: "cancel-pending-attachment" }).catch(() => {});
    };
  }, []);

  async function ask(event: React.FormEvent) {
    event.preventDefault();
    if (!desktop || pending || disabled || busy || picking || review || !hasSource || !question.trim()) return;
    const id = ++revision.current;
    setBusy(true);
    setAnswer("");
    setMessage("");
    try {
      const selected = await desktop.taskContext({ kind: "arm", route: "typed", ...source });
      if (revision.current !== id) return;
      setWindows([]);
      setWindowId("");
      if (regionId) { setRegionId(""); setText(""); }
      const result = selected.ok ? await desktop.taskContext({ kind: "ask", question: question.trim() }) : selected;
      if (revision.current !== id) return;
      if (result.ok) {
        setAnswer(result.answer || "");
        setText("");
      } else setMessage(result.message);
    } catch {
      if (revision.current === id) setMessage("NewQ could not start the local context request.");
    } finally {
      if (revision.current === id) setBusy(false);
    }
  }

  async function attachToTask() {
    if (!desktop || !pending || busy || picking || !hasSource) return;
    const id = ++revision.current;
    setBusy(true);
    setAnswer("");
    setMessage("");
    try {
      const result = await desktop.taskContext({ kind: "attach-pending", ...pending, ...source });
      if (revision.current !== id) return;
      if (windowId || regionId) { setWindows([]); setWindowId(""); setRegionId(""); setText(""); }
      if (result.ok && result.ticket !== undefined) {
        setAttachment({ requestId: pending.requestId, ticket: result.ticket });
        setText("");
        setFileName("");
        setMessage("");
      } else setMessage(result.ok ? "The source could not be attached." : result.message);
    } catch {
      if (revision.current === id) setMessage("NewQ couldn't attach the source.");
    } finally {
      if (revision.current === id) setBusy(false);
    }
  }

  async function continueTask() {
    if (!desktop || !pending || !attached || busy || picking) return;
    const id = ++revision.current;
    setBusy(true);
    setMessage("");
    try {
      const result = await desktop.taskContext({ kind: "continue-pending", ...pending, ticket: attached.ticket });
      if (revision.current !== id) return;
      if (result.ok) { setAttachment(undefined); setAnswer(result.answer || ""); }
      else setMessage(result.message);
    } catch {
      if (revision.current === id) setMessage("NewQ couldn't continue the task.");
    } finally {
      if (revision.current === id) setBusy(false);
    }
  }

  async function discardTask() {
    if (!desktop || !pending) return;
    const id = ++revision.current;
    setBusy(false);
    setPickingFile(false);
    setPickingRegion(false);
    setAttachment(undefined);
    try {
      const result = await desktop.taskContext({ kind: "discard-pending", ...pending });
      if (revision.current === id) setMessage(result.ok ? "Task canceled." : result.message);
    } catch {
      if (revision.current === id) setMessage("NewQ couldn't cancel the task.");
    }
  }

  async function reviewCloud() {
    if (!desktop || disabled || busy || picking || review || !hasSource || !question.trim()) return;
    const id = ++revision.current;
    setBusy(true);
    setAnswer("");
    setMessage("");
    try {
      const result = await desktop.taskContext({ kind: "review-cloud", question: question.trim(), ...source });
      if (revision.current !== id) return;
      if (result.ok && result.review) {
        setReview(result.review);
        if (regionId) { setRegionId(""); setText(""); }
        if (windowId) {
          setWindows([]);
          setWindowId("");
        }
      } else setMessage(result.ok ? "The review is unavailable." : result.message);
    } catch {
      if (revision.current === id) setMessage("NewQ could not prepare the sharing review.");
    } finally {
      if (revision.current === id) setBusy(false);
    }
  }

  async function share() {
    if (!desktop || !review || disabled || busy) return;
    const id = ++revision.current;
    setBusy(true);
    setSharing(true);
    setAnswer("");
    setMessage("");
    try {
      const result = await desktop.taskContext({ kind: "approve-cloud", ticket: review.ticket });
      if (revision.current !== id) return;
      setReview(null);
      if (result.ok) {
        setAnswer(result.answer || "");
        setText("");
        setFileName("");
      } else setMessage(result.message);
    } catch {
      if (revision.current === id) { setReview(null); setMessage("The approved request could not finish."); }
    } finally {
      if (revision.current === id) { setBusy(false); setSharing(false); }
    }
  }

  function cancelReview() {
    revision.current++;
    setReview(null);
    setSharing(false);
    setBusy(false);
    void desktop?.taskContext({ kind: "cancel-cloud-review" }).catch(() => {});
  }

  async function armVoice() {
    if (!desktop || busy || picking || !hasSource) return;
    const id = revision.current;
    setBusy(true);
    try {
      const result = await desktop.taskContext({ kind: "arm", route: "voice", ...source });
      if (revision.current !== id) return;
      setWindows([]);
      setWindowId("");
      if (regionId) { setRegionId(""); setText(""); }
      if (result.ok) {
        setMessage("Selected context is ready for your next voice command.");
        setText("");
      } else setMessage(result.message);
    } catch { if (revision.current === id) setMessage("NewQ could not arm the voice command."); }
    finally { if (revision.current === id) setBusy(false); }
  }

  async function chooseWindow() {
    if (!desktop || busy || picking) return;
    const id = revision.current;
    setWindows([]);
    setWindowId("");
    try {
      const result = await desktop.taskContext({ kind: "windows" });
      if (revision.current !== id) return;
      if (result.ok && result.windows?.length) setWindows(result.windows);
      setMessage(result.ok ? (result.windows?.length ? "Choose a window below." : "No eligible windows could be verified.") : result.message);
    } catch { if (revision.current === id) setMessage("The window list is temporarily unavailable."); }
  }

  async function chooseFile() {
    if (!desktop || busy || picking) return;
    const id = revision.current;
    setPickingFile(true);
    try {
      const result = await desktop.taskContext({ kind: "file" });
      if (revision.current !== id) return;
      if (result.ok && result.excerpt) {
        if (regionId) void desktop.taskContext({ kind: "cancel-region" }).catch(() => {});
        setRegionId("");
        setFileName(result.excerpt.label);
        setText(result.excerpt.text);
        setWindows([]);
        setWindowId("");
        setMessage("Review the excerpt below before using it.");
      } else if (!result.ok) setMessage(result.message);
    } catch {
      if (revision.current === id) setMessage("The file picker is unavailable.");
    } finally {
      if (revision.current === id) setPickingFile(false);
    }
  }

  async function chooseRegion() {
    if (!desktop || busy || picking || !windowId) return;
    const id = ++revision.current;
    setPickingRegion(true);
    setWindows([]);
    setWindowId("");
    setRegionId("");
    setFileName("");
    setText("");
    setAnswer("");
    setMessage("");
    try {
      const result = await desktop.taskContext({ kind: "region", windowId });
      if (revision.current !== id) return;
      if (result.ok && result.regionId && result.excerpt) {
        setRegionId(result.regionId);
        setText(result.excerpt.text);
        setMessage("Review the extracted text before using it.");
      } else setMessage(result.ok ? "The region preview is unavailable." : result.message);
    } catch {
      if (revision.current === id) setMessage("The region picker is unavailable.");
    } finally {
      if (revision.current === id) setPickingRegion(false);
    }
  }

  function removeRegion() {
    setRegionId("");
    setText("");
    setMessage("");
    void desktop?.taskContext({ kind: "cancel-region" }).catch(() => {});
  }

  function clear(kind: "pause" | "clear") {
    reset(kind);
    void desktop?.taskContext({ kind }).catch(() => setMessage("Could not clear context. Try again."));
  }

  if (!desktop) return null;

  return (
    <section className="panel ask-composer" aria-label="Task context">
      <h2>Task context</h2>
      <p className="hint">Choose a window or region, preview a file excerpt, or paste up to 2,000 characters for one request. NewQ answers with your local Ollama model.</p>
      {review ? (
        <section aria-label="Review cloud sharing">
          <h3>Share this request with {review.recipient.label}?</h3>
          <p className="hint">Model: {review.recipient.model}. Only this provider will receive the question and excerpt below. Once sent, they cannot be recalled.</p>
          <h4>Question</h4>
          <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{review.question}</p>
          <h4>Excerpt</h4>
          <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{review.excerpt}</p>
          <div className="ask-examples">
            <button type="button" disabled={busy || disabled} onClick={() => void share()}>Share and ask</button>
            <button type="button" onClick={cancelReview}>{sharing ? "Cancel request" : "Cancel review"}</button>
          </div>
        </section>
      ) : <form className="ask" onSubmit={ask}>
        <button type="button" disabled={busy || picking} onClick={() => void chooseWindow()}>Choose a window</button>
        <button type="button" disabled={busy || picking} onClick={() => void chooseFile()}>Choose a file</button>
        {windows.length > 0 && <>
          <label htmlFor="ask-context-window">Open window</label>
          <select id="ask-context-window" value={windowId} onChange={(event) => {
            setWindowId(event.target.value);
            if (event.target.value) { if (regionId) removeRegion(); setText(""); setFileName(""); }
          }}>
            <option value="">Select a window</option>
            {windows.map(({ id, label, application }) => <option key={id} value={id}>{label} ({application})</option>)}
          </select>
          <button type="button" disabled={busy || picking || !windowId} onClick={() => void chooseRegion()}>Choose a region in this window</button>
        </>}
        <label htmlFor="ask-context-text">{regionId ? "Text from selected region" : fileName ? `Excerpt from ${fileName}` : "Selected text"}</label>
        <textarea id="ask-context-text" rows={4} maxLength={2000} value={text} readOnly={!!regionId} disabled={picking}
          onChange={(event) => { setText(event.target.value); setWindowId(""); }} placeholder="Paste text to use as context" />
        {regionId && <button type="button" disabled={busy} onClick={removeRegion}>Remove region</button>}
        {pending ? (
          <p className="hint">{attached ? "Source attached. Continue to answer the original question on this PC." :
            pending.route === "voice" ? "Your voice task is waiting for a source." : "Your task is waiting for a source."}</p>
        ) : <>
          <label htmlFor="ask-context-question">Question about the source</label>
          <input id="ask-context-question" maxLength={2000} value={question} onChange={(event) => setQuestion(event.target.value)}
            placeholder="What should NewQ explain?" />
        </>}
        <div className="ask-examples">
          {pending ? <>
            <button type="button" disabled={busy || picking || !hasSource} onClick={() => void attachToTask()}>Use for this task</button>
            <button type="button" disabled={busy || picking || !attached} onClick={() => void continueTask()}>Continue</button>
            <button type="button" onClick={() => void discardTask()}>Cancel task</button>
          </> : <>
            <button type="submit" disabled={disabled || busy || picking || !hasSource || !question.trim()}>Ask with context</button>
            <button type="button" disabled={disabled || busy || picking || !hasSource || !question.trim()} onClick={() => void reviewCloud()}>Review cloud sharing</button>
            <button type="button" disabled={busy || picking || !hasSource} onClick={() => void armVoice()}>Use for next voice command</button>
          </>}
          <button type="button" disabled={!busy && !picking && !attached && !regionId && !status.voice && !status.typed && !windows.length && !answer} onClick={() => clear("pause")}>Pause</button>
          <button type="button" onClick={() => clear("clear")}>Clear</button>
        </div>
      </form>}
      {status.voice && <p className="hint" role="status">Context armed for the next voice command.</p>}
      {busy && <p className="hint" role="status">{sharing ? "Waiting for the approved provider…" : "Reading your selected source locally…"}</p>}
      {pickingFile && <p className="hint" role="status">Waiting for the file picker…</p>}
      {pickingRegion && <p className="hint" role="status">Switch to the selected window, then drag over the text. Press Escape to cancel.</p>}
      {message && <p className="hint" role="status">{message}</p>}
      {answer && <div role="status"><h3>Answer</h3><p style={{ whiteSpace: "pre-wrap" }}>{answer}</p></div>}
    </section>
  );
}
