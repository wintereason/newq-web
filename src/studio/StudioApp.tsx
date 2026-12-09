import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { desktop } from "../desktop";
import { LANGUAGES, languageLabel, languageName, type Language } from "../state/languages";
import { loadPrefs, PREFS_KEY } from "../state/settings";
import { useStudioRecording } from "./useStudioRecording";
import { StudioImages } from "./StudioImages";
import { STUDIO_EXPORT_OPTIONS, type StudioExportFormat, type StudioExportImage } from "./export";
import "./studio.css";
import "../styles/site-glass.css";

const CONTENT_TYPES = [
  { id: "summary", label: "Summary" },
  { id: "notes", label: "Notes" },
  { id: "meeting_minutes", label: "Meeting minutes" },
  { id: "report", label: "Report" },
  { id: "email", label: "Email" },
  { id: "article", label: "Article" },
  { id: "paragraph", label: "Paragraph" },
  { id: "story", label: "Story" },
  { id: "project_documentation", label: "Project documentation" },
  { id: "custom", label: "Other (custom)" },
];

const languageOptions = (languages: Language[]) => languages.map((l) => (
  <option key={l.code} value={l.code}>{languageLabel(l)}</option>
));

const BROWSER_CONTENT_TYPES = [{ id: "transcript", label: "Transcript" }, ...CONTENT_TYPES.slice(0, 2)];

export default function StudioApp({ embedded = false, pendingNote, clearNote }: {
  embedded?: boolean; pendingNote?: string; clearNote?: () => void;
}) {
  const [prefs, setPrefs] = useState(() => loadPrefs(window.localStorage));
  const [contentType, setContentType] = useState(desktop ? "summary" : "transcript");
  const [spokenLanguage, setSpokenLanguage] = useState(() => LANGUAGES.some((l) => l.code === prefs.speechLanguage) ? prefs.speechLanguage : "auto");
  const [targetLanguage, setTargetLanguage] = useState("");
  const [exportStatus, setExportStatus] = useState("");
  const [format, setFormat] = useState<StudioExportFormat>(desktop ? "pdf" : "md");
  const [images, setImages] = useState<StudioExportImage[]>([]);
  const [includeImages, setIncludeImages] = useState(true);
  const [saving, setSaving] = useState(false);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const followTranscript = useRef(true);
  const studio = useStudioRecording(prefs, spokenLanguage, { contentType, targetLanguage });
  const { phase, transcript, draft, draftLanguage, userEdited, hearing, speechError, draftMessage, draftBusy } = studio;

  useEffect(() => {
    if (!pendingNote || phase !== "idle") return;
    studio.editDraft([draft, pendingNote].filter(Boolean).join("\n\n"));
    clearNote?.();
  }, [pendingNote, phase, draft, studio, clearNote]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREFS_KEY) setPrefs(loadPrefs(window.localStorage));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useLayoutEffect(() => {
    const el = transcriptRef.current;
    if (el && followTranscript.current) el.scrollTop = el.scrollHeight;
  }, [transcript]);

  async function copyDraft() {
    const text = draft.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setExportStatus("Copied to clipboard.");
    } catch { setExportStatus("Could not copy to clipboard."); }
  }

  async function saveDraft() {
    const text = draft.trim();
    const attachments = includeImages ? images : [];
    if ((!text && !attachments.length) || saving) return;
    if (desktop?.studioSave) {
      setSaving(true);
      setExportStatus("");
      try {
        const result = await desktop.studioSave({ text, format, images: attachments });
        setExportStatus(result.ok ? "Draft exported." : result.reason || "Export cancelled.");
      } catch { setExportStatus("Could not save the draft."); }
      finally { setSaving(false); }
      return;
    }
    const captions = attachments.map(({ caption }, index) => `Image ${index + 1}` + (caption ? `: ${caption}` : ""));
    const markdown = format === "md";
    const exported = captions.length ? [text, markdown ? "## Image captions" : "Image captions", ...captions].filter(Boolean).join("\n\n") : text;
    const blob = new Blob([exported], { type: markdown ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `newq-studio.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportStatus("Download started.");
  }

  const listening = phase === "listening";
  const listeningStatus = phase === "starting" ? "Starting microphone…"
    : phase === "stopping" ? "Finishing the last words…"
    : listening ? (hearing ? "Hearing you…" : "Listening…")
    : transcript ? "Recording ended" : "Ready";
  const currentDraftLanguage = draft ? draftLanguage : targetLanguage;
  const sourceLanguages = LANGUAGES.filter((l) => l.group === "India");
  const worldLanguages = LANGUAGES.filter((l) => l.group === "World");
  const contentTypes = desktop ? CONTENT_TYPES : BROWSER_CONTENT_TYPES;
  const Root = embedded ? "section" : "main";

  return (
    <Root className={embedded ? "studio studio-embedded" : "studio glass-shell"}>
      <header className="studio-head">
        <h1>NewQ Studio</h1>
        <span className="sub">Speak and watch your transcript and draft take shape.</span>
      </header>
      {!desktop && <div className="studio-notice">Your audio and draft stay in this browser.</div>}
      <div className="studio-controls">
        <label>Speak in
          <select value={spokenLanguage} onChange={(e) => setSpokenLanguage(e.target.value)} disabled={phase !== "idle"}>
            <option value="auto">Detect automatically</option>
            <optgroup label="Indian languages">{languageOptions(sourceLanguages)}</optgroup>
            <optgroup label="Other languages">{languageOptions(worldLanguages)}</optgroup>
          </select>
        </label>
        {desktop && <label>Translate draft to
          <select value={targetLanguage} onChange={(e) => setTargetLanguage(e.target.value)} disabled={phase !== "idle"}>
            <option value="">Keep spoken language</option>
            <optgroup label="Indian languages">{languageOptions(sourceLanguages)}</optgroup>
            <optgroup label="Other languages">{languageOptions(worldLanguages)}</optgroup>
          </select>
        </label>}
        <label>Content type
          <select value={contentType} onChange={(e) => setContentType(e.target.value)} disabled={phase !== "idle"}>
            {contentTypes.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        {listening || phase === "stopping" ? (
          <button className="primary" onClick={() => void studio.stop()} disabled={phase === "stopping"}>Stop</button>
        ) : (
          <button className="primary" onClick={() => {
            followTranscript.current = true;
            setExportStatus("");
            void studio.start();
          }} disabled={phase !== "idle" || draftBusy}>Start listening</button>
        )}
        <button onClick={() => void studio.refine()} disabled={phase !== "idle" || !transcript || draftBusy}>Refine draft</button>
        <span className={"studio-status" + (listening ? " is-listening" : "")} role="status">{studio.modelLoading ? "Getting the speech model ready…" : listeningStatus}</span>
      </div>
      <div className="studio-body">
        <section className="studio-pane" aria-labelledby="studio-transcript-title">
          <header className="studio-pane-head">
            <span id="studio-transcript-title">Live transcript <small>Original words</small></span>
          </header>
          {speechError && <div className="studio-pane-message err" role="status">{speechError}</div>}
          <div className="studio-transcript" dir="auto" ref={transcriptRef} onScroll={(e) => {
            const el = e.currentTarget;
            followTranscript.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
          }}>
            {transcript || <span className="studio-empty">{listening ? "Waiting for the first words…" : "Start listening to see your words here."}</span>}
            {transcript && listening && hearing && <span className="live" aria-hidden="true"> …</span>}
          </div>
        </section>
        <section className="studio-pane" aria-labelledby="studio-draft-title">
          <header className="studio-pane-head">
            <span id="studio-draft-title">Draft <small>{contentTypes.find((t) => t.id === contentType)?.label}{currentDraftLanguage && ` · ${languageName(currentDraftLanguage)}`}</small></span>
            <span className="studio-pane-actions">
              {userEdited && <button onClick={studio.resumeUpdates} disabled={phase === "refining"}>Resume automatic draft</button>}
              <button onClick={() => void copyDraft()} disabled={!draft.trim()}>Copy</button>
              <label className="studio-export-format"><span>Format</span><select value={format} onChange={(event) => setFormat(event.target.value as StudioExportFormat)}>
                {STUDIO_EXPORT_OPTIONS.filter(({ id }) => desktop || id === "md" || id === "txt").map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select></label>
              <button type="button" onClick={() => void saveDraft()} disabled={saving || (!draft.trim() && (!images.length || !includeImages))}>{saving ? "Exporting…" : "Export draft"}</button>
            </span>
          </header>
          {(userEdited || draftBusy || draftMessage) && <div className="studio-pane-message" role="status">
            {draftBusy ? (phase === "refining" ? "Refining draft…" : "Updating draft…")
              : draftMessage || "Automatic updates are paused while you edit."}
          </div>}
          <textarea
            className="studio-editor"
            aria-label="Document draft"
            dir="auto"
            value={draft}
            onChange={(e) => studio.editDraft(e.target.value)}
            placeholder="Your draft appears as you speak. You can edit it here."
          />
          <StudioImages images={images} setImages={setImages} />
          {!!images.length && <label className="studio-include-images">
            <input type="checkbox" checked={includeImages} onChange={(event) => setIncludeImages(event.target.checked)} />
            Include {format === "md" || format === "txt" ? "image captions" : "images"} in export
          </label>}
        </section>
      </div>
      <footer className="studio-footer">
        {exportStatus && <div role="status">{exportStatus}</div>}
        {desktop && "This session stays in memory. Cloud speech sends audio for transcription. Drafting and translation use your configured AI provider as you speak."}
      </footer>
    </Root>
  );
}
