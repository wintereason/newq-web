import { useEffect, useRef, useState } from "react";
import { desktop } from "../desktop";
import { LANGUAGES } from "../state/languages";
import type { ExportFormat, Mode, Source, Step, StudyRequest, VoiceTarget } from "./contracts";
import { BoardChart, BoardDiagram } from "./BoardDiagram";
import { WhiteboardView } from "./WhiteboardView";
import { CHARACTER_VOICE_HINTS, characterVoice } from "../character/replyVoice";
import { chunkText, pickVoice } from "../voice/tts";
import type { Prefs } from "../state/settings";
import { NoteChat } from "./NoteChat";
import { ChibiView } from "../character/ChibiView";
import { chibiPose } from "../character/chibiPose";
import { createEmptySlide, SmartCanvas, type CanvasSlide } from "./SmartCanvas";
import "./study.css";

type View = "resource" | "board";
type HubMode = Exclude<Mode, "notes">;
type Session = { id: string; mode: HubMode; name?: string; format?: string; skippedPages?: number[]; chunks: Source[] };
type Capabilities = { providers: string[]; cloud: boolean; version: string; granted: boolean };
type Board = { steps: Step[]; language: string; general: boolean; provider?: string };
const invoke = (request: StudyRequest) => desktop?.study(request);
const stopVoice = () => window.speechSynthesis?.cancel();
const onlineLanguages = new Set(["en", "fr", "ja", "ko", "zh"]);
type OnlinePlayback = { id: string; requestId: string; audio?: HTMLAudioElement; url?: string };

const BOARD_STARTER_PROMPTS = [
  { id: "water", label: "Explain the water cycle with a visual diagram", topic: "How does the water cycle work step by step?" },
  { id: "quiz", label: "Teach me photosynthesis and quiz me", topic: "Explain photosynthesis in simple steps" },
  { id: "examples", label: "Explain Newton's laws with 3 real-life examples", topic: "Explain Newton's laws of motion with 3 real-life examples" },
  { id: "resource", label: "Open a PDF, Word, or PowerPoint file to study", topic: "" },
] as const;

export function StudyHub({ prefs, voiceEnabled, voiceRate, onVoiceEnabled, learn, studio }: {
  prefs: Prefs;
  voiceEnabled: boolean;
  voiceRate: number;
  onVoiceEnabled(enabled: boolean): void;
  learn(): void;
  studio(): void;
}) {
  const profile = characterVoice(prefs.character);
  const [view, setView] = useState<View>("resource");
  const visibleView = useRef<View>("resource");
  const viewVisit = useRef(0);
  const autoVoice = useRef(voiceEnabled);
  autoVoice.current = voiceEnabled;
  const [session, setSession] = useState<Session>();
  const [cap, setCap] = useState<Capabilities>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState("en");
  const [topic, setTopic] = useState("");
  const [firstPage, setFirstPage] = useState(1);
  const [pageCount, setPageCount] = useState(10);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("pdf");
  const [visualFirst, setVisualFirst] = useState(true);
  const [board, setBoard] = useState<Board>();
  const [step, setStep] = useState(0);
  const [excerpt, setExcerpt] = useState<{ anchor: string; text: string }>();
  const [selected, setSelected] = useState<string[]>([]);
  const [paused, setPaused] = useState(false);
  const [tutorOpen, setTutorOpen] = useState(true);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [slides, setSlides] = useState<CanvasSlide[]>(() => [createEmptySlide(1)]);
  const [slideIndex, setSlideIndex] = useState(0);
  const speechGeneration = useRef(0);
  const playbackFinished = useRef<(() => void) | undefined>();
  const [tutorSpeaking, setTutorSpeaking] = useState(false);
  const onlinePlayback = useRef<OnlinePlayback>();
  const [onlineVoice, setOnlineVoice] = useState(false);
  const useOnline = useRef(false);
  useOnline.current = onlineVoice;
  const current = useRef<{ token?: string; id?: string }>({});
  const operation = useRef(0);
  const chatRequest = useRef<number>();
  const stepHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { window.speechSynthesis?.getVoices(); }, []);

  useEffect(() => () => {
    ++operation.current;
    ++speechGeneration.current;
    releaseOnline();
    stopVoice();
    finishPlayback();
    const { id, token } = current.current;
    if (id) void invoke({ op: "close", id })?.catch(() => {});
    if (token) void invoke({ op: "cancelOpen", token })?.catch(() => {});
  }, []);

  function show(next: View) {
    endPlayback();
    visibleView.current = next;
    ++viewVisit.current;
    setView(next);
  }

  function clear() {
    ++operation.current;
    const { id, token } = current.current;
    if (id) void invoke({ op: "close", id })?.catch(() => {});
    if (token) void invoke({ op: "cancelOpen", token })?.catch(() => {});
    current.current = {};
    endPlayback();
    setSession(undefined);
    setCap(undefined);
    setOnlineVoice(false);
    useOnline.current = false;
    setBoard(undefined);
    setExcerpt(undefined);
    setSelected([]);
    setBusy(false);
    setPaused(false);
    setMessage("");
  }

  async function begin(mode: HubMode) {
    clear();
    const stamp = operation.current;
    const token = crypto.randomUUID();
    current.current.token = token;
    setBusy(true);
    try {
      const result = await invoke(mode === "resource" ? { op: "open", token, firstPage, pageCount } : { op: "start", mode, token });
      if (stamp !== operation.current) {
        if (result?.ok && result.id) void invoke({ op: "close", id: result.id })?.catch(() => {});
        return;
      }
      if (!result?.ok || !result.id) {
        setMessage(result && !result.ok ? result.reason : "Open NewQ on Windows to start this session.");
        return;
      }
      current.current = { id: result.id };
      setSession({ id: result.id, mode, name: result.name, format: result.format, skippedPages: result.skippedPages, chunks: result.chunks ?? [] });
      const capabilities = await refresh(result.id);
      if (stamp === operation.current && capabilities) return { id: result.id, capabilities };
    } catch {
      if (stamp === operation.current) setMessage("Could not start the study session.");
    } finally { if (stamp === operation.current) setBusy(false); }
  }

  async function refresh(id: string) {
    const result = await invoke({ op: "capabilities", id });
    if (current.current.id === id && result?.ok && result.version) {
      const capabilities = { providers: result.providers ?? [], cloud: !!result.cloud, version: result.version, granted: !!result.granted };
      setCap(capabilities);
      return capabilities;
    }
  }

  useEffect(() => desktop?.onManagedAIChanged?.(() => {
    const id = current.current.id;
    if (id) void refresh(id).catch(() => {});
  }), []);

  async function run(request: StudyRequest, apply?: (result: Extract<Awaited<ReturnType<NonNullable<typeof desktop>["study"]>>, { ok: true }>) => void) {
    const stamp = ++operation.current;
    setMessage("");
    setBusy(true);
    try {
      const result = await invoke(request);
      if (stamp !== operation.current) return;
      if (result?.ok) apply?.(result);
      else setMessage(result?.reason ?? "Open NewQ on Windows to use this action.");
      if (current.current.id && stamp === operation.current) await refresh(current.current.id);
      if (stamp === operation.current && result?.ok) return result;
    } catch {
      if (stamp === operation.current) setMessage("The study action could not be completed.");
    } finally { if (stamp === operation.current) setBusy(false); }
  }

  function releaseOnline() {
    const playing = onlinePlayback.current;
    onlinePlayback.current = undefined;
    if (!playing) return;
    playing.audio?.pause();
    if (playing.url) URL.revokeObjectURL(playing.url);
    void invoke({ op: "voiceStop", id: playing.id, requestId: playing.requestId })?.catch(() => {});
  }

  function endPlayback() {
    ++speechGeneration.current;
    releaseOnline();
    stopVoice();
    setPaused(false);
    finishPlayback();
  }

  function finishPlayback() {
    setTutorSpeaking(false);
    const done = playbackFinished.current;
    playbackFinished.current = undefined;
    done?.();
  }

  async function playOnline(playing: OnlinePlayback, target: VoiceTarget, part: number, after?: () => void, fallback?: (notice: string) => void) {
    try {
      const result = await invoke({ op: "speak", id: playing.id, requestId: playing.requestId, target: target.id, part });
      if (onlinePlayback.current !== playing) return;
      if (!result?.ok || !result.audio) {
        const reason = result && !result.ok ? result.reason : "The online voice returned no audio.";
        if (result && !result.ok && result.code === "auth") {
          useOnline.current = false;
          setOnlineVoice(false);
          void invoke({ op: "voiceRevoke", id: playing.id })?.catch(() => {});
          if (part === 0 && fallback) { fallback(reason); return; }
        }
        endPlayback();
        setMessage(reason);
        return;
      }
      playing.url = URL.createObjectURL(new Blob([new Uint8Array(result.audio)], { type: "audio/mpeg" }));
      const audio = new Audio(playing.url);
      audio.onplaying = () => { if (onlinePlayback.current === playing) setTutorSpeaking(true); };
      audio.playbackRate = Math.min(1.6, Math.max(.6, voiceRate * profile.rate));
      playing.audio = audio;
      audio.onended = () => {
        if (onlinePlayback.current !== playing) return;
        if (playing.url) URL.revokeObjectURL(playing.url);
        playing.url = undefined;
        playing.audio = undefined;
        if (part + 1 < target.count) void playOnline(playing, target, part + 1, after, fallback);
        else { onlinePlayback.current = undefined; finishPlayback(); after?.(); }
      };
      audio.onerror = () => {
        if (onlinePlayback.current !== playing) return;
        endPlayback();
        setMessage("Could not play the online voice.");
      };
      await audio.play();
    } catch {
      if (onlinePlayback.current !== playing) return;
      endPlayback();
      setMessage("Could not play the online voice.");
    }
  }

  function speak(text: string, language: string, target?: VoiceTarget, after?: () => void, notice = "", finished?: () => void) {
    if (!text.trim()) { finished?.(); return; }
    endPlayback();
    playbackFinished.current = finished;
    const generation = speechGeneration.current;
    if (useOnline.current && target && current.current.id && onlineLanguages.has(language)) {
      setMessage("");
      const playback = { id: current.current.id, requestId: crypto.randomUUID() };
      onlinePlayback.current = playback;
      void playOnline(playback, target, 0, after, (reason) => {
        playbackFinished.current = undefined;
        speak(text, language, undefined, after, reason, finished);
      });
      return;
    }
    const synth = window.speechSynthesis;
    const candidates = synth?.getVoices().filter((candidate) => candidate.localService && candidate.lang.toLowerCase().split(/[-_]/)[0] === language) ?? [];
    const hints = CHARACTER_VOICE_HINTS[prefs.character.chibi];
    const voice = pickVoice(candidates, profile.voiceURI, language, hints.prefer, hints.slot);
    if (!voice) {
      setMessage([notice, "Install a Windows speech voice for this language to hear the explanation."].filter(Boolean).join(" "));
      finishPlayback();
      return;
    }
    setMessage(notice ? notice + " Using a Windows voice for this reply." : "");
    const pieces = chunkText(text);
    const play = (index: number) => {
      if (generation !== speechGeneration.current) return;
      if (!pieces[index]) { finishPlayback(); after?.(); return; }
      const utterance = new SpeechSynthesisUtterance(pieces[index]);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = Math.min(1.6, Math.max(.6, voiceRate * profile.rate));
      utterance.pitch = profile.pitch;
      utterance.onstart = () => {
        if (generation !== speechGeneration.current) return;
        setTutorSpeaking(true);
      };
      utterance.onerror = (e) => {
        if (generation === speechGeneration.current) {
          endPlayback();
          if (e.error !== "canceled" && e.error !== "interrupted") setMessage("The Windows voice could not play.");
        }
      };
      utterance.onend = () => play(index + 1);
      synth.speak(utterance);
    };
    play(0);
  }

  function playLesson(lesson: Board, index: number) {
    if (!lesson.steps[index]) return;
    setStep(index);
    speak(lesson.steps[index].text, lesson.language, lesson.steps[index].voiceTarget, () => {
      if (index + 1 < lesson.steps.length) playLesson(lesson, index + 1);
    });
  }

  function presentBoard(lesson: Board, origin: View) {
    if (visibleView.current === origin) {
      if (origin !== "board") show("board");
      else endPlayback();
      if (autoVoice.current) playLesson(lesson, 0);
    }
    setBoard(lesson);
    setStep(0);
  }

  const id = session?.id;
  const chatAllowed = !!id && !!cap?.providers.length && (!cap.cloud || cap.granted);
  const canAsk = chatAllowed && !busy;
  const playChat = (reply: { text: string; language: string; target?: VoiceTarget }) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        if (playbackFinished.current !== done) return;
        endPlayback();
        setMessage("Voice playback took too long.");
      }, Math.max(30000, reply.text.length * 95));
      const done = () => { clearTimeout(timer); resolve(); };
      try { speak(reply.text, reply.language, reply.target, undefined, "", done); }
      catch { endPlayback(); done(); setMessage("Voice playback could not start."); }
    });
  const cancelChatQuestion = () => {
    const activeId = current.current.id;
    if (!activeId || activeId !== id || chatRequest.current !== operation.current) return;
    chatRequest.current = undefined;
    ++operation.current;
    setBusy(false);
    void invoke({ op: "cancelAnswer", id: activeId })?.catch(() => {});
  };
  async function askChat(request: StudyRequest, visible: View) {
    const visit = viewVisit.current;
    const stamp = operation.current + 1;
    chatRequest.current = stamp;
    try {
      const result = await run(request);
      if (!result?.text || viewVisit.current !== visit || visibleView.current !== visible) return;
      return {
        text: result.text,
        resourceText: result.resourceText,
        background: result.background,
        sources: result.sources ?? [],
        language: lang,
        target: result.voiceTarget,
        board: result.board,
      };
    } finally { if (chatRequest.current === stamp) chatRequest.current = undefined; }
  }
  async function explainTopic(rawTopic?: string) {
    const text = (rawTopic ?? topic).trim();
    if (!text || busy) return;
    setTopic(text);
    const origin = visibleView.current;
    const visit = viewVisit.current;
    const target = id && cap ? { id, capabilities: cap } : await begin("topic");
    if (viewVisit.current !== visit || !target || !target.capabilities.providers.length ||
      (target.capabilities.cloud && !target.capabilities.granted)) return;
    await run({ op: "board", id: target.id, text, language: lang }, (result) => {
      if (viewVisit.current !== visit) return;
      presentBoard({ steps: result.steps ?? [], language: lang, general: true, provider: result.provider }, origin);
    });
  }

  const sourceLinks = (ids: string[]) => ids.map((sourceId) => {
    const source = session?.chunks.find((item) => item.id === sourceId);
    if (!source || !id) return null;
    return (
      <button
        key={sourceId}
        type="button"
        className="smart-source-chip"
        disabled={busy}
        onClick={() => void run({ op: "preview", id, chunk: sourceId }, (result) =>
          setExcerpt({ anchor: source.anchor, text: result.text ?? "" }))}
      >
        {source.anchor}
      </button>
    );
  });

  const activeSlide = slides[slideIndex] ?? slides[0];
  function updateCurrentSlide(updater: (prev: CanvasSlide) => CanvasSlide) {
    setSlides((prev) => prev.map((s, idx) => idx === slideIndex ? updater(s) : s));
  }
  function addBoardSlide() {
    setSlides((prev) => [...prev, createEmptySlide(prev.length + 1)]);
    setSlideIndex(slides.length);
  }

  const usingSteps = view === "board" && !!board?.steps.length;
  const pagerIndex = usingSteps ? step : slideIndex;
  const pagerCount = usingSteps ? board.steps.length : slides.length;
  const handlePrev = () => {
    if (usingSteps) {
      endPlayback();
      const next = Math.max(0, step - 1);
      setStep(next);
      if (next === 0) requestAnimationFrame(() => stepHeading.current?.focus());
    } else {
      setSlideIndex((idx) => Math.max(0, idx - 1));
    }
  };
  const handleNext = () => {
    if (usingSteps && board) {
      endPlayback();
      const next = Math.min(board.steps.length - 1, step + 1);
      setStep(next);
      if (next + 1 === board.steps.length) requestAnimationFrame(() => stepHeading.current?.focus());
    } else {
      setSlideIndex((idx) => Math.min(slides.length - 1, idx + 1));
    }
  };

  const renderCanvasHeader = (phase: "off" | "starting" | string = "off", hasExportableBoard = false) => (
    <header className="smart-topbar">
      <div className="smart-topbar-left">
        <label className="smart-lesson-select">
          <span className="sr-only">Study mode</span>
          <select value={view} onChange={(e) => show(e.target.value as View)} aria-label="Study mode">
            <option value="resource">Lesson · Resource Tutor</option>
            <option value="board">Teaching Whiteboard</option>
          </select>
        </label>
        {session?.mode === "resource" ? (
          <span className="smart-file-pill" title={session.name}>
            <strong>{session.name}</strong>
            <small>{session.chunks.length} excerpts</small>
          </span>
        ) : (
          <button type="button" className="smart-pill-btn primary-soft" disabled={!desktop || busy} onClick={() => void begin("resource")}>
            Choose resource
          </button>
        )}
      </div>

      <div className="smart-topbar-right">
        {session?.mode === "resource" && (
          <button type="button" className="smart-pill-btn" disabled={!desktop || busy} onClick={() => void begin("resource")}>
            Replace
          </button>
        )}
        <button type="button" className="smart-pill-btn" aria-expanded={optionsOpen} onClick={() => setOptionsOpen((open) => !open)}>
          Options
        </button>
        {hasExportableBoard && id && (
          <details className="smart-export-menu">
            <summary className="smart-pill-btn">Share / Export</summary>
            <div className="smart-popover-menu">
              <button type="button" disabled={busy || phase !== "off"} onClick={() => void run({ op: "exportNotes", id, format: "pdf", ...(usingSteps ? { step } : {}) }, () => setMessage("Lesson notes saved."))}>
                PDF with visuals
              </button>
              <button type="button" disabled={busy || phase !== "off"} onClick={() => void run({ op: "exportNotes", id, format: "md" }, () => setMessage("Lesson notes saved."))}>
                Markdown notes
              </button>
            </div>
          </details>
        )}
        <button type="button" className="smart-pill-btn" onClick={learn}>Language</button>
        <button type="button" className="smart-pill-btn" onClick={studio}>Studio</button>
        {!tutorOpen && (
          <button type="button" className="smart-pill-btn dark-reopen" onClick={() => setTutorOpen(true)}>
            ✦ NewQ Tutor
          </button>
        )}
        {prefs.character.enabled && (
          <div className="smart-avatar-badge" aria-hidden="true" title="Active tutor character">
            <ChibiView
              chibi={prefs.character.chibi}
              pose={chibiPose(tutorSpeaking ? "speaking" : phase === "listening" ? "listening" : phase === "thinking" || phase === "transcribing" ? "thinking" : "idle", true)}
              motion={prefs.character.animation}
            />
          </div>
        )}
      </div>
    </header>
  );

  const optionsDrawer = optionsOpen && (
    <section className="smart-options-drawer" aria-label="Study options and language">
      <div className="smart-options-grid">
        <div className="smart-option-block">
          <h3>Language &amp; narration</h3>
          <label className="field">Explanation language
            <select value={lang} onChange={(e) => setLang(e.target.value)}>
              {LANGUAGES.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <label className="check-row">
            <input type="checkbox" checked={voiceEnabled} onChange={(e) => {
              autoVoice.current = e.target.checked;
              if (!e.target.checked) endPlayback();
              onVoiceEnabled(e.target.checked);
            }} /> Read new explanations aloud automatically
          </label>
          {id && (
            <div className="row">
              <button type="button" onClick={() => {
                endPlayback();
                if (onlineVoice) setOnlineVoice(false);
                void run(onlineVoice ? { op: "voiceRevoke", id } : { op: "voiceGrant", id, avatar: prefs.character.chibi }, () => setOnlineVoice(!onlineVoice));
              }}>
                {onlineVoice ? "Turn off online voice" : "Allow online voice for this session"}
              </button>
            </div>
          )}
        </div>

        <div className="smart-option-block">
          <h3>PDF import &amp; focus excerpts</h3>
          <div className="row">
            <label className="field">Start page
              <input type="number" min={1} max={10000} value={firstPage}
                onChange={(e) => setFirstPage(Math.max(1, Math.min(10000, Math.trunc(Number(e.target.value)) || 1)))} />
            </label>
            <label className="field">Pages to read
              <select value={pageCount} onChange={(e) => setPageCount(Number(e.target.value))}>
                {[1, 5, 10, 20].map((count) => <option key={count}>{count}</option>)}
              </select>
            </label>
          </div>
          {session?.mode === "resource" && (
            <>
              <p className="hint">Focus up to 5 excerpts:</p>
              <ul className="study-sources">
                {session.chunks.map(({ id: chunk, anchor }) => (
                  <li key={chunk}>
                    <label>
                      <input type="checkbox" checked={selected.includes(chunk)}
                        disabled={!selected.includes(chunk) && selected.length >= 5}
                        onChange={(e) => setSelected((old) => e.target.checked ? [...old, chunk] : old.filter((item) => item !== chunk))} /> {anchor}
                    </label>
                    {sourceLinks([chunk]).map((link) => link && <span key={chunk}>{link}</span>)}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={clear}>Remove resource</button>
            </>
          )}
        </div>
      </div>
    </section>
  );

  const consentAndStatus = (
    <>
      {cap?.cloud && id && (
        <section className="smart-consent-bar" aria-label="Study AI consent">
          <span>
            Cloud AI ({cap.providers.join(", ")}): {session?.mode === "resource"
              ? "sends selected excerpts and questions."
              : "sends the topic you ask it to explain."}
          </span>
          <button type="button" disabled={busy && !cap.granted} onClick={() => void run(cap.granted ? { op: "revoke", id } : { op: "grant", id, version: cap.version })}>
            {cap.granted ? "Revoke cloud access" : "Allow cloud AI"}
          </button>
        </section>
      )}
      {id && cap && !cap.providers.length && <p className="notice">Configure an AI provider to generate explanations and study materials.</p>}
      {busy && <p role="status" className="smart-status-pill">Working…</p>}
      {message && <p role="status" className="smart-status-pill notice">{message}</p>}
      {!!session?.skippedPages?.length && (
        <p className="smart-status-pill">
          Windows OCR found no readable text on {session.skippedPages.length === 1 ? "page " : "pages "}{session.skippedPages.join(", ")}.
        </p>
      )}
    </>
  );

  return (
    <div className="study-workspace smartboard-shell" data-view={view}>
      {view === "resource" && session?.mode === "resource" ? (
        <NoteChat
          key={id}
          resource={session.name ?? "your resource"}
          prefs={prefs}
          enabled={canAsk}
          voiceAllowed={chatAllowed}
          autoRead={voiceEnabled}
          panelOpen={tutorOpen}
          onClosePanel={() => setTutorOpen(false)}
          stopPlayback={endPlayback}
          play={playChat}
          renderSources={sourceLinks}
          cancelQuestion={cancelChatQuestion}
          submit={(question) => id ? askChat({ op: "ask", id, text: question, language: lang, selected }, "resource") : Promise.resolve(undefined)}
          renderBoard={(reply, phase) => {
            const content = reply?.board;
            const visuals = content && (
              <>
                {!!content.shapes.length && <div className="tutor-lesson-visual" data-narrating={tutorSpeaking}><BoardDiagram shapes={content.shapes} /></div>}
                {content.chart && <div className="tutor-lesson-visual" data-narrating={tutorSpeaking}><BoardChart chart={content.chart} /></div>}
              </>
            );
            return (
              <WhiteboardView key={view} className="smartboard-pane" label="Tutor whiteboard" status={message}>
                {renderCanvasHeader(phase, !!content)}
                {optionsDrawer}
                {consentAndStatus}
                <SmartCanvas
                  slide={activeSlide}
                  onChangeSlide={updateCurrentSlide}
                  pageIndex={pagerIndex}
                  pageCount={pagerCount}
                  onPrevPage={handlePrev}
                  onNextPage={handleNext}
                  onAddPage={addBoardSlide}
                >
                  {!reply ? (
                    <div className="smartboard-empty-lesson">
                      <h2>{session.name}</h2>
                      <p>
                        Ask a question in <strong>NewQ Tutor</strong> on the right — diagrams, charts, and lesson notes will appear here. You can also sketch directly using the whiteboard tools below.
                      </p>
                    </div>
                  ) : (
                    <div className="tutor-lesson-board smart-lesson-sheet">
                      <div className="smart-lesson-meta">
                        <h2>{content?.title ?? "From the resource"}</h2>
                        <button type="button" className="tutor-visual-toggle" aria-pressed={visualFirst} onClick={() => setVisualFirst((v) => !v)}>
                          Visuals first
                        </button>
                      </div>
                      {visualFirst && visuals}
                      <div className="tutor-lesson-notes">
                        {reply.background && <p className="hint">{reply.sources?.length ? "Resource and broader knowledge" : "Broader knowledge"}</p>}
                        <p className="study-text">{content?.text ?? reply.text}</p>
                        {content?.next && <p className="tutor-next"><strong>Try asking next</strong> {content.next}</p>}
                      </div>
                      {!visualFirst && visuals}
                    </div>
                  )}
                </SmartCanvas>
              </WhiteboardView>
            );
          }}
          renderActions={(transcript) => (
            <div className="row">
              <label>Export as <select aria-label="Export conversation format" value={exportFormat} onChange={(e) => setExportFormat(e.target.value as ExportFormat)}>
                <option value="pdf">PDF</option><option value="docx">Word (.docx)</option><option value="pptx">PowerPoint (.pptx)</option>
                <option value="txt">Plain text</option><option value="md">Markdown</option>
              </select></label>
              <button type="button" disabled={busy} onClick={() => id && void run({ op: "export", id, format: exportFormat,
                text: (session.name ?? "Resource Tutor") + "\n\n" + transcript }, () => setMessage("Conversation saved."))}>Download conversation</button>
            </div>
          )}
        />
      ) : (
        <div className={`study-tutor-layout ${tutorOpen ? "" : "panel-collapsed"}`}>
          <WhiteboardView key={view} className="smartboard-pane" label="Teaching whiteboard" status={message}>
            {renderCanvasHeader("off", !!board?.steps[step])}
            {optionsDrawer}
            {consentAndStatus}
            <SmartCanvas
              slide={activeSlide}
              onChangeSlide={updateCurrentSlide}
              pageIndex={pagerIndex}
              pageCount={pagerCount}
              onPrevPage={handlePrev}
              onNextPage={handleNext}
              onAddPage={usingSteps ? undefined : addBoardSlide}
            >
              {board && board.steps[step] ? (
                <div className="teaching-board-content smart-lesson-sheet">
                  <div className="smart-lesson-meta">
                    <div>
                      <span className="hint">{board.general ? "Visual lesson" : "Resource explanation"} · Step {step + 1} of {board.steps.length}</span>
                      <h2 aria-live="polite" ref={stepHeading} tabIndex={-1}>{board.steps[step].title}</h2>
                    </div>
                    <div className="smart-narration-bar">
                      <button type="button" onClick={() => playLesson(board, step)}>Play lesson</button>
                      <button type="button" onClick={() => speak(board.steps[step].text, board.language, board.steps[step].voiceTarget)}>Read step</button>
                      <button type="button" onClick={() => {
                        const synth = window.speechSynthesis;
                        const audio = onlinePlayback.current?.audio;
                        if (audio) {
                          if (paused) void audio.play().catch(() => { endPlayback(); setMessage("Could not resume the online voice."); });
                          else audio.pause();
                          setPaused(!paused);
                          return;
                        }
                        if (!synth?.speaking) return;
                        if (paused) synth.resume(); else synth.pause();
                        setPaused(!paused);
                      }}>{paused ? "Resume" : "Pause"}</button>
                      <button type="button" onClick={endPlayback}>Stop</button>
                    </div>
                  </div>
                  <BoardDiagram shapes={board.steps[step].shapes} />
                  {board.steps[step].chart && <BoardChart chart={board.steps[step].chart!} />}
                  <p className="study-text">{board.steps[step].text}</p>
                  <div className="row">{sourceLinks(board.steps[step].sources)}</div>
                </div>
              ) : (
                <div className="smartboard-empty-lesson">
                  <div className="smart-sketch-hero" aria-hidden="true">
                    <svg viewBox="0 0 360 150" fill="none">
                      <rect x="20" y="24" width="110" height="54" rx="12" fill="#eff6ff" stroke="#3b82f6" strokeWidth="2" />
                      <text x="75" y="56" textAnchor="middle" fill="#1e3a8a" fontSize="14" fontWeight="600">Concept</text>
                      <path d="M136 51h52" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" />
                      <path d="M180 45l8 6-8 6" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                      <ellipse cx="268" cy="51" rx="68" ry="30" fill="#ecfdf5" stroke="#10b981" strokeWidth="2" />
                      <text x="268" y="56" textAnchor="middle" fill="#065f46" fontSize="14" fontWeight="600">Visual Board</text>
                      <path d="M60 118c48-18 118 18 228-6" stroke="#f59e0b" strokeWidth="6" strokeOpacity="0.35" strokeLinecap="round" />
                    </svg>
                  </div>
                  <h2>Interactive Study Whiteboard</h2>
                  <p>
                    {desktop
                      ? "Choose a PDF, Word, PowerPoint, or Markdown file to study with your tutor, or enter any topic on the right to generate a visual step-by-step lesson."
                      : "Open NewQ on Windows for PDF OCR and AI tutoring, or use the floating toolbar below to sketch, annotate, and add sticky notes."}
                  </p>
                  <div className="smartboard-empty-actions">
                    <button type="button" className="primary" disabled={!desktop || busy} onClick={() => void begin("resource")}>
                      Choose resource file
                    </button>
                    <button type="button" onClick={() => show("board")}>
                      Topic whiteboard
                    </button>
                  </div>
                </div>
              )}
            </SmartCanvas>
          </WhiteboardView>

          {tutorOpen && (
            <aside className="study-answer tutor-conversation dark-tutor-panel" aria-label="NewQ Tutor">
              <div className="dark-tutor-head">
                <div className="dark-tutor-title">
                  <span className="dark-tutor-spark" aria-hidden="true">✦</span>
                  <h3>NewQ Tutor</h3>
                </div>
                <button type="button" className="dark-tutor-close" aria-label="Hide tutor panel" onClick={() => setTutorOpen(false)}>
                  ×
                </button>
              </div>

              <div className="study-chat-log dark-tutor-log">
                <div className="dark-tutor-welcome">
                  <p className="dark-tutor-hello">Hello, Ready to Study</p>
                  <p className="dark-tutor-sub">How can I help you today?</p>
                  <div className="dark-tutor-suggestions" aria-label="Starter study ideas">
                    {BOARD_STARTER_PROMPTS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="dark-tutor-suggestion"
                        disabled={!desktop || busy}
                        onClick={() => {
                          if (!item.topic) { void begin("resource"); return; }
                          void explainTopic(item.topic);
                        }}
                      >
                        <span className="dark-tutor-sug-icon" aria-hidden="true">✦</span>
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <form
                className="tutor-composer dark-tutor-composer"
                aria-label="Explain a topic on the board"
                onSubmit={(event) => {
                  event.preventDefault();
                  void explainTopic();
                }}
              >
                <textarea
                  aria-label="What should NewQ explain?"
                  rows={2}
                  maxLength={500}
                  value={topic}
                  placeholder="Ask NewQ to explain any topic on the board…"
                  onChange={(e) => setTopic(e.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }}
                />
                <div className="tutor-composer-actions dark-composer-bar">
                  <span className="dark-composer-hint">Visual step-by-step board</span>
                  <button
                    type="button"
                    className="dark-voice-btn"
                    disabled={!desktop || busy}
                    onClick={() => void begin("resource")}
                  >
                    Open file
                  </button>
                  <button
                    type="submit"
                    className="dark-send-btn"
                    aria-label="Explain on the board"
                    disabled={!desktop || busy || !topic.trim()}
                  >
                    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 10h12M11 5l5 5-5 5" />
                    </svg>
                  </button>
                </div>
              </form>
              <p className="dark-tutor-disclaimer">NewQ can make mistakes, so double-check important study notes.</p>
            </aside>
          )}
        </div>
      )}

      {excerpt && (
        <div className="smart-excerpt-backdrop" role="dialog" aria-label={excerpt.anchor}>
          <section className="smart-excerpt-modal">
            <header>
              <h3>{excerpt.anchor}</h3>
              <button type="button" onClick={() => setExcerpt(undefined)}>Close</button>
            </header>
            <p className="study-text">{excerpt.text}</p>
          </section>
        </div>
      )}
    </div>
  );
}
