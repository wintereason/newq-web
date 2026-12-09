import { useEffect, useState } from "react";
import { desktop, type ManagedAIStatus } from "../desktop";

export function ManagedAIControl() {
  const [status, setStatus] = useState<ManagedAIStatus>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    void desktop?.managedAIStatus?.().then(next => { if (current && next) setStatus(next); }).catch(() => {});
    const unsubscribe = desktop?.onManagedAIChanged?.(next => { if (current) setStatus(next); });
    return () => { current = false; unsubscribe?.(); };
  }, []);
  if (!desktop || !status?.available) return null;
  const bridge = desktop;

  async function toggle(enabled: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      const result = await bridge.setManagedAI?.(enabled);
      if (!result?.ok) { setFailed(true); return; }
      setStatus(result.status);
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return (
    <section className="panel managed-ai-control" aria-label="NewQ AI">
      <strong>{status.test ? "NewQ AI test service" : "NewQ AI"}</strong>
      {status.test && <p>This build connects to a sample service on this PC.</p>}
      {!status.enabled && (
        <p>Enable AI for Ask NewQ, Study Hub, Studio, and language conversations. The service processes the commands, study text, drafts, or conversation you submit. Dictation and Windows voices stay on this PC.</p>
      )}
      <button type="button" disabled={busy} onClick={() => void toggle(!status.enabled)}>
        {status.enabled ? "Turn off NewQ AI" : "Enable NewQ AI"}
      </button>
      {failed && <p role="status">Could not save your AI preference. Try again.</p>}
    </section>
  );
}
