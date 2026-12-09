import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { desktop } from "../desktop";
import type { Prefs } from "../state/settings";
import { cleanTranscript, whisper } from "../voice/whisperClient";
import { formatBrowserDraft } from "../web/draft";
import { LiveDraftQueue } from "./liveDraftQueue";
import { SegmentedListener } from "./segmentedListener";

type Phase = "idle" | "starting" | "listening" | "stopping" | "refining";
interface DraftOptions { contentType: string; targetLanguage: string; append?: boolean }
interface Recording {
  listener: SegmentedListener;
  transcription: Promise<void>;
}

const MAX_COMPOSE_TEXT = 12000; // per request, shared with the desktop boundary
const subscribeModel = (cb: () => void) => whisper.subscribe(cb);
const isModelLoading = () => !desktop && whisper.state === "loading";

export function useStudioRecording(prefs: Prefs, spokenLanguage: string, options: DraftOptions) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [transcript, setTranscript] = useState("");
  const [draft, setDraft] = useState("");
  const [draftLanguage, setDraftLanguage] = useState("");
  const [userEdited, setUserEdited] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [speechError, setSpeechError] = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [draftBusy, setDraftBusy] = useState(false);
  const modelLoading = useSyncExternalStore(subscribeModel, isModelLoading);

  const recording = useRef<Recording | null>(null);
  const phaseRef = useRef<Phase>("idle");
  const transcriptRef = useRef("");
  const draftRef = useRef("");
  const autoDraftRef = useRef({ text: "", covered: 0 });
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const edited = useRef(false);
  const generation = useRef(0);
  const isPhase = (value: Phase) => phaseRef.current === value;

  const transition = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  async function compose(mode: "update" | "refine") {
    const text = transcriptRef.current;
    if (!text || (mode === "update" && edited.current)) return;
    const { contentType, targetLanguage } = optionsRef.current;
    if (!desktop) {
      const value = formatBrowserDraft(mode === "refine" && edited.current ? draftRef.current : text, contentType);
      draftRef.current = value;
      setDraft(value);
      return;
    }
    const token = ++generation.current;
    const prior = autoDraftRef.current;
    const previous = mode === "refine" ? draftRef.current : prior.text;
    const continuation = text.length > MAX_COMPOSE_TEXT && !!previous;
    const start = continuation ? Math.min(prior.covered, text.length - MAX_COMPOSE_TEXT) : 0;
    const end = Math.min(start + MAX_COMPOSE_TEXT, text.length);
    setDraftBusy(true);
    setDraftMessage("");
    try {
      const response = await desktop.studioCompose({
        transcript: text.slice(start, end), contentType, mode, draft: previous || undefined,
        targetLanguage: targetLanguage || undefined, continuation,
      });
      if (generation.current !== token) return;
      if (!response.ok) {
        setDraftMessage(response.reason);
        return;
      }
      const value = !response.polished && mode === "update" ? text : response.text;
      draftRef.current = value;
      setDraft(value);
      if (response.polished) {
        setDraftLanguage(targetLanguage);
        autoDraftRef.current = { text: value, covered: end };
        if (mode === "update" && end < text.length) updates.markDirty();
      } else if (mode === "update" || value !== previous) {
        setDraftLanguage("");
      }
      edited.current = false;
      setUserEdited(false);
      setDraftMessage(response.note ?? "");
    } catch {
      if (generation.current === token) setDraftMessage("Could not update the draft. Your transcript is still available.");
    } finally {
      if (generation.current === token) setDraftBusy(false);
    }
  }

  const updatesRef = useRef<LiveDraftQueue | null>(null);
  const updates = updatesRef.current ?? (updatesRef.current = new LiveDraftQueue(() => compose("update")));

  async function stop() {
    const active = recording.current;
    if (!active || (phaseRef.current !== "listening" && phaseRef.current !== "starting")) return;
    transition("stopping");
    await active.listener.stop();
    await active.transcription;
    if (recording.current !== active) return;
    await updates.flush();
    if (recording.current !== active) return;
    recording.current = null;
    transition("idle");
  }

  async function start() {
    const bridge = desktop;
    if (!isPhase("idle")) return;
    updates.cancel();
    generation.current++;
    transcriptRef.current = optionsRef.current.append ? draftRef.current.trim() : "";
    draftRef.current = transcriptRef.current;
    autoDraftRef.current = { text: "", covered: 0 };
    edited.current = false;
    setTranscript(transcriptRef.current);
    setDraft(draftRef.current);
    setDraftLanguage("");
    setUserEdited(false);
    setHearing(false);
    setSpeechError("");
    setDraftMessage("");
    setDraftBusy(false);
    transition("starting");

    const active: Recording = {
      transcription: Promise.resolve(),
      listener: new SegmentedListener({
        deviceId: prefs.microphoneId || undefined,
        onSegment: ({ audio, durationMs }) => {
          // The local and cloud engines can finish at different speeds. Transcribe in capture order.
          active.transcription = active.transcription.then(async () => {
            if (recording.current !== active) return;
            try {
              const result = bridge
                ? await bridge.sttTranscribe(audio, spokenLanguage, prefs.speechEngine === "cloud" ? "cloud" : "local")
                : { ok: true, text: cleanTranscript(await whisper.transcribe(audio, spokenLanguage), durationMs / 1000), reason: "" };
              if (recording.current !== active) return;
              if (!result.ok) { setSpeechError(result.reason || "Could not transcribe that part."); return; }
              const words = result.text?.trim();
              if (!words) return;
              transcriptRef.current = [transcriptRef.current, words].filter(Boolean).join(" ");
              setTranscript(transcriptRef.current);
              setSpeechError("");
              if (!edited.current) updates.markDirty();
            } catch {
              if (recording.current === active) setSpeechError(bridge ? "Could not transcribe that part." : "Could not transcribe that part. If the speech model is still being set up, check your connection and try again.");
            }
          });
        },
        onHearing: setHearing,
        onEnded: () => {
          if (recording.current !== active) return;
          setSpeechError("Microphone stopped.");
          void stop();
        },
      }),
    };
    recording.current = active;
    try {
      await active.listener.start();
      if (recording.current === active && isPhase("starting")) transition("listening");
    } catch (error) {
      if (recording.current !== active) return;
      active.listener.cancel();
      recording.current = null;
      setSpeechError(error instanceof Error ? error.message : "Could not start the microphone.");
      transition("idle");
    }
  }

  async function refine() {
    if (!isPhase("idle") || !transcriptRef.current) return;
    updates.cancel();
    transition("refining");
    await updates.flush();
    if (!isPhase("refining")) return;
    if (edited.current) setDraftMessage("");
    await compose("refine");
    if (isPhase("refining")) transition("idle");
  }

  function editDraft(value: string) {
    updates.cancel();
    generation.current++;
    setDraftBusy(false);
    setDraftMessage("");
    draftRef.current = value;
    setDraft(value);
    edited.current = true;
    setUserEdited(true);
  }

  function resumeUpdates() {
    edited.current = false;
    setUserEdited(false);
    if (transcriptRef.current) updates.markDirty();
  }

  useEffect(() => () => {
    const active = recording.current;
    recording.current = null;
    phaseRef.current = "idle";
    active?.listener.cancel();
    generation.current++;
    updates.cancel();
  }, [updates]);

  return { phase, transcript, draft, draftLanguage, userEdited, hearing, speechError, draftMessage, draftBusy, modelLoading, start, stop, refine, editDraft, resumeUpdates };
}
