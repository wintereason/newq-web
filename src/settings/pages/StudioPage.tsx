import { lazy, Suspense } from "react";
import { desktop } from "../../desktop";

const StudioApp = lazy(() => import("../../studio/StudioApp"));

export function StudioPage({ pendingNote, clearNote }: { pendingNote?: string; clearNote?: () => void }) {
  if (!desktop) return <Suspense fallback={<p role="status">Opening Studio…</p>}><StudioApp embedded pendingNote={pendingNote} clearNote={clearNote} /></Suspense>;
  return (
    <>
      <header className="page-head">
        <h1>NewQ Studio</h1>
        <p className="lead">Watch your words and an editable draft appear as you speak.</p>
      </header>
      <section className="panel">
        <h2>Start a draft</h2>
        <ol>
          <li>Choose the language you’ll speak, an optional translation language, and a draft format.</li>
          <li>Start listening. Studio keeps the transcript in the original language and updates the draft as new speech arrives.</li>
          <li>Review, edit, copy, or save the draft. Stop finishes the recording.</li>
        </ol>
        <p className="hint">Studio keeps the transcript in memory. With cloud speech, audio goes to your speech provider. Draft formatting and translation use your configured AI provider.</p>
        <button className="primary" onClick={() => desktop?.openStudio()}>Open NewQ Studio</button>
      </section>
    </>
  );
}
