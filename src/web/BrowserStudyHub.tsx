import { useEffect, useRef, useState } from "react";
import { formatBrowserDraft, sentences } from "../web/draft";
import { readDocument } from "../web/readDocument";
import { topicsFromDocument, type StudyTopic } from "../web/studyTopics";
import { BoardDiagram } from "../study/BoardDiagram";
import { createEmptySlide, SmartCanvas, type CanvasSlide } from "../study/SmartCanvas";
import "../study/study.css";

function passages(text: string, query: string) {
  const terms = new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu));
  return sentences(text).map((line) => {
    const words = new Set(line.toLowerCase().match(/[\p{L}\p{N}]+/gu));
    return { line, matches: [...terms].filter((word) => words.has(word)).length };
  }).filter(({ matches }) => matches > 0).sort((a, b) => b.matches - a.matches).slice(0, 5);
}

const BROWSER_PROMPTS = [
  { id: "topics", label: "Explain each topic with a 2D diagram" },
  { id: "excerpts", label: "Pull key study excerpts onto the board" },
  { id: "search", label: "Search for definitions or key concepts" },
  { id: "notes", label: "Draft clean study notes from the document" },
  { id: "full", label: "Show extracted document text on canvas" },
] as const;

export function BrowserStudyHub() {
  const [source, setSource] = useState<Awaited<ReturnType<typeof readDocument>>>();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("");
  const [showRawText, setShowRawText] = useState(false);
  const [tutorOpen, setTutorOpen] = useState(true);
  const [slides, setSlides] = useState<CanvasSlide[]>(() => [createEmptySlide(1)]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [topics, setTopics] = useState<StudyTopic[]>([]);
  const [topicIndex, setTopicIndex] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);

  async function importFile(file: File) {
    const id = ++generation.current;
    setSource(undefined);
    setQuery("");
    setSearch("");
    setNotes("");
    setShowRawText(false);
    setTopics([]);
    setTopicIndex(0);
    setStatus("Reading document…");
    try {
      const doc = await readDocument(file);
      if (generation.current !== id) return;
      setSource(doc);
      setStatus(doc.limited ? "Document imported (preview limited to first 20 pages/slides and 100,000 chars)." : "Document imported.");
    } catch (error) {
      if (generation.current === id) setStatus(error instanceof Error ? error.message : "Could not read the document.");
    }
  }

  const matches = source && search ? passages(source.text, search) : [];
  const activeSlide = slides[slideIndex] ?? slides[0];

  function pullKeyExcerpts() {
    if (!source) return;
    setNotes(formatBrowserDraft(sentences(source.text).slice(0, 8).join("\n"), "notes"));
  }

  function explainTopics() {
    if (!source) return;
    const found = topicsFromDocument(source.text);
    setTopics(found);
    setTopicIndex(0);
    setStatus(found.length
      ? `Explained ${found.length} topic${found.length === 1 ? "" : "s"} with a 2D diagram.`
      : "No topics with text were found in this document.");
  }

  const topic = topics[topicIndex];

  return (
    <div className="study-workspace smartboard-shell" data-view="resource">
      <div className={`study-tutor-layout ${tutorOpen ? "" : "panel-collapsed"}`}>
        <section className="smartboard-pane" aria-label="Study whiteboard">
          <header className="smart-topbar">
            <div className="smart-topbar-left">
              <span className="smart-lesson-badge">Study Hub</span>
              {source ? (
                <span className="smart-file-pill" title={source.name}>
                  <strong>{source.name}</strong>
                </span>
              ) : (
                <button type="button" className="smart-pill-btn primary-soft" onClick={() => fileInput.current?.click()}>
                  Import document
                </button>
              )}
              <input
                ref={fileInput}
                id="study-file"
                className="sr-only"
                type="file"
                accept=".pdf,.docx,.pptx,.txt,.md,.csv"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void importFile(file);
                }}
              />
            </div>

            <div className="smart-topbar-right">
              {source && (
                <>
                  <button type="button" className="smart-pill-btn" onClick={() => fileInput.current?.click()}>
                    Replace file
                  </button>
                  <button type="button" className="smart-pill-btn" onClick={pullKeyExcerpts}>
                    Pull excerpts
                  </button>
                  <button type="button" className="smart-pill-btn" aria-pressed={topics.length > 0} onClick={explainTopics}>
                    {topics.length ? "Refresh topics" : "Topic board"}
                  </button>
                  <button type="button" className="smart-pill-btn" aria-pressed={showRawText} onClick={() => setShowRawText((v) => !v)}>
                    {showRawText ? "Hide text" : "Read text"}
                  </button>
                </>
              )}
              {!tutorOpen && (
                <button type="button" className="smart-pill-btn dark-reopen" onClick={() => setTutorOpen(true)}>
                  ✦ Study Assistant
                </button>
              )}
            </div>
          </header>

          {status && <p role="status" className="smart-status-pill">{status}</p>}

          <SmartCanvas
            slide={activeSlide}
            onChangeSlide={(updater) => setSlides((prev) => prev.map((s, idx) => idx === slideIndex ? updater(s) : s))}
            pageIndex={slideIndex}
            pageCount={slides.length}
            onPrevPage={() => setSlideIndex((i) => Math.max(0, i - 1))}
            onNextPage={() => setSlideIndex((i) => Math.min(slides.length - 1, i + 1))}
            onAddPage={() => {
              setSlides((prev) => [...prev, createEmptySlide(prev.length + 1)]);
              setSlideIndex(slides.length);
            }}
          >
            {!source ? (
              <div className="smartboard-empty-lesson">
                <div className="smart-sketch-hero" aria-hidden="true">
                  <svg viewBox="0 0 360 150" fill="none">
                    <rect x="24" y="24" width="120" height="58" rx="12" fill="#eff6ff" stroke="#3b82f6" strokeWidth="2" />
                    <text x="84" y="58" textAnchor="middle" fill="#1e3a8a" fontSize="14" fontWeight="600">Document</text>
                    <path d="M150 53h54" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" />
                    <path d="M196 47l8 6-8 6" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    <rect x="214" y="24" width="122" height="58" rx="12" fill="#ecfdf5" stroke="#10b981" strokeWidth="2" />
                    <text x="275" y="58" textAnchor="middle" fill="#065f46" fontSize="14" fontWeight="600">Study Board</text>
                    <path d="M54 118c52-18 134 14 240-6" stroke="#f59e0b" strokeWidth="6" strokeOpacity="0.35" strokeLinecap="round" />
                  </svg>
                </div>
                <h2>Import a Document to Study</h2>
                <p>PDF, DOCX, PPTX, TXT, Markdown or CSV up to 20 MB. Everything stays in your browser, and you can sketch or add sticky notes right on this board.</p>
                <div className="smartboard-empty-actions">
                  <button type="button" className="primary" onClick={() => fileInput.current?.click()}>
                    Choose file from computer
                  </button>
                </div>
              </div>
            ) : (
              <div className="smart-lesson-sheet">
                <div className="smart-lesson-meta">
                  <h2>{source.name}</h2>
                  <button type="button" className="tutor-visual-toggle" onClick={pullKeyExcerpts}>
                    Pull key excerpts
                  </button>
                </div>

                {search && (
                  <div className="smart-passages-box" role="status">
                    <h3>Passages matching “{search}”</h3>
                    {matches.length ? (
                      <ul>{matches.map(({ line }, i) => <li key={i}>{line}</li>)}</ul>
                    ) : (
                      <p className="hint">No matching passages found.</p>
                    )}
                  </div>
                )}

                {topic && (
                  <section className="smart-topic-board" aria-label="Topic explanation">
                    <div className="smart-lesson-meta">
                      <div>
                        <span className="hint">Topic {topicIndex + 1} of {topics.length}</span>
                        <h3>{topic.title}</h3>
                      </div>
                      <div className="row">
                        <button type="button" className="smart-pill-btn" disabled={topicIndex === 0}
                          onClick={() => setTopicIndex((index) => Math.max(0, index - 1))}>‹ Previous</button>
                        <button type="button" className="smart-pill-btn" disabled={topicIndex + 1 >= topics.length}
                          onClick={() => setTopicIndex((index) => Math.min(topics.length - 1, index + 1))}>Next ›</button>
                        <button type="button" className="smart-pill-btn" onClick={() => setTopics([])}>Close</button>
                      </div>
                    </div>
                    <BoardDiagram shapes={topic.shapes} />
                    <p className="study-text">{topic.text}</p>
                    <div className="row">
                      <button type="button" className="smart-pill-btn"
                        onClick={() => setNotes((notes) => (notes ? notes + "\n\n" : "") + topic.title + "\n" + topic.text)}>
                        Add to notes
                      </button>
                    </div>
                  </section>
                )}

                <div className="smart-notes-editor">
                  <label htmlFor="study-notes"><strong>Study notes</strong></label>
                  <textarea
                    id="study-notes"
                    dir="auto"
                    rows={8}
                    placeholder="Write study notes here, or click Pull key excerpts above…"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                </div>

                {showRawText && (
                  <div className="smart-raw-doc">
                    <h3>Extracted document text</h3>
                    <div className="web-document-text" dir="auto">{source.text}</div>
                  </div>
                )}
              </div>
            )}
          </SmartCanvas>
        </section>

        {tutorOpen && (
          <aside className="study-answer tutor-conversation dark-tutor-panel" aria-label="Study Assistant">
            <div className="dark-tutor-head">
              <div className="dark-tutor-title">
                <span className="dark-tutor-spark" aria-hidden="true">✦</span>
                <h3>Study Assistant</h3>
              </div>
              <button type="button" className="dark-tutor-close" aria-label="Hide assistant panel" onClick={() => setTutorOpen(false)}>
                ×
              </button>
            </div>

            <div className="study-chat-log dark-tutor-log">
              <div className="dark-tutor-welcome">
                <p className="dark-tutor-hello">{source ? source.name : "Study Hub"}</p>
                <p className="dark-tutor-sub">How can I help you study today?</p>
                <div className="dark-tutor-suggestions">
                  {BROWSER_PROMPTS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="dark-tutor-suggestion"
                      onClick={() => {
                        if (!source) { fileInput.current?.click(); return; }
                        if (item.id === "topics") explainTopics();
                        else if (item.id === "excerpts") pullKeyExcerpts();
                        else if (item.id === "notes") pullKeyExcerpts();
                        else if (item.id === "full") setShowRawText(true);
                        else if (item.id === "search") {
                          const firstWord = sentences(source.text)[0]?.split(/\s+/).find((w) => w.length > 4) ?? "summary";
                          setQuery(firstWord);
                          setSearch(firstWord);
                        }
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
              onSubmit={(event) => {
                event.preventDefault();
                if (!source) { fileInput.current?.click(); return; }
                setSearch(query.trim());
              }}
            >
              <label htmlFor="study-search" className="sr-only">Find passages by keyword</label>
              <textarea
                id="study-search"
                rows={2}
                maxLength={160}
                value={query}
                placeholder={source ? "Search keywords or topics in your document…" : "Import a document first to search passages…"}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }}
              />
              <div className="tutor-composer-actions dark-composer-bar">
                <span className="dark-composer-hint">Browser study mode</span>
                <button type="button" className="dark-voice-btn" onClick={() => fileInput.current?.click()}>
                  Import
                </button>
                <button type="submit" className="dark-send-btn" aria-label="Find passages" disabled={!!source && !query.trim()}>
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 10h12M11 5l5 5-5 5" />
                  </svg>
                </button>
              </div>
            </form>
            <p className="dark-tutor-disclaimer">Documents stay local in your browser.</p>
          </aside>
        )}
      </div>
    </div>
  );
}
