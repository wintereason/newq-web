import { useEffect, useRef, useState } from "react";
import hoodiePortrait from "../../assets/home-portraits/hoodie-boy.webp";
import ribbonPortrait from "../../assets/home-portraits/ribbon-girl.webp";
import tiePortrait from "../../assets/home-portraits/tie-boy.webp";
import silverPortrait from "../../assets/home-portraits/silver-haired-girl.webp";
import { desktop } from "../desktop";
import { loadPrefs, savePrefs, PREFS_KEY, type Prefs } from "../state/settings";
import { HomePage } from "./pages/HomePage";
import { DictationPage } from "./pages/DictationPage";
import { VoicePage } from "./pages/VoicePage";
import { ShortcutPage } from "./pages/ShortcutPage";
import { AskPage } from "./pages/AskPage";
import { WorkflowsPage } from "./pages/WorkflowsPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { GeneralPage } from "./pages/GeneralPage";
import { CharacterPage } from "./pages/CharacterPage";
import { LearnPage } from "./pages/LearnPage";
import { StudioPage } from "./pages/StudioPage";
import { StudyHub } from "../study/StudyHub";
import { BrowserAsk } from "../web/BrowserAsk";
import { BrowserDictation } from "../web/BrowserDictation";
import { BrowserStudyHub } from "../web/BrowserStudyHub";
import { VOICE_ACTION_HASH } from "../web/VoiceActionLink";
import { VoiceConversation } from "../web/VoiceConversation";
import { ACTIVITIES as WEB_ACTIVITY_ACTIONS, resolveAskTask, type Activity, type AskAction } from "../web/browserActions";
import "../styles/settings.css";
import "../styles/site-home.css";
import "../styles/site-glass.css";
import "../web/web.css";
import "../styles/workspace-pages.css";

export interface PageProps {
  prefs: Prefs;
  set(patch: Partial<Prefs>): void;
}

const PORTRAITS = {
  "hoodie-boy": hoodiePortrait,
  "ribbon-girl": ribbonPortrait,
  "tie-boy": tiePortrait,
  "silver-haired-girl": silverPortrait,
} as const;

const CHARACTER_NAMES: Record<Prefs["character"]["chibi"], string> = {
  "hoodie-boy": "Hoodie Boy",
  "ribbon-girl": "Ribbon Girl",
  "tie-boy": "Tie Boy",
  "silver-haired-girl": "Silver Girl",
};

const PAGES = [
  { id: "home", label: "Home", group: "Activities" },
  { id: "study", label: "Study Hub", group: "Activities" },
  { id: "ask", label: "Ask NewQ", group: "Activities" },
  { id: "learn", label: "Learn a language", group: "Activities" },
  { id: "studio", label: "NewQ Studio", group: "Activities" },
  { id: "record-dictation", label: "Dictation", group: "Activities" },
  { id: "workflows", label: "Workflows", group: "Activities" },
  { id: "voice", label: "Language & voice", group: "Dictation" },
  { id: "dictation", label: "Writing style", group: "Dictation" },
  { id: "shortcut", label: "Shortcut", group: "Dictation" },
  { id: "character", label: "Character", group: "App" },
  { id: "general", label: "General", group: "App" },
  { id: "privacy", label: "Privacy & data", group: "App" },
] as const;
type PageId = (typeof PAGES)[number]["id"];

const ACTIVITIES = PAGES.filter(({ group, id }) => group === "Activities" &&
  (desktop ? id !== "record-dictation" : id !== "workflows"));
const SETTINGS = PAGES.filter(({ group, id }) => group !== "Activities" &&
  (desktop || (id !== "shortcut" && id !== "dictation" && id !== "general")));

function NavIcon({ id }: { id: PageId }) {
  switch (id) {
    case "home":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 9.5L10 4l6.5 5.5v6.5a1 1 0 0 1-1 1h-3.8v-4.5H8.3V17H4.5a1 1 0 0 1-1-1V9.5z" /></svg>;
    case "study":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="14" height="10" rx="2" /><path d="M7 17h6M10 14v3" /></svg>;
    case "ask":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h7A2.5 2.5 0 0 1 16 5.5v5a2.5 2.5 0 0 1-2.5 2.5H9l-3.8 3V13H6.5A2.5 2.5 0 0 1 4 10.5v-5z" /></svg>;
    case "learn":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="6.5" /><path d="M3.8 10h12.4M10 3.5a9.5 9.5 0 0 1 0 13M10 3.5a9.5 9.5 0 0 0 0 13" /></svg>;
    case "studio":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 14.5V16h1.5L14 7.5 12.5 6 4 14.5z" /><path d="M11.5 7l1.5 1.5" /></svg>;
    case "workflows":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="5" height="5" rx="1.2" /><rect x="11.5" y="11.5" width="5" height="5" rx="1.2" /><path d="M8.5 6h3a2 2 0 0 1 2 2v3.5" /></svg>;
    case "record-dictation":
    case "voice":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="7.5" y="3.5" width="5" height="8" rx="2.5" /><path d="M5 10a5 5 0 0 0 10 0M10 15v2.5" /></svg>;
    case "dictation":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h12M4 10h9M4 14h6" /></svg>;
    case "shortcut":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5.5" width="14" height="9" rx="2" /><path d="M6.5 9h1M10 9h1M13.5 9h0M7 12h6" /></svg>;
    case "character":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10" cy="7.5" r="3" /><path d="M4.5 16a5.5 5.5 0 0 1 11 0" /></svg>;
    case "general":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="2.6" /><path d="M10 3.5v2M10 14.5v2M3.5 10h2M14.5 10h2M5.4 5.4l1.4 1.4M13.2 13.2l1.4 1.4M14.6 5.4l-1.4 1.4M6.8 13.2l-1.4 1.4" /></svg>;
    case "privacy":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 3.5l5.5 2.2v4.6c0 3.2-2.3 5.4-5.5 6.3-3.2-.9-5.5-3.1-5.5-6.3V5.7L10 3.5z" /></svg>;
  }
}

/** NewQ's app window: collapsible warm sidebar + workspace pages. */
export default function SettingsApp() {
  const [voiceWindow] = useState(() => !desktop && window.location.hash === VOICE_ACTION_HASH);
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs(window.localStorage));
  const [page, setPage] = useState<PageId>(() => voiceWindow ? "ask" : "home");
  const [workflowMatches, setWorkflowMatches] = useState<string[]>();
  const [pendingAskPrompt, setPendingAskPrompt] = useState<string>();
  const [browserTask, setBrowserTask] = useState<{ steps: AskAction[]; next: number }>();
  const [pendingStudioNote, setPendingStudioNote] = useState<string>();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const main = useRef<HTMLElement>(null);

  function go(next: PageId) {
    setMobileMenuOpen(false);
    if (next === page) return;
    setPage(next);
    if (main.current) {
      main.current.scrollTop = 0;
      main.current.focus({ preventScroll: true });
    }
  }

  function launchPrompt(prompt: string, target: "ask" | "study") {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    if (!desktop && target === "ask") {
      const steps = resolveAskTask(trimmed);
      if (steps && steps.length > 1) { prepareBrowserTask(steps); return; }
      const action = steps?.[0];
      if (action?.type === "activity") { openBrowserActivity(action.id); return; }
      if (action?.type === "draft") { writeBrowserNote(action.text); return; }
      if (action?.type === "site") {
        window.open(action.href, "_blank", "noopener,noreferrer");
        return;
      }
    }
    if (target === "ask") setPendingAskPrompt(trimmed);
    go(target);
  }

  function openBrowserActivity(action: Activity) {
    go(action === "record" ? "studio" : action === "dictate" ? "record-dictation" : action);
  }

  function writeBrowserNote(text: string) {
    setPendingStudioNote(text);
    go("studio");
  }

  function prepareBrowserTask(steps: AskAction[]) {
    setBrowserTask({ steps, next: 0 });
    go("ask");
  }

  const nextStep = browserTask?.steps[browserTask.next];
  function advanceBrowserTask() {
    setBrowserTask((task) => task === browserTask && task ? { ...task, next: task.next + 1 } : task);
  }

  const set = (patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch }));
  useEffect(() => { savePrefs(window.localStorage, prefs); }, [prefs]);
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === PREFS_KEY) setPrefs(loadPrefs(window.localStorage)); };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);
  useEffect(() => { desktop?.setPolicy({ confirmReversible: false, confirmScreenRead: false }); }, []);
  useEffect(() => { if (voiceWindow) document.title = "Voice to Action · NewQ"; }, [voiceWindow]);

  return (
    <div className={`site-app glass-shell ${voiceWindow ? "voice-action-window" : ""} ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${mobileMenuOpen ? "mobile-nav-open" : ""}`}>
      {!voiceWindow && <aside className="app-sidebar" aria-label="NewQ navigation">
        <div className="sidebar-head">
          <button type="button" className="site-brand" aria-label="NewQ home" onClick={() => go("home")}>
            <span className="site-brand-mark" aria-hidden="true">N</span>
            {!sidebarCollapsed && <span className="site-brand-name">NewQ</span>}
          </button>
          <button
            type="button"
            className="sidebar-toggle"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!sidebarCollapsed}
            onClick={() => setSidebarCollapsed((c) => !c)}
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="14" height="12" rx="2.5" />
              <path d="M8.5 4v12" />
            </svg>
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="NewQ activities">
          {ACTIVITIES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className="sidebar-item"
              title={sidebarCollapsed ? label : undefined}
              aria-current={page === id ? "page" : undefined}
              onClick={() => go(id)}
            >
              <span className="sidebar-item-icon"><NavIcon id={id} /></span>
              {!sidebarCollapsed && <span className="sidebar-item-label">{label}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-divider" aria-hidden="true" />

        <div className="sidebar-settings-group">
          {!sidebarCollapsed && <p className="sidebar-section-label">Preferences</p>}
          <nav className="sidebar-nav" aria-label="NewQ settings">
            {SETTINGS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className="sidebar-item subtle"
                title={sidebarCollapsed ? label : undefined}
                aria-current={page === id ? "page" : undefined}
                onClick={() => go(id)}
              >
                <span className="sidebar-item-icon"><NavIcon id={id} /></span>
                {!sidebarCollapsed && <span className="sidebar-item-label">{label}</span>}
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <button type="button" className="sidebar-profile" onClick={() => go("character")} title="Character & appearance">
            <img src={PORTRAITS[prefs.character.chibi]} alt="" className="sidebar-avatar" draggable={false} />
            {!sidebarCollapsed && (
              <span className="sidebar-profile-meta">
                <strong>{CHARACTER_NAMES[prefs.character.chibi]}</strong>
                <small>{prefs.speechEngine === "cloud" ? "Cloud speech" : "Local Whisper"}</small>
              </span>
            )}
          </button>
          {desktop && !sidebarCollapsed && (
            <button type="button" className="sidebar-quit" onClick={() => desktop?.quit()}>
              Quit NewQ
            </button>
          )}
        </div>
      </aside>}

      {mobileMenuOpen && <button type="button" className="sidebar-backdrop" aria-label="Close navigation menu" onClick={() => setMobileMenuOpen(false)} />}

      <div className="app-main-wrap">
        {!voiceWindow && <div className="mobile-topbar">
          <button type="button" className="mobile-menu-btn" aria-label="Open navigation menu" onClick={() => setMobileMenuOpen(true)}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
            </svg>
            <span>NewQ</span>
          </button>
          <span className="mobile-page-name">{PAGES.find((p) => p.id === page)?.label}</span>
        </div>}

        <main
          ref={main}
          tabIndex={-1}
          className={page === "home" || page === "study" ? "content site-content" : "content site-content glass-workspace"}
          data-page={page}
        >
          {!voiceWindow && page !== "home" && page !== "study" && (
            <div className="workspace-avatar" aria-hidden="true">
              <img src={PORTRAITS[prefs.character.chibi]} alt="" draggable={false} />
            </div>
          )}
          {voiceWindow && page !== "ask" && <button className="voice-action-back" type="button" onClick={() => go("ask")}>Back to Voice to Action</button>}
          {!desktop && browserTask && <section className="panel web-tool web-task" aria-label="NewQ task steps">
            <h2>Task steps</h2>
            <ol>
              {browserTask.steps.map((step, index) => <li key={index} aria-current={index === browserTask.next ? "step" : undefined}>
                {step.type === "activity" ? WEB_ACTIVITY_ACTIONS.find(({ id }) => id === step.id)?.label : step.label}
                {index < browserTask.next && " · Handed off"}
              </li>)}
            </ol>
            <div className="web-tool-actions">
              {nextStep?.type === "site" && <a href={nextStep.href} target="_blank" rel="noopener noreferrer" onClick={advanceBrowserTask}>
                {nextStep.label}
              </a>}
              {nextStep?.type === "activity" && <button type="button" className="primary" onClick={() => {
                advanceBrowserTask();
                openBrowserActivity(nextStep.id);
              }}>{WEB_ACTIVITY_ACTIONS.find(({ id }) => id === nextStep.id)?.label}</button>}
              {nextStep?.type === "draft" && <button type="button" className="primary" onClick={() => {
                advanceBrowserTask();
                writeBrowserNote(nextStep.text);
              }}>{nextStep.label}</button>}
              <button type="button" onClick={() => setBrowserTask(undefined)}>{nextStep ? "Clear task" : "Done"}</button>
            </div>
          </section>}
          {page === "home" && <HomePage prefs={prefs} set={set} go={go} onLaunchPrompt={launchPrompt} />}
          {page === "learn" && <LearnPage prefs={prefs} set={set} />}
          {page === "record-dictation" && <BrowserDictation prefs={prefs} set={set} />}
          {page === "study" && (desktop ? (
            <StudyHub
              key={prefs.character.chibi}
              prefs={prefs}
              voiceEnabled={prefs.voiceOutput.enabled}
              voiceRate={prefs.voiceOutput.rate}
              onVoiceEnabled={(enabled) => set({ voiceOutput: { ...prefs.voiceOutput, enabled } })}
              learn={() => go("learn")}
              studio={() => desktop?.openStudio()}
            />
          ) : <BrowserStudyHub />)}
          {page === "studio" && <StudioPage pendingNote={pendingStudioNote} clearNote={() => setPendingStudioNote(undefined)} />}
          {page === "character" && <CharacterPage prefs={prefs} set={set} />}
          {page === "general" && <GeneralPage prefs={prefs} set={set} />}
          {page === "dictation" && <DictationPage prefs={prefs} set={set} />}
          {page === "voice" && <VoicePage prefs={prefs} set={set} />}
          {page === "shortcut" && <ShortcutPage prefs={prefs} set={set} />}
          {voiceWindow && <VoiceConversation active={page === "ask"} microphoneId={prefs.microphoneId}
            holdKey={prefs.voiceHoldKey} setHoldKey={(voiceHoldKey) => set({ voiceHoldKey })}
            open={openBrowserActivity} writeNote={writeBrowserNote} prepareTask={prepareBrowserTask} />}
          {!voiceWindow && page === "ask" && (desktop ? (
            <AskPage
              initialPrompt={pendingAskPrompt}
              clearInitialPrompt={() => setPendingAskPrompt(undefined)}
              reviewWorkflows={(ids) => { setWorkflowMatches(ids); go("workflows"); }}
            />
          ) : (
            <BrowserAsk
              microphoneId={prefs.microphoneId}
              initialPrompt={pendingAskPrompt}
              clearInitialPrompt={() => setPendingAskPrompt(undefined)}
              open={openBrowserActivity}
              writeNote={writeBrowserNote}
              prepareTask={prepareBrowserTask}
            />
          ))}
          {page === "workflows" && <WorkflowsPage requestedIds={workflowMatches} clearRequested={() => setWorkflowMatches(undefined)} openAsk={() => go("ask")} />}
          {page === "privacy" && <PrivacyPage prefs={prefs} set={set} />}
        </main>
      </div>
    </div>
  );
}
