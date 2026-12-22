import type { QuizRound } from './types';
import { QUIZ } from './quizQuestions';

type Rng = () => number;
interface Ans { player_id: string; round: number; value: string }

export const QUIZ_LENGTH = 8;
export const QUIZ_PRIZE = 5;

/** Picks 8 distinct question ids; the first question plays in `firstRound`. */
export function initQuiz(rng: Rng = Math.random, firstRound = 1): QuizRound {
  const ids = QUIZ.map((_, i) => i);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return { kind: 'quiz', qIndex: 0, questionIds: ids.slice(0, QUIZ_LENGTH), rounds: [firstRound], reveal: false };
}

export function isOption(v: string): boolean {
  return v === '0' || v === '1' || v === '2' || v === '3';
}

/** Points per player: one for each question round where the answer equals the correct option. */
export function quizScores(
  questionRounds: number[],
  answers: Ans[],
  questionIds: number[],
  picks?: Record<string, string>[],
): Record<string, number> {
  const scores: Record<string, number> = {};
  questionRounds.forEach((round, i) => {
    const q = QUIZ[questionIds[i]];
    if (!q) return;
    const locked = picks?.[i];
    const rows = locked ? Object.entries(locked).map(([player_id, value]) => ({ player_id, round, value })) : answers;
    for (const a of rows) {
      if (a.round === round && a.value === String(q.correct)) scores[a.player_id] = (scores[a.player_id] ?? 0) + 1;
    }
  });
  return scores;
}

/** Ids with the highest score (>0). */
export function topScorers(scores: Record<string, number>, presentIds: string[]): string[] {
  const entries = presentIds.map((id) => [id, scores[id] ?? 0] as const);
  const max = Math.max(0, ...entries.map(([, n]) => n));
  return max === 0 ? [] : entries.filter(([, n]) => n === max).map(([id]) => id);
}

/** Players who drink for a question: wrong or no answer. */
export function quizDrinkers(correct: number, round: number, answers: Ans[], presentIds: string[]): string[] {
  return presentIds.filter((id) => answers.find((a) => a.round === round && a.player_id === id)?.value !== String(correct));
}

/** Host "Næste spørgsmål": new round for the next question, or summary (qIndex = length) after the last. */
export function nextQuiz(g: QuizRound, stateRound: number): { game: QuizRound; round: number } {
  // The result screen gets its own round too: the "Klar ✓" taps from the last answer must not skip it.
  if (g.qIndex + 1 >= g.questionIds.length) return { game: { ...g, qIndex: g.questionIds.length }, round: stateRound + 1 };
  return { game: { ...g, qIndex: g.qIndex + 1, reveal: false, rounds: [...g.rounds, stateRound + 1] }, round: stateRound + 1 };
}
