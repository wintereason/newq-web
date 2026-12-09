import { useEffect, useRef, useState, type ReactNode } from "react";
import { desktop } from "../desktop";
import { cleanHeard } from "../learning/text";
import type { Prefs } from "../state/settings";
import { SegmentedListener } from "../studio/segmentedListener";
import type { TutorBoard, VoiceTarget } from "./contracts";
import { VoiceConversation, type ConversationPhase } from "./voiceConversation";

export type Reply = { text: string; resourceText?: string; background?: string; language: string; target?: VoiceTarget; sources?: string[]; board?: TutorBoard };
type Turn = { question: string; reply: Reply };

const DEFAULT_SUGGESTIONS = [
  { id: "explain", label: "Explain the key concepts in simple terms", icon: "spark" },
  { id: "quiz", label: "Create a quick quiz on this material", icon: "quiz" },
  { id: "examples", label: "Give me 3 real-life examples from this", icon: "bulb" },
  { id: "diagram", label: "Break this down into a step-by-step diagram", icon: "flow" },
] as const;

function SuggestionIcon({ icon }: { icon: string }) {
  switch (icon) {
    case "quiz":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="13" height="13" rx="3" /><path d="M7 8.5h6M7 12h4" /></svg>;
    case "bulb":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7.5 14h5M8 16.5h4M10 3.5a4.5 4.5 0 0 1 2.8 8c-.6.5-.8 1.2-.8 2H8c0-.8-.2-1.5-.8-2a4.5 4.5 0 0 1 2.8-8z" /></svg>;
    case "flow":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="5" height="4" rx="1" /><rect x="12" y="12" width="5" height="4" rx="1" /><path d="M8 6h2.5a1.5 1.5 0 0 1 1.5 1.5V14" /></svg>;
    default:
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6.5h12M4 10h9M4 13.5h6" /></svg>;
  }
}

export function NoteChat({
  prefs,
  enabled,
  voiceAllowed,
  autoRead,
  stopPlayback,
  play,
  submit,
  cancelQuestion,
  resource,
  panelOpen = true,
  onClosePanel,
  renderSources,
  renderActions,
  renderBoard,
}: {
  prefs: Prefs;
  enabled: boolean;
  voiceAllowed: boolean;
  autoRead: boolean;
  stopPlayback(): void;
  play(reply: Reply): Promise<void>;
  submit(question: string): Promise<Reply | undefined>;
  cancelQuestion(): void;
  resource: string;
  panelOpen?: boolean;
  onClosePanel?(): void;
  renderSources?(ids: string[]): ReactNode;
  renderActions?(transcript: string): ReactNode;
  renderBoard(reply: Reply | undefined, phase: "off" | "starting" | ConversationPhase): ReactNode;
}) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState("");
  const [phase, setPhase] = useState<"off" | "starting" | ConversationPhase>("off");
  const [heard, setHeard] = useState("");
  const [pendingText, setPendingText] = useState("");
  const sending = useRef(false);
  const live = useRef<{ listener: SegmentedListener; conversation: VoiceConversation<Reply> }>();
  const controls = useRef({ prefs, stopPlayback, play, submit, cancelQuestion, autoRead });
  controls.current = { prefs, stopPlayback, play, submit, cancelQuestion, autoRead };
  const liveOn = phase !== "off";
  const chatLog = useRef<HTMLDivElement>(null);
  const followsLatest = useRef(true);
  const latest = turns.at(-1);
  const transcript = turns.map(({ question: q, reply }) => {
    const fromResource = reply.resourceText ?? reply.text;
    return [
      "You: " + q,
      fromResource && "From the resource: " + fromResource,
      reply.background && "Broader knowledge: " + reply.background,
    ].filter(Boolean).join("\n\n");
  }).join("\n\n");

  useEffect(() => {
    if (followsLatest.current && chatLog.current) chatLog.current.scrollTop = chatLog.current.scrollHeight;
  }, [turns, heard, pendingText]);

  function stop() {
    const active = live.current;
    if (!active) return;
    live.current = undefined;
    active.conversation.stop();
    active.listener.cancel();
    controls.current.stopPlayback();
  }

  useEffect(() => () => { stop(); }, []);
  useEffect(() => {
    if (!voiceAllowed && live.current) {
      stop();
      setPhase("off");
      setHeard("");
    }
  }, [voiceAllowed]);

  function addTurn(text: string, reply: Reply) {
    setTurns((previous) => [...previous, { question: text, reply }].slice(-40));
  }

  async function submitText(rawText: string) {
    const text = rawText.trim();
    if (!enabled || !text || live.current || sending.current) return;
    sending.current = true;
    followsLatest.current = true;
    setPendingText(text);
    stopPlayback();
    setMessage("");
    try {
      const reply = await controls.current.submit(text);
      if (reply) {
        addTurn(text, reply);
        setQuestion((draft) => draft.trim() === text ? "" : draft);
        if (controls.current.autoRead) void controls.current.play(reply);
      }
    } finally {
      sending.current = false;
      setPendingText("");
    }
  }

  async function start() {
    if (!desktop || live.current || sending.current || !enabled) return;
    const bridge = desktop;
    controls.current.stopPlayback();
    setMessage("");
    setHeard("");
    setPhase("starting");
    const listener = new SegmentedListener({
      deviceId: prefs.microphoneId,
      echoCancellation: true,
      phrasePauseMs: 850,
      onIncomplete: () => setMessage("Try a shorter question, then pause so NewQ knows you are finished."),
      onSegment: ({ audio }) => { void conversation.receive(audio); },
      onEnded: () => {
        stop();
        setPhase("off");
        setHeard("");
        setMessage("The microphone disconnected.");
      },
    });
    const conversation = new VoiceConversation<Reply>({
      blockCapture: (blocked) => listener.setCaptureBlocked(blocked),
      transcribe: async (audio) => {
        const settings = controls.current.prefs;
        const result = await bridge.sttTranscribe(audio, settings.speechLanguage, settings.speechEngine);
        if (!result.ok) throw new Error(result.reason || "NewQ could not transcribe that question.");
        return cleanHeard(result.text ?? "", 500);
      },
      ask: async (text) => {
        setMessage("");
        setHeard(text);
        const reply = await controls.current.submit(text);
        if (live.current?.conversation !== conversation) return;
        if (reply) {
          addTurn(text, reply);
          setHeard("");
        }
        return reply;
      },
      speak: (reply) => controls.current.play(reply),
      cancelQuestion: () => controls.current.cancelQuestion(),
      onPhase: (next) => {
        setPhase(next);
        if (next === "listening") setHeard("");
      },
      onError: (error) => {
        stop();
        setPhase("off");
        setHeard("");
        setMessage(error instanceof Error ? error.message : "Voice chat could not complete that turn.");
      },
      afterPlayback: () => new Promise((resolve) => setTimeout(resolve, 250)),
    });
    live.current = { listener, conversation };
    try {
      if (prefs.speechEngine === "local") {
        const status = await bridge.sttStatus();
        if (live.current?.conversation !== conversation) return;
        if (!status?.cached && !prefs.localModelConsent) throw new Error("Set up speech recognition in Language & voice to use voice chat.");
        if (status?.state !== "ready") {
          const result = await bridge.sttLoad();
          if (!result.ok) throw new Error("NewQ could not load the local speech model.");
        }
      }
      if (live.current?.conversation !== conversation) return;
      await listener.start();
      if (live.current?.conversation === conversation) setPhase("listening");
    } catch (error) {
      if (live.current?.conversation !== conversation) return;
      stop();
      setPhase("off");
      setMessage(error instanceof Error ? error.message : "Could not start voice chat. Check the microphone and speech engine under Language & voice.");
    }
  }

  return (
    <div className={`study-tutor-layout ${panelOpen ? "" : "panel-collapsed"}`}>
      {renderBoard(latest?.reply, phase)}
      {panelOpen && (
        <aside className="study-answer tutor-conversation dark-tutor-panel" aria-label="Tutor conversation">
          <div className="dark-tutor-head">
            <div className="dark-tutor-title">
              <span className="dark-tutor-spark" aria-hidden="true">✦</span>
              <h3>NewQ Tutor</h3>
            </div>
            {onClosePanel && (
              <button type="button" className="dark-tutor-close" aria-label="Hide tutor panel" onClick={onClosePanel}>
                ×
              </button>
            )}
          </div>

          <div
            ref={chatLog}
            className="study-chat-log dark-tutor-log"
            role="log"
            aria-label="Questions and answers"
            onScroll={(event) => {
              const panel = event.currentTarget;
              followsLatest.current = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 32;
            }}
          >
            {!turns.length && !heard && !pendingText ? (
              <div className="dark-tutor-welcome">
                <p className="dark-tutor-hello">Studying {resource}</p>
                <p className="dark-tutor-sub">How can I help you today?</p>
                <div className="dark-tutor-suggestions" aria-label="Suggested study prompts">
                  {DEFAULT_SUGGESTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="dark-tutor-suggestion"
                      disabled={liveOn || !!pendingText}
                      onClick={() => {
                        if (enabled) void submitText(item.label);
                        else setQuestion(item.label);
                      }}
                    >
                      <span className="dark-tutor-sug-icon"><SuggestionIcon icon={item.icon} /></span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {turns.length === 40 && <p className="dark-tutor-hint">The conversation and its export include up to the latest 40 exchanges.</p>}
                {turns.map((turn, i) => (
                  <div key={i} className="dark-tutor-turn">
                    <p className="study-text study-chat-user dark-msg-user"><strong>You</strong> {turn.question}</p>
                    {!!(turn.reply.resourceText ?? turn.reply.text) && (
                      <p className="study-text study-chat-tutor dark-msg-tutor">
                        <strong>From the resource</strong> {turn.reply.resourceText ?? turn.reply.text}
                      </p>
                    )}
                    {!liveOn && turn.reply.sources?.length ? <div className="dark-msg-sources">{renderSources?.(turn.reply.sources)}</div> : null}
                    {turn.reply.background && (
                      <p className="study-text study-chat-tutor dark-msg-tutor">
                        <strong>Broader knowledge</strong> {turn.reply.background}
                      </p>
                    )}
                  </div>
                ))}
                {(heard || pendingText) && <p className="study-text study-chat-user dark-msg-user"><strong>You</strong> {heard || pendingText}</p>}
              </>
            )}
          </div>

          {latest && !liveOn && (
            <details className="tutor-chat-actions dark-tutor-actions">
              <summary>Replay or download</summary>
              <div className="row">
                <button type="button" onClick={() => void play(latest.reply)}>Read last reply aloud</button>
                <button type="button" onClick={stopPlayback}>Stop voice</button>
              </div>
              {renderActions?.(transcript)}
            </details>
          )}

          <form
            className="tutor-composer dark-tutor-composer"
            aria-label="Ask your tutor"
            onSubmit={(event) => {
              event.preventDefault();
              void submitText(question);
            }}
          >
            <textarea
              aria-label="Your question"
              rows={2}
              maxLength={500}
              value={question}
              placeholder={liveOn ? "Voice chat is on" : "Ask NewQ Tutor…"}
              readOnly={liveOn}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }}
            />
            <div className="tutor-composer-actions dark-composer-bar">
              <span className="dark-composer-hint">
                {prefs.speechEngine === "cloud" ? "Cloud speech (Groq)" : "Local speech on PC"}
              </span>
              <button
                type="button"
                className={`dark-voice-btn ${liveOn ? "is-live" : ""}`}
                aria-pressed={liveOn}
                disabled={!liveOn && (!enabled || !desktop || !!pendingText)}
                onClick={() => {
                  if (!liveOn) { void start(); return; }
                  stop();
                  setPhase("off");
                  setHeard("");
                  setMessage("Voice chat stopped.");
                }}
              >
                {liveOn ? "Stop voice" : "Voice chat"}
              </button>
              <button
                type="submit"
                className="dark-send-btn"
                aria-label="Send question"
                disabled={!enabled || liveOn || !!pendingText || !question.trim()}
              >
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 10h12M11 5l5 5-5 5" />
                </svg>
              </button>
            </div>
            {(liveOn || pendingText || message) && (
              <p role="status" className="dark-tutor-status">
                {message || (liveOn ? {
                  starting: "Getting the microphone ready…",
                  listening: "Listening. Pause briefly when you finish.",
                  transcribing: "Transcribing…",
                  thinking: "Preparing a reply…",
                  speaking: "Tutor is replying…",
                }[phase] : "Preparing a reply…")}
              </p>
            )}
          </form>
          <p className="dark-tutor-disclaimer">NewQ can make mistakes, so double-check important study notes.</p>
        </aside>
      )}
    </div>
  );
}
