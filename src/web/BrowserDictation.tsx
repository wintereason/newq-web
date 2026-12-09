import { useState } from "react";
import { LANGUAGES, languageLabel } from "../state/languages";
import type { PageProps } from "../settings/SettingsApp";
import { useStudioRecording } from "../studio/useStudioRecording";

export function BrowserDictation({ prefs, set }: PageProps) {
  const speech = useStudioRecording(prefs, prefs.speechLanguage, { contentType: "transcript", targetLanguage: "", append: true });
  const [status, setStatus] = useState("");
  const idle = speech.phase === "idle";
  const recording = speech.phase === "starting" || speech.phase === "listening";

  async function copy() {
    try {
      await navigator.clipboard.writeText(speech.draft);
      setStatus("Copied to clipboard.");
    } catch {
      setStatus("Could not copy. You can select and copy the text manually.");
    }
  }

  return (
    <>
      <header className="page-head">
        <h1>Dictation</h1>
        <p className="lead">Speak into your microphone, then edit or copy the text.</p>
      </header>
      <section className="panel web-tool">
        <div className="web-tool-actions">
          <label htmlFor="dictation-language">Language</label>
          <select id="dictation-language" value={prefs.speechLanguage} disabled={!idle} onChange={(e) => set({ speechLanguage: e.target.value })}>
            <option value="auto">Detect automatically</option>
            {LANGUAGES.map((language) => <option key={language.code} value={language.code}>{languageLabel(language)}</option>)}
          </select>
          {recording
            ? <button className="primary" type="button" onClick={() => void speech.stop()}>Stop dictation</button>
            : <button className="primary" type="button" disabled={!idle} onClick={() => { setStatus(""); void speech.start(); }}>Start dictation</button>}
        </div>
        <p className="hint">Audio and text stay in this browser.</p>
        <p role="status">{speech.speechError || (speech.modelLoading ? "Getting the speech model ready…" : {
          idle: status || (speech.draft ? "Ready to copy or keep dictating." : ""),
          starting: "Waiting for the microphone…",
          listening: speech.hearing ? "Hearing you…" : "Listening…",
          stopping: "Finishing transcription…",
          refining: "",
        }[speech.phase])}</p>
        <label htmlFor="browser-dictation-text"><strong>Dictated text</strong></label>
        <textarea id="browser-dictation-text" dir="auto" rows={9} value={speech.draft} readOnly={!idle}
          onChange={(event) => { setStatus(""); speech.editDraft(event.target.value); }} />
        <button type="button" disabled={!idle || !speech.draft.trim()} onClick={() => void copy()}>Copy text</button>
      </section>
    </>
  );
}
