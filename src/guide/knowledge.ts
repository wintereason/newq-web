/**
 * What the home guide knows about NewQ. One entry per page of the app plus a
 * few short facts. This is the only place the guide's NewQ knowledge lives:
 * keep every sentence true to the app as it is, and update it with the pages.
 */

export type GuidePageId =
  | "home"
  | "study"
  | "ask"
  | "learn"
  | "studio"
  | "record-dictation"
  | "workflows"
  | "voice"
  | "dictation"
  | "shortcut"
  | "character"
  | "general"
  | "privacy";

export interface GuidePage {
  id: GuidePageId;
  label: string;
  summary: string;
  steps: readonly string[];
  keywords: readonly string[];
  /** false when the website build has no such page (it is only in the Windows app) */
  webAvailable?: boolean;
}

export interface GuideFact {
  id: string;
  title: string;
  answer: string;
  keywords: readonly string[];
}

export const GUIDE_PAGES: readonly GuidePage[] = [
  {
    id: "home",
    label: "Home",
    summary: "Home is the starting point: type what you want to ask or achieve, jump to an activity, check readiness and practise dictation.",
    steps: [
      "Type in the big box and press Enter.",
      "Use Import file to bring a document to Study Hub.",
      "Use Try dictation to test your microphone and shortcut.",
      "Click a capability card to open that activity.",
    ],
    keywords: ["home", "start", "landing", "main page", "dashboard", "capabilities", "what can i do"],
  },
  {
    id: "study",
    label: "Study Hub",
    summary: "Study Hub is where you bring a document or lesson, search it, sketch on the whiteboard, and talk with a tutor.",
    steps: [
      "Open Study Hub from the sidebar.",
      "Import a PDF or text document.",
      "Search passages or ask questions about the material.",
      "Build whiteboard notes and export them when you are done.",
    ],
    keywords: ["study", "study hub", "pdf", "document", "whiteboard", "tutor", "notes", "import file", "read a book", "learn from a document"],
  },
  {
    id: "ask",
    label: "Ask NewQ",
    summary: "Ask NewQ takes a typed or spoken request: a question, a task on your PC, or a saved workflow by name.",
    steps: [
      "Open Ask NewQ.",
      "Type your question or goal, or use the Ask shortcut and speak.",
      "Add context if NewQ should use a window, file or screen region.",
      "Answer NewQ's question or confirm an action when it asks.",
    ],
    keywords: ["ask", "ask newq", "task on my pc", "control my pc", "open an app on my pc", "agent", "workflow", "context", "computer task"],
  },
  {
    id: "learn",
    label: "Learn a language",
    summary: "Learn a language practises writing systems, useful words and conversation with a teacher. Progress stays with your profile on this PC.",
    steps: [
      "Pick a language.",
      "Start a lesson or activity.",
      "Speak when the teacher asks you to.",
      "Check your progress and next step on the page.",
    ],
    keywords: ["learn", "language", "language teacher", "practice speaking", "vocabulary", "roleplay", "interview", "japanese", "korean", "french", "mandarin", "hindi", "spanish", "german"],
  },
  {
    id: "studio",
    label: "NewQ Studio",
    summary: "NewQ Studio turns a spoken idea into a polished draft you can edit and export.",
    steps: [
      "Open NewQ Studio.",
      "Start recording and speak your idea.",
      "Compose or refine the draft as you go.",
      "Export the draft as Markdown when it is ready.",
    ],
    keywords: ["studio", "newq studio", "draft", "document draft", "export a document", "meeting minutes"],
  },
  {
    id: "record-dictation",
    label: "Dictation practice",
    summary: "Dictation practice is a text area for trying your microphone and your Dictate shortcut.",
    steps: [
      "Open Dictation practice.",
      "Click the text area.",
      "Press your Dictate shortcut and speak.",
    ],
    keywords: ["dictation", "dictate", "practice", "microphone", "speech to text", "type with my voice", "voice typing"],
  },
  {
    id: "workflows",
    label: "Workflows",
    summary: "Workflows lists the tasks you saved and lets you review or run them again.",
    steps: [
      "Open Workflows.",
      "Pick a saved workflow.",
      "Review its steps before running it.",
      "In Ask NewQ you can also type a workflow's name to match it.",
    ],
    keywords: ["workflow", "saved task", "repeat a task", "automation", "record a task"],
    webAvailable: false,
  },
  {
    id: "voice",
    label: "Language & voice",
    summary: "Language & voice sets what you speak, how NewQ listens, the microphone, and NewQ's spoken replies.",
    steps: [
      "Choose the language you speak.",
      "Pick Cloud speech for accuracy (needs a Groq key and internet) or On this PC for privacy and offline use.",
      "Download the speech model once if you use the local engine.",
      "Test your microphone and set the reply voice.",
    ],
    keywords: ["voice", "language", "microphone", "speech model", "whisper", "cloud speech", "groq", "listen", "accent", "speak"],
  },
  {
    id: "dictation",
    label: "Writing style",
    summary: "Writing style decides how dictated text is cleaned up and delivered.",
    steps: [
      "Open Writing style.",
      "Choose how much polishing you want.",
      "Try a sentence with your Dictate shortcut.",
    ],
    keywords: ["writing style", "polish", "grammar", "punctuation", "dictation style", "clean up my text"],
    webAvailable: false,
  },
  {
    id: "shortcut",
    label: "Shortcuts",
    summary: "Shortcuts sets one shortcut for Dictate and another for Ask NewQ, each hold or toggle.",
    steps: [
      "Open Shortcuts.",
      "Click the shortcut field.",
      "Press the keys you want.",
      "Choose hold or toggle.",
    ],
    keywords: ["shortcut", "hotkey", "key combination", "hold", "toggle", "keyboard shortcut"],
    webAvailable: false,
  },
  {
    id: "character",
    label: "Character",
    summary: "Character changes how NewQ looks and sounds. Its skills, safety checks and permissions stay exactly the same.",
    steps: [
      "Open Character.",
      "Pick an appearance.",
      "Adjust the personality or animation.",
    ],
    keywords: ["character", "avatar", "appearance", "personality", "chibi", "animation", "avatar voice"],
  },
  {
    id: "general",
    label: "General",
    summary: "General covers NewQ AI, starting with Windows, real mouse and keyboard, and quitting NewQ.",
    steps: [
      "Open General.",
      "Turn NewQ AI on or manage it at the top.",
      "Enable Start with Windows if you want NewQ in the tray after sign-in.",
      "Enable Real mouse and keyboard only if you want NewQ to move the cursor and type during tasks.",
    ],
    keywords: ["general", "settings", "startup", "autostart", "start with windows", "real mouse", "keyboard", "quit", "newq ai", "managed ai"],
    webAvailable: false,
  },
  {
    id: "privacy",
    label: "Privacy & data",
    summary: "Privacy & data explains what NewQ keeps and sends, the optional diagnostic log, and how to delete your data.",
    steps: [
      "Open Privacy & data.",
      "Read what is kept: audio is never saved and there is no dictation history.",
      "Switch the diagnostic log on or off.",
      "Use Delete my data to remove saved settings and logs.",
    ],
    keywords: ["privacy", "privacy settings", "data", "delete my data", "diagnostic log", "history", "audio saved", "secrets", "keys", "is it private"],
  },
];

export const GUIDE_FACTS: readonly GuideFact[] = [
  {
    id: "what-is-newq",
    title: "What NewQ is",
    answer: "NewQ is a Windows voice assistant. It does dictation on your PC, runs Ask NewQ questions and PC tasks, and includes Study Hub, a language teacher and NewQ Studio. Parts of it also run in a browser.",
    keywords: ["what is newq", "what is this app", "what does newq do", "about newq", "about this project"],
  },
  {
    id: "audio",
    title: "Your audio",
    answer: "Your audio is never saved. By default it becomes text on this PC and is discarded. If you choose Cloud speech, each sentence's audio goes to Groq to be transcribed, and NewQ keeps nothing.",
    keywords: ["audio", "recording", "is my audio saved", "voice data", "does it record me"],
  },
  {
    id: "history",
    title: "What is stored",
    answer: "There is no history of what you dictated. NewQ saves only your settings, the daily AI request counter, language-learning progress, and (only if you switch it on) a small diagnostic log of event codes and numbers.",
    keywords: ["history", "stored", "saved", "does it remember", "transcript saved"],
  },
  {
    id: "offline",
    title: "Offline use",
    answer: "Speech on this PC works offline. Cloud speech, cloud AI and NewQ AI need internet. Ollama can run the AI locally on this PC.",
    keywords: ["offline", "without internet", "no internet", "local", "does it need internet"],
  },
  {
    id: "ai-providers",
    title: "AI providers",
    answer: "The AI can use Gemini, Groq, OpenRouter, or Ollama on this PC. Keys stay in the desktop shell, encrypted by Windows, and are never shown in the page.",
    keywords: ["ai provider", "gemini", "openrouter", "ollama", "api key", "which ai", "model"],
  },
  {
    id: "password",
    title: "Passwords",
    answer: "NewQ does not type into password boxes it can recognise in Windows apps. A password box inside a web page is not always visible to Windows, so don't dictate passwords or other secrets.",
    keywords: ["password", "passwords", "secret", "pin"],
  },
  {
    id: "web-version",
    title: "Browser version",
    answer: "Parts of NewQ run in a browser: Home, Study Hub, language learning, Studio and Dictation practice. Tasks on your PC need the Windows app.",
    keywords: ["web version", "browser version", "in the browser", "mac", "linux", "other platforms"],
  },
  {
    id: "languages",
    title: "Languages",
    answer: "NewQ can listen in many Indian and world languages, and the language teacher has courses such as French, Japanese, Korean and Mandarin. Pick your spoken language in Language & voice for the best accuracy.",
    keywords: ["which languages", "supported languages", "indian languages", "hindi", "tamil", "english"],
  },
];

export const GUIDE_PAGE_BY_ID: ReadonlyMap<GuidePageId, GuidePage> = new Map(GUIDE_PAGES.map((page) => [page.id, page]));

export const pageLabel = (id: GuidePageId): string => GUIDE_PAGE_BY_ID.get(id)?.label ?? id;
