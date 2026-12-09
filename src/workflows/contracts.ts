import { z } from "zod";

const label = z.string().trim().min(1).max(120);
const revision = z.number().int().min(1).max(1_000_000_000);
const toggleState = z.enum(["on", "off"]);
const appIdentity = z.object({ image: z.string().min(1).max(500), label }).strict();

export const workflowToggleSchema = z.object({
  kind: z.literal("toggle"),
  automationId: z.string().min(1).max(150),
  controlType: z.enum(["CheckBox", "Button"]),
  label,
  before: toggleState,
  after: toggleState,
}).strict().refine((step) => step.before !== step.after);

export const workflowTextSchema = z.object({
  kind: z.literal("text"),
  automationId: z.string().min(1).max(150),
  controlType: z.literal("Edit"),
  label,
  inputLabel: label,
}).strict();

export const workflowInputsSchema = z.array(z.object({
  index: z.number().int().min(0).max(19),
  value: z.string().min(1).max(500).regex(/^[^\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+$/u),
  replace: z.boolean(),
}).strict()).max(20).refine((inputs) => new Set(inputs.map(({ index }) => index)).size === inputs.length);

export const workflowRunSchema = z.object({
  status: z.enum(["verified", "stopped", "uncertain"]),
  verified: z.number().int().min(0).max(20),
  at: z.string().datetime(),
}).strict();

export const workflowDefinitionSchema = z.object({
  id: z.string().uuid(),
  revision,
  name: label,
  description: z.string().trim().max(400),
  application: appIdentity,
  steps: z.array(z.union([workflowToggleSchema, workflowTextSchema])).min(1).max(20),
  lastRun: workflowRunSchema.optional(),
}).strict();

export const workflowSaveSchema = z.object({
  id: z.string().uuid().optional(),
  revision: revision.optional(),
  name: label,
  description: z.string().trim().max(400),
  stepIndices: z.array(z.number().int().min(0).max(19)).min(1).max(20),
  inputLabels: z.array(z.object({ index: z.number().int().min(0).max(19), label }).strict()).max(20).optional(),
}).strict().refine((draft) => {
  const inputLabels = draft.inputLabels ?? [];
  return Boolean(draft.id) === Boolean(draft.revision) && new Set(draft.stepIndices).size === draft.stepIndices.length &&
    new Set(inputLabels.map(({ index }) => index)).size === inputLabels.length && inputLabels.every(({ index }) => draft.stepIndices.includes(index));
});

export const workflowStoreSchema = z.object({ version: z.literal(1), workflows: z.array(workflowDefinitionSchema).max(100) }).strict()
  .refine((data) => new Set(data.workflows.map((workflow) => workflow.id)).size === data.workflows.length);

export type WorkflowToggle = z.infer<typeof workflowToggleSchema>;
export type WorkflowDefinition = z.infer<typeof workflowDefinitionSchema>;
export type WorkflowStep = WorkflowDefinition["steps"][number];
export type WorkflowInput = z.infer<typeof workflowInputsSchema>[number];
export type WorkflowSummary = Omit<WorkflowDefinition, "application"> & { application: { label: string } };
export type WorkflowSave = z.infer<typeof workflowSaveSchema>;
export type WorkflowRun = z.infer<typeof workflowRunSchema>;

export interface WorkflowDraft { app: string; teaching: boolean; steps: WorkflowStep[]; gaps: number }
export interface WorkflowWindow { id: string; label: string; application: string }
export interface WorkflowControl { id: string; label: string }
export interface WorkflowReview { ticket: string; workflow: WorkflowSummary; windowLabel: string }

export type WorkflowRequest =
  | { kind: "list" | "windows" | "controls" | "input-fields" | "stop-teaching" | "discard-draft" | "cancel-run" | "cancel-capture" }
  | { kind: "teach"; windowId: string }
  | { kind: "capture"; controlId: string }
  | { kind: "add-input"; controlId: string; inputLabel: string }
  | { kind: "save"; draft: WorkflowSave }
  | { kind: "remove"; id: string; revision: number }
  | { kind: "prepare"; id: string; revision: number; windowId: string }
  | { kind: "run"; ticket: string; inputs?: WorkflowInput[] };

export type WorkflowReply =
  | { ok: true; workflows?: WorkflowSummary[]; draft?: WorkflowDraft; windows?: WorkflowWindow[]; controls?: WorkflowControl[]; review?: WorkflowReview; run?: WorkflowRun; message?: string }
  | { ok: false; message: string };
