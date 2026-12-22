import { describe, expect, it } from 'vitest';
import { initQuiz, nextQuiz, quizDrinkers, quizScores, topScorers } from './quiz';
import { QUIZ } from './quizQuestions';

describe('QUIZ', () => {
  it('has ≥30 valid entries', () => {
    expect(QUIZ.length).toBeGreaterThanOrEqual(30);
    for (const q of QUIZ) {
      expect(q.q.length).toBeGreaterThan(5);
      expect(new Set(q.options).size).toBe(4);
      expect([0, 1, 2, 3]).toContain(q.correct);
    }
    expect(new Set(QUIZ.map((q) => q.q)).size).toBe(QUIZ.length);
  });
});

describe('quiz logic', () => {
  it('initQuiz picks 8 distinct ids', () => {
    const g = initQuiz(Math.random, 7);
    expect(new Set(g.questionIds).size).toBe(8);
    expect(g.rounds).toEqual([7]);
  });
  it('quizScores counts right answers per round', () => {
    const ids = [0, 1];
    const c0 = QUIZ[0].correct, c1 = QUIZ[1].correct;
    const w1 = String((c1 + 1) % 4);
    const answers = [
      { player_id: 'a', round: 10, value: String(c0) },
      { player_id: 'b', round: 10, value: String((c0 + 1) % 4) },
      { player_id: 'a', round: 11, value: w1 },
      { player_id: 'b', round: 11, value: String(c1) },
      { player_id: 'c', round: 99, value: String(c0) },
    ];
    expect(quizScores([10, 11], answers, ids)).toEqual({ a: 1, b: 1 });
    expect(topScorers({ a: 1, b: 1 }, ['a', 'b', 'c'])).toEqual(['a', 'b']);
    expect(topScorers({}, ['a'])).toEqual([]);
  });
  it('drinkers: wrong and missing', () => {
    const answers = [{ player_id: 'a', round: 3, value: '2' }, { player_id: 'b', round: 3, value: '1' }];
    expect(quizDrinkers(2, 3, answers, ['a', 'b', 'c'])).toEqual(['b', 'c']);
  });
  it('nextQuiz advances rounds then goes to summary', () => {
    let g = initQuiz(Math.random, 5);
    let round = 5;
    for (let i = 0; i < 7; i++) { const n = nextQuiz(g, round); g = n.game; round = n.round; }
    expect(g.qIndex).toBe(7);
    expect(g.rounds).toHaveLength(8);
    expect(round).toBe(12);
    const end = nextQuiz(g, round);
    expect(end.game.qIndex).toBe(8);
    expect(end.round).toBe(13);
  });
});

describe('quizScores with locked picks', () => {
  it('uses picks over live answers for revealed questions', () => {
    const c0 = String(QUIZ[0].correct);
    const wrong = String((QUIZ[0].correct + 1) % 4);
    const late = [{ player_id: 'a', round: 10, value: c0 }];
    expect(quizScores([10], late, [0], [{ a: wrong }])).toEqual({});
    expect(quizScores([10], [], [0], [{ a: c0 }])).toEqual({ a: 1 });
    expect(quizScores([10], late, [0])).toEqual({ a: 1 });
  });
  it('correct option is not always position i%4', () => {
    expect(new Set(QUIZ.map((q) => q.correct)).size).toBe(4);
    expect(QUIZ.some((q, i) => q.correct !== i % 4)).toBe(true);
    for (const q of QUIZ) expect(q.options[q.correct]).toBeTruthy();
  });
});
