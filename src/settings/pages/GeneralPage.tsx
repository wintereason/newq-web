import { useEffect, useState } from "react";
import { ManagedAIControl } from "../../components/ManagedAIControl";
import { desktop } from "../../desktop";
import type { PageProps } from "../SettingsApp";

export function GeneralPage({ prefs, set }: PageProps) {
  const [auto, setAuto] = useState<boolean | null>(null);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => { void desktop?.getAutostart().then(setAuto).catch(() => setAuto(false)); }, []);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  return (
    <>
      <header className="page-head"><h1>General</h1><p className="lead">How NewQ lives on your PC.</p></header>

      <ManagedAIControl />

      <section className="panel">
        <label className="switch-row">
          <span><strong>Start NewQ when Windows starts</strong><small>It waits quietly in the tray, so dictation works as soon as you sign in. Closing this window does not stop it.</small></span>
          <span className="switch">
            <input type="checkbox" role="switch" checked={auto === true} disabled={auto === null || !desktop} onChange={(e) => { setAuto(e.target.checked); void desktop?.setAutostart(e.target.checked).then(setAuto); }} />
            <i aria-hidden="true" />
          </span>
        </label>
        {!desktop && <p className="hint">Only available in the installed NewQ app.</p>}
      </section>

      <section className="panel">
        <label className="switch-row">
          <span><strong>Real mouse and keyboard</strong><small>Let NewQ move the Windows cursor, click, scroll, drag and type during desktop tasks. Use the mouse or press Esc to take over.</small></span>
          <span className="switch">
            <input type="checkbox" role="switch" checked={prefs.humanInput} onChange={(e) => set({ humanInput: e.target.checked })} />
            <i aria-hidden="true" />
          </span>
        </label>
      </section>

      <section className="panel">
        <div className="switch-row static">
          <span><strong>Internet</strong><small>{online ? "Connected. Cloud speech and AI wording can work." : "Offline. Speech on this PC still works; cloud speech and AI wording wait for a connection."}</small></span>
          <span className={online ? "badge ok" : "badge warn"}>{online ? "Online" : "Offline"}</span>
        </div>
      </section>

      <section className="panel">
        <strong>To stop NewQ completely</strong>
        <p className="hint">Right-click the NewQ icon in the system tray (bottom right, maybe under the ^ arrow) and choose Quit. While it is quit, the shortcut does nothing.</p>
        {desktop && <div className="row"><button onClick={() => desktop!.quit()}>Quit NewQ now</button></div>}
      </section>
    </>
  );
}
