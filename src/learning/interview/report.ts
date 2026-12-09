import type { InterviewSessionV1 } from "./contract";

/** Derive a local report from saved turns. Transcript evidence cannot grade pronunciation. */
export function interviewReport(session: InterviewSessionV1) {
  const answers = session.turns.filter(turn => turn.speaker === "user");
  const spoken = answers.filter(turn => turn.input?.mode === "spoken");
  const typed = answers.filter(turn => turn.input?.mode === "typed");
  const words = new Set(answers.flatMap(turn => turn.evidence?.usedVocabIds ?? []));
  return {
    answers: answers.length,
    spoken: spoken.length,
    typed: typed.length,
    corrected: spoken.filter(turn => turn.input?.transcript !== undefined && turn.input.transcript.replace(/\s+/g, " ").trim().slice(0, 1200) !== turn.text).length,
    vocabulary: words.size,
    remainingAnswers: Math.max(0, session.completion.minTurns - session.completion.userTurns),
  };
}
