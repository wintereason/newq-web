/** What the .env file contains, as booleans only. Secret values never reach the UI. */
export interface ManagedAIStatus { available: boolean; enabled: boolean; test: boolean }

export interface EnvStatus {
  fileFound: boolean;
  files: string[];
  ai: {
    enabled: boolean;
    provider: "gemini" | "groq" | "openrouter" | "ollama";
    managed?: ManagedAIStatus;
    ready: boolean;
    /** may screen text be sent to a cloud provider? (off unless the user turned it on) */
    screenContext: boolean;
    /** AI requests sent today, and the daily limit that keeps Momo inside the free tier */
    requestsToday: number;
    limitPerDay: number;
    keys: { gemini: boolean; groq: boolean; openrouter: boolean; ollama: boolean };
  };
  /** is the optional diagnostic log switched on? (it holds only event codes and numbers: never text, titles, paths or keys) */
  logging?: { enabled: boolean };
  speech: { hfToken: boolean; /** is an online-voice key saved? (only yes/no is ever shown) */ onlineVoiceKey: boolean; avatarVoices?: Record<"dark" | "bob" | "drawn", boolean> };
  /** where keys are kept: "windows" = encrypted by Windows for this user, "unavailable" = Windows encryption is missing (new keys are refused). `plaintext` = file names that still hold a key in the clear (names only, never a value). */
  keyStorage?: { storage: "windows" | "unavailable"; imported: number; plaintext: string[] };
  problems: string[];
}

/** "dictate" = speak and Momo writes it; "agent" = speak a goal and Momo does it */
export type ShortcutRole = "dictate" | "agent";
export interface ShortcutStatus { ok: boolean; reason?: string; note?: string }

/** The answer to one dictation (see the `momo:dictate` handler in electron/main.cjs). */
export interface DictateAnswer {
  ok: boolean;
  reason?: string;
  text?: string;
  polished?: boolean;
  source?: string;
  note?: string;
  inserted?: boolean;
  copied?: boolean;
  blocked?: "password" | "keys_held" | "empty" | "target_lost" | "not_confirmed" | "no_field" | "expired";
  /** the text was pasted into a verified field; did we see it arrive? */
  verified?: "confirmed" | "unconfirmed" | "overwritten" | "unreadable";
  /** the name of the field it went into */
  field?: string;
  /** a selection was in the way: the text was added after it instead of replacing it */
  collapsedSelection?: boolean;
  /** Momo needs the user: pick one of the listed fields, or click inside one */
  needs?: "choose" | "click";
  options?: { id: number; label: string; detail?: string }[];
  cancelled?: boolean;
}

/** The Language Teacher's answer: one line of the roleplay, or an honest reason it could not answer. */
export type LanguageConverseAnswer =
  | { ok: true; reply: { reply: string; translation?: string; romanization?: string; objective?: string; kind?: "question" | "follow-up" | "reaction" | "closing"; end?: boolean }; source: string; cloud: boolean }
  | { ok: false; message: string; retryable: boolean };

/** The classroom teacher's answer to a question the authored course could not answer. */
export type LanguageAskAnswer =
  | { ok: true; answer: { answer: string; example?: { text: string; roman?: string; meaning: string } }; source: string; cloud: boolean }
  | { ok: false; message: string; retryable: boolean };

export type StudioComposeAnswer =
  | { ok: true; text: string; polished: boolean; source?: string; note?: string }
  | { ok: false; reason: string };

type TaskContextSource = { text: string } | { windowId: string } | { regionId: string };
export interface PendingTaskContext { taskId: string; requestId: string; route: "typed" | "voice" }
export type TaskContextRequest =
  | { kind: "status" | "pause" | "clear" | "windows" | "file" | "cancel-cloud-review" | "cancel-region" | "cancel-pending-attachment" }
  | { kind: "region"; windowId: string }
  | ({ kind: "arm"; route: "typed" | "voice" } & TaskContextSource)
  | ({ kind: "review-cloud"; question: string } & TaskContextSource)
  | ({ kind: "attach-pending" } & PendingTaskContext & TaskContextSource)
  | ({ kind: "continue-pending"; ticket: number } & PendingTaskContext)
  | ({ kind: "discard-pending" } & PendingTaskContext)
  | { kind: "approve-cloud"; ticket: number }
  | { kind: "ask"; question: string };

export interface TaskContextWindow { id: string; label: string; application: string }
export interface TaskContextReview {
  ticket: number;
  question: string;
  excerpt: string;
  recipient: { provider: "gemini" | "groq"; label: string; model: string };
}
export type TaskContextResult =
  | { ok: true; typed?: boolean; voice?: boolean; answer?: string; windows?: TaskContextWindow[]; excerpt?: { text: string; label: string }; review?: TaskContextReview; regionId?: string; pending?: PendingTaskContext; pendingArmed?: boolean; ticket?: number }
  | { ok: false; message: string };

export interface TaskContextState {
  typed: boolean;
  voice: boolean;
  working?: boolean;
  answer?: string;
  message?: string;
  reset?: "pause" | "clear";
  pending?: PendingTaskContext;
  pendingArmed?: boolean;
}

/** Bridge exposed by the Electron preload. Absent when running in a plain browser. */
export interface MomoDesktop {
  workflows(request: import("./workflows/contracts").WorkflowRequest): Promise<import("./workflows/contracts").WorkflowReply>;
  taskContext(request: TaskContextRequest): Promise<TaskContextResult>;
  onTaskContext(cb: (state: TaskContextState) => void): () => void;
  study(request: import("./study/contracts").StudyRequest): Promise<import("./study/contracts").StudyResult>;
  setShortcut(role: ShortcutRole, chord: string, mode: "hold" | "toggle"): Promise<ShortcutStatus>;
  shortcutStatus(role: ShortcutRole): Promise<ShortcutStatus | null>;
  onShortcut(cb: (m: { role: ShortcutRole; kind: "press" | "release" }) => void): () => void;
  /** the bar is click-through, except while it shows a question or a yes/no card */
  barInteractive(on: boolean): void;
  /** resize the bar window for the compact face or the expanded character (it stays transparent and click-through) */
  setBarLayout(view: "compact" | "expanded"): void;
  /** where the bar's buttons and cards are, so only those take the mouse */
  setBarHitRects(rects: { x: number; y: number; w: number; h: number }[]): void;
  /** the Language Teacher plays the other role of a roleplay interview: one validated line per call */
  languageConverse(req: unknown): Promise<LanguageConverseAnswer>;
  languageAsk(req: unknown): Promise<LanguageAskAnswer>;
  /** the learner's progress as short text (memory only), so the orchestrator can answer progress questions */
  setLanguageSummary(text: string): void;
  openSettings(): void;
  /** open Momo Studio: live transcript and generated content */
  openStudio(): void;
  /** save Studio content to a file chosen by the user (local only) */
  studioSave(request: import("./studio/export").StudioExportRequest): Promise<{ ok: boolean; path?: string; reason?: string; cancelled?: boolean }>;
  /** generate or refine Studio content from the current transcript */
  studioCompose(req: { transcript: string; contentType: string; mode: "update" | "refine"; draft?: string; customInstruction?: string; targetLanguage?: string; continuation?: boolean }): Promise<StudioComposeAnswer>;
  quit(): void;
  /** the user started speaking: check in the background whether the focused field is a password box */
  dictationBegin(): void;
  dictate(text: string, style: "off" | "light" | "polish", mode: "type" | "copy", restoreClipboard: boolean): Promise<DictateAnswer>;
  /** dictation asked which field to use / for a click: the answers */
  dictationPick(id: number): Promise<DictateAnswer>;
  dictationWaitClick(): Promise<DictateAnswer>;
  dictationCancel(): void;
  submitTranscript(sessionId: string, text: string): Promise<{ accepted: boolean; budget?: WorkBudgetSnapshot; workflowIds?: string[]; message?: string }>;
  workBudget(): Promise<WorkBudgetSnapshot | null>;
  onWorkBudget(cb: (budget: WorkBudgetSnapshot) => void): () => void;
  cancelTask(): void;
  micAcquire(liveId?: number): Promise<number | null>;
  micRelease(lease: number): void;
  liveAssistStart(): Promise<number | { budget: WorkBudgetSnapshot } | null>;
  liveAssistStop(id: number): void;
  liveAssistOnset(id: number, turn: number): void;
  liveAssistPhrase(id: number, turn: number, text: string, prompt?: { taskId: string; text: string }): Promise<string | { receipt: string } | { update: string } | { budget: WorkBudgetSnapshot } | null>;
  onLiveAssistStopped(cb: (id: number) => void): () => void;
  wipeData(): Promise<{ ok: boolean }>;
  logClear(): Promise<{ ok: boolean }>;
  installTeacherVoice(lang: import("./learning/content").LangId): Promise<"installed" | "restart" | "cancelled" | "busy" | "failed" | "unavailable">;
  envStatus(): Promise<EnvStatus | null>;
  managedAIStatus?(): Promise<ManagedAIStatus | null>;
  onManagedAIChanged?(callback: (status: ManagedAIStatus) => void): () => void;
  setManagedAI?(enabled: boolean): Promise<{ ok: boolean; status?: ManagedAIStatus }>;
  /** write-only: save keys/settings typed by the user into Momo's .env; values are never returned */
  envSave(updates: Record<string, string>): Promise<{ ok: boolean; problems: string[]; status: EnvStatus | null }>;
  respondConfirmation(taskId: string, approved: boolean): void;
  setPolicy(policy: { confirmReversible: boolean; confirmScreenRead: boolean }): void;
  /** Speech recognition on this PC (native Whisper in the shell). */
  sttStatus(): Promise<{ cached: boolean; state: "idle" | "loading" | "ready" | "error"; lastError: string } | null>;
  sttLoad(onProgress?: (p: { percent: number; loadedMB: number; totalMB: number }) => void): Promise<{ ok: boolean; error?: string }>;
  sttTranscribe(audio: Float32Array, language: string, engine?: "local" | "cloud", live?: { id: number; turn: number }): Promise<{ ok: boolean; text?: string; reason?: string; engine?: "local" | "cloud"; note?: string }>;
  /** online voice (optional): text and a voice id -> mp3 audio, or the reason it could not be used */
  ttsOnline(text: string, voiceId: string, language?: string, speed?: number): Promise<{ ok: true; audio: Uint8Array } | { ok: false; reason: string }>;
  /** let Momo use the real mouse and keyboard to act like a person (it stops the moment you touch the mouse or press Esc) */
  setHumanInput(on: boolean): void;
  /** start with Windows (stays in the tray) */
  getAutostart(): Promise<boolean>;
  setAutostart(on: boolean): Promise<boolean>;
  /** Raw runtime events: validate with parseRuntimeEvent before use. */
  onRuntimeEvent(cb: (event: unknown) => void): () => void;
}
export interface WorkBudgetSnapshot {
  status: "ready" | "working" | "recharging" | "daily" | "unavailable";
  chargeMs: number;
  usedMs: number;
  dailyMs: number;
  retryAfterMs: number | null;
  epoch: number;
}

declare global {
  interface Window { momoDesktop?: MomoDesktop }
}
export const desktop: MomoDesktop | null = null;
