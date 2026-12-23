import { eligible } from '../../game/presence';
import { h } from '../render';
import { icon } from '../icons';
import { playerChip } from '../chips';
import { confettiBurst } from '../confetti';
import { hostBtn } from '../game';
import { forceBtn, readyParts } from '../ready';
import { answersFor } from '../viewModel';
import { isOption, QUIZ_PRIZE, quizDrinkers, quizScores, topScorers } from '../../game/games/quiz';
import { QUIZ } from '../../game/games/quizQuestions';
import type { RoomCtx } from '../types';
import type { QuizRound } from '../../game/games/types';
import { tx } from '../level';

const LETTERS = ['A', 'B', 'C', 'D'];
let lastSummary = '';

const head = (g: QuizRound) =>
  h('div', { class: 'card-type' }, icon('vote', 22), g.qIndex < g.questionIds.length ? `Nytårsquiz ${g.qIndex + 1}/${g.questionIds.length}` : 'Nytårsquiz');

function summary(ctx: RoomCtx, g: QuizRound): HTMLElement[] {
  const ids = ctx.snap.players.map((p) => p.id);
  const scores = quizScores(g.rounds, ctx.snap.answers, g.questionIds, g.picks);
  const tops = topScorers(scores, ids);
  const key = `${ctx.snap.room.state.round}:${g.questionIds.join(',')}`;
  if (tops.length && key !== lastSummary) setTimeout(() => confettiBurst(), 0);
  lastSummary = key;
  const ranked = [...ctx.snap.players].sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
  return [
    h('div', { class: 'card card--quiz reveal' },
      head(g),
      tops.length
        ? [
            h('div', { class: 'card-text' }, 'Flest rigtige:'),
            h('div', { class: tops.length === 1 ? 'losers one' : 'losers' },
              ctx.snap.players.filter((p) => tops.includes(p.id)).map((p) => playerChip(p, { me: p.id === ctx.me }))),
            h('div', { class: 'verdict-tag ok', style: 'margin-top:14px' }, tx(ctx, `giver ${QUIZ_PRIZE} tår ud`)),
          ]
        : h('div', { class: 'card-text' }, 'Ingen fik noget rigtigt – ingen giver tår ud')),
    h('ol', { class: 'scoreboard' },
      ranked.map((p) => h('li', null, h('span', { class: 'sb-name' }, p.name), h('span', { class: 'sb-score' }, `${scores[p.id] ?? 0}/${g.questionIds.length}`)))),
  ];
}

export function quizScreen(ctx: RoomCtx, g: QuizRound, host: boolean): HTMLElement[] {
  if (g.qIndex >= g.questionIds.length) return summary(ctx, g);
  const st = ctx.snap.room.state;
  const q = QUIZ[g.questionIds[g.qIndex]];
  if (!q) {
    return [
      h('div', { class: 'card card--quiz' }, head(g), h('div', { class: 'card-text quiz-q' }, 'Spørgsmålet kunne ikke findes – spring videre.')),
      ...(host ? [hostBtn(ctx, 'Spring over', () => ctx.actions.quizNext(), 'big', false, 'next')] : []),
    ];
  }
  const live = answersFor(ctx.snap, st.round).filter((a) => isOption(a.value));
  // After reveal only the answers locked by the host count (late taps from stale phones are ignored).
  const locked = g.reveal ? g.picks?.[g.qIndex] : undefined;
  const answers = locked ? Object.entries(locked).map(([player_id, value]) => ({ player_id, round: st.round, value })) : live;
  const mine = answers.find((a) => a.player_id === ctx.me)?.value;
  const total = Math.max(eligible(ctx.snap.players).length, answers.length);
  const counts = [0, 0, 0, 0];
  answers.forEach((a) => { counts[Number(a.value)]++; });

  const opts = q.options.map((text, i) => {
    const picked = mine === String(i);
    let cls = 'quiz-opt';
    if (g.reveal) {
      if (i === q.correct) cls += ' right';
      else if (counts[i] > 0) cls += ' wrong';
    }
    if (picked) cls += ' mine';
    return h('button', { class: cls, disabled: g.reveal, 'aria-pressed': String(picked), onclick: () => ctx.actions.answer(String(i)) },
      h('span', { class: 'quiz-letter' }, LETTERS[i]),
      h('span', { class: 'quiz-text' }, text),
      g.reveal && (i === q.correct || counts[i] > 0) ? h('span', { class: 'sr-only' }, i === q.correct ? 'rigtigt' : 'forkert') : null,
      g.reveal && counts[i] > 0 ? h('span', { class: 'quiz-count' }, String(counts[i])) : null);
  });

  const out: HTMLElement[] = [
    h('div', { class: 'card card--quiz' }, head(g), h('div', { class: 'card-text quiz-q' }, q.q)),
    h('div', { class: 'quiz-opts' }, opts),
  ];
  if (!g.reveal) {
    out.push(h('p', { class: 'hint center' }, `${answers.length}/${total} har svaret`));
    if (mine !== undefined) out.push(h('p', { class: 'hint center' }, 'Dit svar er sendt – du kan stadig ændre det'));
    if (host) out.push(forceBtn(ctx, 'Vis nu', () => ctx.actions.revealNow()));
  } else {
    const ids = ctx.snap.players.filter((p) => !p.away || answers.some((a) => a.player_id === p.id)).map((p) => p.id);
    const drinkers = quizDrinkers(q.correct, st.round, answers, ids);
    // The right answer and who drinks come first, so nobody has to scroll for them.
    out.splice(1, 1,
      h('div', { class: 'quiz-opts' }, opts[q.correct]),
      drinkers.length
        ? h('div', { class: 'rules' },
            h('strong', { class: 'rules-title' }, icon('glass', 20), 'Drikker:'),
            h('div', { class: 'losers', style: 'margin-top:10px' },
              ctx.snap.players.filter((p) => drinkers.includes(p.id)).map((p) => playerChip(p, { me: p.id === ctx.me }))))
        : h('div', { class: 'verdict' }, 'Alle havde ret! 🎉'),
      h('p', { class: 'quip' }, q.quip),
      h('div', { class: 'quiz-opts' }, opts.filter((_, i) => i !== q.correct)));
    out.push(...readyParts(ctx));
  }
  return out;
}
