import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "./components/ErrorBoundary";
import SettingsApp from "./settings/SettingsApp";

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary><SettingsApp /></ErrorBoundary>,
);

if (typeof navigator.mediaDevices?.getUserMedia === "function" && typeof Worker !== "undefined") {
  const prepareSpeech = () => {
    if (navigator.onLine) void import("./voice/whisperClient").then(({ whisper }) => whisper.load()).catch(() => {});
  };
  if (document.readyState === "complete") prepareSpeech();
  else window.addEventListener("load", prepareSpeech, { once: true });
  window.addEventListener("online", prepareSpeech);
}
