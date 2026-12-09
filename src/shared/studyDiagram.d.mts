import type { Step, StudyChart } from "../src/study/contracts";

export function chartNeedsKey(data: StudyChart["data"]): boolean;
export function chartTick(value: number): string;

export function layoutStudyDiagram(shapes: Step["shapes"]): {
  width: number; top: number; height: number; fontSize: number; lineHeight: number; crowded: boolean;
  nodes: { kind: string; label: string; index: number; left: number; top: number; width: number; height: number; lines: string[] }[];
  links: { kind: string; label: string; from?: string; to?: string; points?: [number, number, number, number] }[];
};

/** A small 2D sketch from an explanation, for a step whose reply had no diagram. */
export function sketchFromText(explanation: string): Step["shapes"];
