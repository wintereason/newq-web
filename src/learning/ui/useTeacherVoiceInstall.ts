import { useState } from "react";
import { desktop } from "../../desktop";
import type { LangId } from "../content";
import type { useTeacher } from "./teacher";

export function useTeacherVoiceInstall(lang: LangId, { refreshWindowsVoices, hasWindowsVoice }: ReturnType<typeof useTeacher>) {
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");

  async function install() {
    if (!desktop || pending) return;
    setPending(true);
    setNote("Approve the Windows prompt to download the voice.");
    try {
      const result = await desktop.installTeacherVoice(lang);
      refreshWindowsVoices();
      const messages = {
        installed: hasWindowsVoice(lang)
          ? "The voice is ready. You can continue the lesson."
          : "Windows finished the download. Quit NewQ from the tray and reopen it to load the new voice.",
        restart: "Restart Windows to finish installing the voice.",
        cancelled: "Voice download cancelled. You can try again.",
        failed: "Windows could not install the voice. Check Windows Update or add Text-to-speech in Windows Language & region.",
        busy: "Another voice is installing. Try again when it finishes.",
        unavailable: "Voice downloads require the Windows desktop app.",
      };
      setNote(messages[result]);
    } catch {
      setNote("Voice download failed. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return { pending, note, install, clearNote: () => setNote("") };
}
