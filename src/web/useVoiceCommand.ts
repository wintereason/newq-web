import { useEffect, useRef, useState } from "react";
import { SegmentedListener, type Segment } from "../studio/segmentedListener";
import { mapMicError, MIC_MESSAGES } from "../voice/micSession";
import { cleanTranscript, whisper } from "../voice/whisperClient";

const CAPTURE_TIMEOUT = 15_000;
const PHRASE_PAUSE = 1_100;

interface CommandCapture {
  listener: SegmentedListener;
  timer?: ReturnType<typeof setTimeout>;
  hold: boolean;
  transcribing?: boolean;
}

export function useVoiceCommand(microphoneId: string | null, onCommand: (text: string) => void, meter = false) {
  const current = useRef<CommandCapture | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [level, setLevel] = useState(0);

  useEffect(() => () => {
    const capture = current.current;
    current.current = null;
    clearTimeout(capture?.timer);
    capture?.listener.cancel();
  }, []);

  function finish(capture: CommandCapture, feedback: string) {
    if (current.current !== capture) return;
    current.current = null;
    clearTimeout(capture.timer);
    capture.listener.cancel();
    setLevel(0);
    setBusy(false);
    setMessage(feedback);
  }

  async function start(hold = false) {
    if (current.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") {
      setMessage("Voice commands need microphone access in a supported browser.");
      return;
    }

    async function transcribe({ audio, durationMs }: Segment) {
      if (current.current !== capture) return;
      capture.transcribing = true;
      clearTimeout(capture.timer);
      capture.listener.cancel();
      setLevel(0);
      setMessage(whisper.state === "ready" ? "Recognizing your command…" : "Getting the speech model ready…");
      let command: string;
      try {
        command = cleanTranscript(await whisper.transcribe(audio, "en"), durationMs / 1000);
      } catch {
        finish(capture, "Could not recognize your command. Try again or type it in.");
        return;
      }
      if (current.current !== capture) return;
      finish(capture, command ? "" : "No command was recognized. Try speaking again.");
      if (command) onCommand(command);
    }

    const capture: CommandCapture = {
      hold,
      listener: new SegmentedListener({
        deviceId: microphoneId,
        phrasePauseMs: PHRASE_PAUSE,
        commitOnRelease: hold,
        onLevel: meter ? setLevel : undefined,
        onSegment: (segment) => void transcribe(segment),
        onIncomplete: () => setMessage("Listening… Say your full command."),
        onEnded: () => finish(capture, "The microphone disconnected. Try again or type your command."),
      }),
    };
    current.current = capture;
    setBusy(true);
    setMessage("Opening microphone…");
    try {
      await capture.listener.start();
      if (current.current !== capture) return;
      setMessage(hold ? "Listening… Release to run." : "Listening… Pause when you’re finished.");
      capture.timer = setTimeout(() => finish(capture, "No complete command was heard. Try again."), CAPTURE_TIMEOUT);
    } catch (error) {
      finish(capture, MIC_MESSAGES[mapMicError(error).code]);
    }
  }

  function cancel() {
    if (current.current) finish(current.current, "Voice command canceled.");
  }

  async function release() {
    const capture = current.current;
    if (!capture?.hold || capture.transcribing) return;
    await capture.listener.stop();
    if (!capture.transcribing) finish(capture, "No speech was heard. Hold the shortcut and try again.");
  }

  return { busy, message, level, start, cancel, release };
}
