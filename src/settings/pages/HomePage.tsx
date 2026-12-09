import { useEffect, useRef, useState } from "react";
import hoodiePortrait from "../../../assets/home-portraits/hoodie-boy.webp";
import ribbonPortrait from "../../../assets/home-portraits/ribbon-girl.webp";
import tiePortrait from "../../../assets/home-portraits/tie-boy.webp";
import silverPortrait from "../../../assets/home-portraits/silver-haired-girl.webp";
import { desktop, type EnvStatus, type ShortcutStatus } from "../../desktop";
import { whisper, type ModelState } from "../../voice/whisperClient";
import { LANGUAGES, languageLabel } from "../../state/languages";
import type { GuidePageId } from "../../guide/knowledge";
import type { PageProps } from "../SettingsApp";
import { HomeGuide } from "./HomeGuide";

type Go = (p: GuidePageId) => void;

const keys = (chord: string) => chord.split("+").map((k) => <kbd key={k}>{k}</kbd>);
const portraits = {
  "hoodie-boy": hoodiePortrait,
  "ribbon-girl": ribbonPortrait,
  "tie-boy": tiePortrait,
  "silver-haired-girl": silverPortrait,
};

const CAPABILITIES = [
  {
    id: "study" as const,
    tone: "blue",
    title: "Study Hub",
    description: desktop
      ? "Bring a PDF or lesson, sketch on the board, and talk with your tutor."
      : "Import a document, search passages, and build whiteboard study notes.",
  },
  {
    id: "learn" as const,
    tone: "sage",
    title: "Learn a language",
    description: "Practise speaking, vocabulary, and live roleplay with a teacher.",
  },
  {
    id: "studio" as const,
    tone: "amber",
    title: "NewQ Studio",
    description: "Turn a spoken idea into a polished, exportable document draft.",
  },
  {
    id: "ask" as const,
    tone: "lavender",
    title: "Ask NewQ",
    description: desktop
      ? "Get help with tasks on your PC, workflows, or quick answers."
      : "Find a NewQ activity or jump to any website quickly.",
  },
] as const;

function CapabilityIcon({ id }: { id: (typeof CAPABILITIES)[number]["id"] }) {
  switch (id) {
    case "study":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="14" height="10" rx="2" /><path d="M7 17h6M10 14v3" /></svg>;
    case "learn":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="6.5" /><path d="M3.8 10h12.4M10 3.5a9.5 9.5 0 0 1 0 13M10 3.5a9.5 9.5 0 0 0 0 13" /></svg>;
    case "studio":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 3.5h7l3.5 3.5V16.5H5v-13z" /><path d="M8 10h4M8 13h4" /></svg>;
    case "ask":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 14V9.5M8.2 14V6M11.8 14V10.5M15.5 14V7.5" /></svg>;
  }
}

export function HomePage({ prefs, set, go, onLaunchPrompt }: PageProps & {
  go: Go;
  onLaunchPrompt?: (prompt: string, target: "ask" | "study") => void;
}) {
  const [env, setEnv] = useState<EnvStatus | null>(null);
  const [sc, setSc] = useState<ShortcutStatus | null>(null);
  const [model, setModel] = useState<ModelState>(whisper.state);
  const [cached, setCached] = useState<boolean | null>(null);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const practice = useRef<HTMLTextAreaElement>(null);

  const openPractice = () => {
    if (!desktop) { go("record-dictation"); return; }
    setPracticeOpen(true);
    requestAnimationFrame(() => practice.current?.focus());
  };

  useEffect(() => { void desktop?.envStatus().then(setEnv).catch(() => setEnv(null)); }, []);
  useEffect(() => {
    if (!desktop) return;
    const bridge = desktop;
    let alive = true;
    const poll = () => { void bridge.shortcutStatus("dictate").then((s) => { if (alive) setSc(s); }); };
    poll();
    const t = setInterval(poll, 2500);
    return () => { alive = false; clearInterval(t); };
  }, [prefs.shortcut, prefs.activationMode]);
  useEffect(() => whisper.subscribe(() => setModel(whisper.state)), []);
  useEffect(() => { void whisper.isCached().then(setCached); }, [model]);

  const cloud = prefs.speechEngine === "cloud";
  const cloudReady = cloud && !!env?.ai.keys.groq;
  const speechReady = cloudReady || model === "ready" || cached === true;
  const shortcutOk = !!sc?.ok;
  const ready = desktop ? (speechReady && shortcutOk) : true;
  const hold = prefs.activationMode === "hold";
  const character = prefs.character;

  const steps = [
    { ok: speechReady, title: "Speech model", text: speechReady ? (cloudReady ? "Cloud speech is active" : "Speech model on this PC") : "Download the speech model once", to: "voice" as const },
    { ok: shortcutOk, title: "Shortcut", text: sc ? (sc.ok ? "Ready to use" : sc.reason ?? "Not active") : "Checking…", to: "shortcut" as const },
  ];

  function submitHeroPrompt() {
    const trimmed = prompt.trim();
    if (!trimmed) { go("ask"); return; }
    if (onLaunchPrompt) onLaunchPrompt(trimmed, "ask");
    else go("ask");
  }

  return (
    <div className="home-canvas">
      <div className="home-topbar">
        <button
          type="button"
          className="home-status-pill"
          data-ready={ready}
          onClick={openPractice}
          title={desktop ? "Open dictation readiness & practice" : "Browser mode ready"}
        >
          <span className="home-status-dot" aria-hidden="true" />
          <span>{desktop ? (ready ? "Running" : "Setup needed") : "Browser ready"}</span>
        </button>
      </div>

      <section className="home-center" aria-labelledby="landing-title">
        <div className="home-mascot" data-motion={character.animation} aria-hidden="true">
          {character.enabled ? (
            <img src={portraits[character.chibi]} alt="" draggable={false} />
          ) : (
            <span className="home-mascot-emblem">N</span>
          )}
        </div>

        <h1 id="landing-title" className="home-headline">Speak, study, starting now</h1>

        {desktop ? (
          <form
            className="home-composer"
            onSubmit={(event) => {
              event.preventDefault();
              submitHeroPrompt();
            }}
          >
            <label htmlFor="home-hero-prompt" className="sr-only">Type what you want to achieve</label>
            <textarea
              id="home-hero-prompt"
              rows={3}
              maxLength={500}
              value={prompt}
              placeholder="Type anything you want to ask, study, or achieve here.."
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                event.preventDefault();
                submitHeroPrompt();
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
              </div>
              <button type="submit" className="home-send-btn" aria-label="Start task" data-active={!!prompt.trim()}>
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3.5 10l12-6-3.5 12-2.5-4.5L3.5 10z" />
                </svg>
              </button>
            </div>
          </form>
        ) : (
          <HomeGuide go={go} openPractice={openPractice} onLaunchPrompt={onLaunchPrompt} />
        )}

        <section className="home-cards-wrap" aria-label="NewQ capabilities">
          <div className="home-cards-grid">
            {CAPABILITIES.map(({ id, tone, title, description }) => (
              <button key={id} type="button" className={`home-cap-card tone-${tone}`} onClick={() => go(id)}>
                <span className="home-cap-icon"><CapabilityIcon id={id} /></span>
                <strong>{title}</strong>
                <span>{description}</span>
              </button>
            ))}
          </div>

          {desktop && (
            <div className="home-cards-footer">
              <button type="button" className="home-change-pill" aria-expanded={practiceOpen} onClick={() => setPracticeOpen((v) => !v)}>
                <span aria-hidden="true">⇄</span> {practiceOpen ? "Hide dictation setup" : "Dictation setup & practice"}
              </button>
            </div>
          )}
        </section>

        {desktop && practiceOpen && (
          <section className="home-practice-card" aria-label="Dictation setup and practice">
            <div className="landing-practice">
              <div className="landing-practice-copy">
                <p>Click where you want to write, then {hold ? "hold" : "press"} <span className="landing-keys">{keys(prefs.shortcut)}</span>, speak{hold ? " and let go" : ", then press again"}.</p>
                <div className="landing-readiness" aria-label="Dictation setup">
                  {steps.map(({ ok, title, text, to }) => (
                    <button key={title} className="landing-check" type="button" data-ready={ok} onClick={() => go(to)}>
                      <span aria-hidden="true">{ok ? "✓" : "!"}</span>
                      <strong>{title}</strong>
                      <small>{text}</small>
                    </button>
                  ))}
                </div>
              </div>
              <div className="landing-practice-input">
                <p className="landing-status" data-ready={ready}><span aria-hidden="true" />{ready ? "Ready to dictate" : "Set up dictation"}</p>
                <label className="landing-lang">
                  <span>Dictation language</span>
                  <select value={prefs.speechLanguage} onChange={(e) => set({ speechLanguage: e.target.value })}>
                    <option value="auto">Detect automatically</option>
                    <optgroup label="Indian languages">
                      {LANGUAGES.filter((l) => l.group === "India").map((l) => <option key={l.code} value={l.code}>{languageLabel(l)}</option>)}
                    </optgroup>
                    <optgroup label="Other languages">
                      {LANGUAGES.filter((l) => l.group === "World").map((l) => <option key={l.code} value={l.code}>{languageLabel(l)}</option>)}
                    </optgroup>
                  </select>
                </label>
                <textarea ref={practice} rows={4} placeholder={hold ? "Hold your shortcut and say a few words." : "Press your shortcut to start, then speak."} aria-label="Try dictation here" />
              </div>
            </div>
          </section>
        )}
      </section>

      <footer className="home-legal-footer">
        NewQ keeps local dictation on your PC. Verify AI-generated content.
      </footer>
    </div>
  );
}
