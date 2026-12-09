import type { PageProps } from "../SettingsApp";
import { DeleteData } from "../../components/DeleteData";
import { DiagnosticLog } from "../../components/DiagnosticLog";

export function PrivacyPage(_props: PageProps) {
  return (
    <>
      <header className="page-head">
        <h1>Privacy &amp; data</h1>
        <p className="lead">What NewQ keeps, what it sends, and when it asks for permission.</p>
      </header>

      <fieldset>
        <legend>What NewQ keeps</legend>
        <ul className="plain">
          <li>Your <strong>audio</strong> is never saved. By default it is turned into text on this PC and discarded. Only if you choose <em>Cloud speech</em> (Language &amp; voice) is each sentence's audio sent to Groq over HTTPS to be transcribed; NewQ still keeps nothing.</li>
          <li>What you dictated is <strong>not stored</strong>. There is no history.</li>
          <li>Study Hub keeps your resource excerpts, questions, notes and replies in memory until you end the session. Cloud AI receives the context listed in Study Hub if you allow it. Exported files stay where you save them.</li>
          <li>Only your settings are saved on this PC, plus a small counter of today's AI requests, and (only if you switch it on below) a small diagnostic log of event codes and numbers.</li>
          <li>NewQ does not type into password boxes it can recognise (ordinary Windows apps). A password box <strong>inside a web page</strong> is not always visible to Windows, so don't dictate passwords or other secrets.</li>
          <li>When the AI is on, the <strong>words you dictated</strong> (not audio) go to your chosen free AI service for correction. That service has its own retention policy. Ollama keeps it all on this PC.</li>
        </ul>
      </fieldset>

      <fieldset>
        <legend>When NewQ asks you first</legend>
        <p className="hint"><strong>Never for routine things:</strong> opening a file, folder, app or website, switching windows, or reading a window on this PC. If there is one clear match, NewQ does it, says what it opened, and checks that it really opened. If several things match, it shows you all of them (names and full paths) and you pick one by click or by voice.</p>
        <p className="hint"><strong>Always for decisions:</strong> closing a window, running a program, clicking buttons like Send, Delete, Save, Pay, OK or Submit, picking an account from a guess, and sending what is on your screen to an online AI. NewQ has no way to send, delete or buy anything. It never types into password boxes it can recognise and never reads them.</p>
      </fieldset>

      <fieldset>
        <legend>Diagnostic log (optional)</legend>
        <DiagnosticLog />
      </fieldset>

      <fieldset>
        <legend>Delete my data</legend>
        <DeleteData />
        <p className="hint">This does not control a third-party AI service's own retention policy.</p>
      </fieldset>
    </>
  );
}
