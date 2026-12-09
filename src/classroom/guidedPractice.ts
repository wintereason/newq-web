import type { RepeatResult } from "./repeat";
import type { Step, Utterance } from "./script";

export interface LessonCursor { step: number; line: number }
export interface Exercise { model: Utterance; at?: LessonCursor; retried?: boolean }
export interface PracticeTurn {
  kind: "practice";
  lines: { utterance: Utterance; step?: number }[];
  exercise?: Exercise;
  finished?: boolean;
}

const say = (id: string, text: string): Utterance => ({ id, text, voice: "native" });

export function modelExercise(exercise: Exercise): PracticeTurn {
  const model = exercise.model;
  return {
    kind: "practice",
    lines: [
      ...(exercise.retried ? [{ utterance: say("practice:retry", "Let’s try that again. Listen, then repeat.") }] : []),
      { utterance: model, step: exercise.at?.step },
      { utterance: { ...say("practice:your-turn", "Your turn. Say it now."), exampleOf: model.exampleOf }, step: exercise.at?.step },
    ],
    exercise,
  };
}

export function guideFrom(steps: readonly Step[], at: LessonCursor): PracticeTurn {
  const lines: PracticeTurn["lines"] = [];
  for (let step = at.step; step < steps.length; step++) {
    for (let line = step === at.step ? at.line : 0; line < steps[step].say.length; line++) {
      const utterance = steps[step].say[line];
      if (utterance.voice === "target") {
        const prompt = modelExercise({ model: utterance, at: { step, line } });
        return { ...prompt, lines: [...lines, ...prompt.lines] };
      }
      lines.push({ utterance, step });
    }
  }
  return { kind: "practice", lines, finished: true };
}

const feedback = {
  match: "Yes, I heard the right words.",
  unconfirmed: "I could not confirm that phrase. Let's move on.",
  skip: "Let's move on.",
};

export function advancePractice(steps: readonly Step[], exercise: Exercise, outcome: keyof typeof feedback): PracticeTurn {
  const at = exercise.at;
  const next = at ? guideFrom(steps, { step: at.step, line: at.line + 1 }) : { kind: "practice" as const, lines: [] };
  return { ...next, lines: [{ utterance: say(`practice:${outcome}`, feedback[outcome]) }, ...next.lines] };
}

export function respondToRepeat(steps: readonly Step[], exercise: Exercise, result: RepeatResult): PracticeTurn {
  if (result.matched) return advancePractice(steps, exercise, "match");
  if (exercise.retried) return advancePractice(steps, exercise, "unconfirmed");
  return modelExercise({ ...exercise, retried: true });
}
