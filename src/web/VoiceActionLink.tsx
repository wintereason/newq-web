import type { MouseEvent } from "react";

export const VOICE_ACTION_HASH = "#voice-to-action";

export function VoiceActionLink({ className }: { className?: string }) {
  function openWindow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const panel = window.open(event.currentTarget.href, "_blank", "popup,width=540,height=690");
    if (!panel) return;
    panel.opener = null;
    event.preventDefault();
  }

  return <a className={className} href={VOICE_ACTION_HASH} target="_blank" rel="noopener noreferrer" onClick={openWindow}>
    Open Voice to Action
  </a>;
}
