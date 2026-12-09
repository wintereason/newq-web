import { useEffect, useState } from "react";
import { desktop } from "../desktop";

/**
 * The optional diagnostic log: OFF by default, local, small, and text-free. The switch is a plain setting (MOMO_LOG_ENABLED); the log itself is written by the
 * desktop shell (electron/logger.cjs), which has no field for text: only event codes and numbers.
 */
export function DiagnosticLog() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { void desktop?.envStatus().then((s) => setOn(!!s?.logging?.enabled)).catch(() => setOn(null)); }, []);

  if (!desktop) {
    return <p className="hint">The diagnostic log is part of the desktop app (it is off by default).</p>;
  }

  const shell = desktop; // (narrowed above: the closures below keep that)
  const toggle = async (next: boolean) => {
    setBusy(true); setMsg(null);
    try {
      const r = await shell.envSave({ MOMO_LOG_ENABLED: next ? "true" : "false" });
      if (r.ok) { setOn(!!r.status?.logging?.enabled); setMsg(next ? "The log is on." : "The log is off. Existing log files stay until you delete them."); }
      else setMsg(r.problems.join(" ") || "That couldn't be saved.");
    } catch { setMsg("That couldn't be saved."); }
    setBusy(false);
  };
  const clear = async () => {
    setBusy(true); setMsg(null);
    try { const r = await shell.logClear(); setMsg(r.ok ? "Log files deleted." : "Couldn't delete the log files. They are in the Momo folder under %APPDATA%, in logs."); } catch { setMsg("Couldn't delete the log files."); }
    setBusy(false);
  };

  return (
    <div>
      <label className="row">
        <input type="checkbox" checked={on === true} disabled={busy || on === null} onChange={(e) => void toggle(e.target.checked)} />
        <span><strong>Keep a small diagnostic log on this PC</strong> <small className="muted">(off by default)</small></span>
      </label>
      <p className="hint">
        It helps find out why something failed (for example that the speech model did not load, or how long a step took). It holds <strong>only event codes and numbers</strong>:
        never what you dictate, never anything on your screen, no window titles, file names or paths, and never your keys. It has no place to store text at all.
        It stays on this PC (in the Momo folder under %APPDATA%, in <code>logs</code>), is limited to about 750 KB (the oldest part is deleted), and is never sent anywhere.
      </p>
      <div className="row">
        <button onClick={() => void clear()} disabled={busy}>Delete log files</button>
      </div>
      {msg && <p className="hint" role="status">{msg}</p>}
    </div>
  );
}
