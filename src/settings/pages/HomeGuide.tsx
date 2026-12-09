import { useEffect, useRef, useState } from "react";
import { GUIDE_SUGGESTIONS, openLabel, resolveGuide, type GuideReply } from "../../guide/resolve";
import type { GuidePageId } from "../../guide/knowledge";
import { VoiceActionLink } from "../../web/VoiceActionLink";

interface Message {
  id: number;
  role: "user" | "assistant";
  text: string;
  reply?: GuideReply;
}

const FALLBACK: GuideReply = {
  title: "Not sure about that one",
  answer: "I can explain NewQ's features and open the right page. For anything else, Ask NewQ can find an activity or jump to a website.",
  suggestions: [...GUIDE_SUGGESTIONS],
};

/**
 * The website's Home composer as a small guide agent: it answers questions
 * about NewQ from the app knowledge base and opens the matching page. This is
 * used only in the browser build (the Windows app keeps its Ask hand-off).
 */
export function HomeGuide({
  go,
  openPractice,
  onLaunchPrompt,
}: {
  go: (page: GuidePageId) => void;
  openPractice: () => void;
  onLaunchPrompt?: (prompt: string, target: "ask" | "study") => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [unmatched, setUnmatched] = useState<string>();
  const feed = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const messageId = useRef(0);

  useEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight });
  }, [messages]);

  function push(role: Message["role"], text: string, reply?: GuideReply) {
    setMessages((current) => [...current, { id: ++messageId.current, role, text, reply }].slice(-20));
  }

  function submit(raw: string) {
    const text = raw.trim();
    if (!text) return;
    setPrompt("");
    setUnmatched(undefined);
    requestAnimationFrame(() => input.current?.focus());
    push("user", text);
    const reply = resolveGuide(text, { web: true });
    if (reply) {
      push("assistant", reply.answer, reply);
      if (reply.open && reply.page) go(reply.page);
      return;
    }
    setUnmatched(text);
    push("assistant", FALLBACK.answer, FALLBACK);
  }

  return (
    <section className="home-guide" aria-label="NewQ guide">
      <form
        className="home-composer"
        onSubmit={(event) => {
          event.preventDefault();
          submit(prompt);
        }}
      >
        <label htmlFor="home-hero-prompt" className="sr-only">Ask about NewQ or anything else</label>
        <textarea
          id="home-hero-prompt"
          ref={input}
          rows={3}
          maxLength={500}
          value={prompt}
          placeholder="Ask about NewQ, or type anything you want to achieve…"
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit(prompt);
          }}
        />
        <div className="home-composer-bar">
          <div className="home-composer-tools">
            <button type="button" className="home-icon-chip" title="Open Study Hub to import a document" onClick={() => go("study")}>
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M13.5 6.5l-5.8 5.8a2 2 0 1 0 2.8 2.8l6.4-6.4a3.5 3.5 0 0 0-5-5L5.2 10.4a5 5 0 0 0 7.1 7.1l4.7-4.7" />
              </svg>
              <span>Import file</span>
            </button>
            <button type="button" className="home-icon-chip" onClick={openPractice}>
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="7.5" y="3.5" width="5" height="8" rx="2.5" />
                <path d="M5 10a5 5 0 0 0 10 0M10 15v2.5" />
              </svg>
              <span>Try dictation</span>
            </button>
            <VoiceActionLink className="home-icon-chip voice-action-link" />
          </div>
          <button type="submit" className="home-send-btn" aria-label="Send" data-active={!!prompt.trim()}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3.5 10l12-6-3.5 12-2.5-4.5L3.5 10z" />
            </svg>
          </button>
        </div>
      </form>

      {messages.length === 0 && (
        <div className="home-guide-suggestions" aria-label="Try asking">
          {GUIDE_SUGGESTIONS.map((suggestion) => (
            <button key={suggestion} type="button" onClick={() => submit(suggestion)}>{suggestion}</button>
          ))}
        </div>
      )}

      {messages.length > 0 && (
        <div className="home-guide-feed" ref={feed} aria-live="polite">
          {messages.map((message) => (
            <article key={message.id} className={`home-guide-msg ${message.role}`}>
              {message.reply?.title && <strong>{message.reply.title}</strong>}
              <p>{message.text}</p>
              {message.reply?.steps && (
                <ol>
                  {message.reply.steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              )}
              {message.reply?.page && (
                <button type="button" className="home-guide-open" onClick={() => go(message.reply!.page!)}>
                  {openLabel(message.reply.page)}
                </button>
              )}
              {message.reply?.suggestions && (
                <div className="home-guide-followups">
                  {message.reply.suggestions.map((suggestion) => (
                    <button key={suggestion} type="button" onClick={() => submit(suggestion)}>{suggestion}</button>
                  ))}
                </div>
              )}
            </article>
          ))}

          {unmatched && (
            <button type="button" className="home-guide-open" onClick={() => onLaunchPrompt?.(unmatched, "ask")}>
              Open Ask NewQ
            </button>
          )}
        </div>
      )}
    </section>
  );
}
