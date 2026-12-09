import type { Chibi } from "../character/config";

export type Mode = "resource" | "topic" | "notes";
export type Material = "summary" | "study guide" | "flashcards" | "quiz" | "draft";
export type ExportFormat = "md" | "txt" | "pdf" | "docx" | "pptx";
export interface Source { id: string; anchor: string }
export interface VoiceTarget { id: string; count: number }
export interface StudyChart {
  kind: "bar" | "line";
  xLabel: string;
  yLabel: string;
  data: { label: string; value: number }[];
}
export interface Step {
  title: string;
  text: string;
  sources: string[];
  voiceTarget?: VoiceTarget;
  shapes: { kind: "text" | "box" | "arrow" | "line" | "highlight" | "circle"; label: string; points?: [number, number, number, number] }[];
  chart?: StudyChart;
}
export type TutorBoard = Step & { next?: string };
export type StudyRequest =
  | { op: "open"; token: string; firstPage: number; pageCount: number }
  | { op: "cancelOpen"; token: string }
  | { op: "start"; mode: Exclude<Mode, "resource">; token: string }
  | ({ id: string } & (
    | { op: "close" | "capabilities" | "revoke" | "cancelAnswer" }
    | { op: "grant"; version: string }
    | { op: "voiceGrant"; avatar: Chibi }
    | { op: "voiceRevoke" }
    | { op: "voiceStop"; requestId: string }
    | { op: "speak"; target: string; requestId: string; part: number }
    | { op: "preview"; chunk: string }
    | { op: "notes"; text: string }
    | { op: "export"; text: string; format?: ExportFormat }
    | { op: "exportNotes"; format: "pdf" | "md"; step?: number }
    | { op: "ask"; language: string; text: string; selected?: string[] }
    | { op: "noteChat"; language: string; text: string; notes: string }
    | { op: "board"; language: string; text: string }
    | { op: "generate"; language: string; kind: Material | "note quest"; selected?: string[] }
  ));
export type StudyResult =
  | { ok: false; reason: string; code?: "auth" }
  | { ok: true; id?: string; mode?: Mode; name?: string; format?: string; skippedPages?: number[]; chunks?: Source[]; sources?: string[];
      text?: string; resourceText?: string; background?: string; steps?: Step[]; board?: TutorBoard; providers?: string[]; provider?: string;
      cloud?: boolean; version?: string; granted?: boolean; voiceTarget?: VoiceTarget; audio?: Uint8Array };
