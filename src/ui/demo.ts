// Dev-only: ?demo=start|ourcards|lobby|mest|result|udfordring|imposter|imposter-vote|imposter-result|menu|vandfald|sandhed|sandhed-reveal|kongen [&k=4]|giv|giv-wait|giv-host|giv-done|klar [&s=on]|ended|rodsort|rodsort-ok [&s=last]|rodsort-wrong [&s=last]|rodsort-hl|spiller [&s=bunder|doed|hygge|long]|hvemvar [&s=sent|reveal|reveal-all]|flipcup [&s=wait|done]|drikhvis [&s=pause|done|long]|away [&me=p3] [&host=pN]
import type { RoomSnapshot } from '../net/room';
import type { GameState } from '../game/types';
import type { CardType } from '../game/types';
import type { CustomRow } from '../net/cards';
import { QUIZ } from '../game/games/quizQuestions';
import { ourCardsScreen, type CardsApi } from './ourCards';
import { roomScreen } from './room';
import { startScreen } from './start';
import type { DrikhvisRound, FlipcupRound } from '../game/games/types';
import type { Actions } from './types';

const NAMES = ['Mikkel', 'Søren', 'Frederik', 'Anders', 'Christian', 'Jonathan', 'Magnus', 'Emil', 'Oliver',
  'Sebastian', 'Kristoffer', 'Maximilian', 'Alexander', 'Jens-Peter', 'Wilhelm'];
const nDemo = Number(new URLSearchParams(location.search).get('n')) || NAMES.length;
const players = Array.from({ length: nDemo }, (_, i) => ({ id: `p${i}`, name: NAMES[i] ?? `Spiller ${i + 1}` }));
const base: GameState = { phase: 'lobby', round: 0, deck: [], used: [], rules: [] };
const mest = { id: 'm1', type: 'mest' as const, text: 'Hvem er mest tilbøjelig til at falde i søvn før midnat?' };

function kongenDemo(k: string | null): GameState['game'] {
  if (k === '4') return { kind: 'kongen', deck: ['H2'], drawn: ['SK', 'HK', 'DK', 'CK'], kings: 4, current: 'CK' };
  return { kind: 'kongen', deck: ['H2'], drawn: ['S3', 'H4'], kings: 0, current: 'H4', extra: 'alle med briller' };
}

function forsaetDemo(s: string | null): GameState['game'] {
  const order = ['p2', 'p4', 'p1', 'p6'];
  if (s === 'skriv') return { kind: 'forsaet', stage: 'skriv', order: [], index: 0 };
  return { kind: 'forsaet', stage: s === 'svar' ? 'svar' : 'gaet', order, index: 0, writeRound: 30 };
}

function quizDemo(s: string | null): GameState['game'] {
  const ids = [3, 7, 12, 0, 20, 5, 9, 15];
  if (s === 'summary') return { kind: 'quiz', qIndex: 8, questionIds: ids, rounds: [30, 31, 32, 33, 34, 35, 36, 37], reveal: true };
  return { kind: 'quiz', qIndex: 2, questionIds: ids, rounds: [35, 36, 37], reveal: s === 'revealed' };
}

function tosDemo(s: string | null): GameState['game'] {
  const order = ['p2', 'p4', 'p1', 'p6', 'p3', 'p5', 'p7', 'p8'];
  if (s === 'reveal' || s === 'reveal-none' || s === 'reveal-all') {
    const g: Record<string, number> = s === 'reveal-none' ? { p4: 1, p1: 3, p6: 1, p3: 3 }
      : s === 'reveal-all' ? { p4: 2, p1: 2, p6: 2, p3: 2, p5: 2, p0: 2 }
      : { p4: 2, p1: 3, p6: 2, p3: 1, p5: 3, p0: 2 };
    return { kind: 'tosandheder', order, idx: 0, stage: 'reveal', rounds: [41], lie: 2, guesses: g };
  }
  return { kind: 'tosandheder', order, idx: 0, stage: 'tell', rounds: [41] };
}

function fcDemo(): FlipcupRound {
  return { kind: 'flipcup', stage: 'play', teamA: ['p1', 'p2', 'p3', 'p4'], teamB: ['p5', 'p6', 'p7', 'p5'], skipped: [], round: 50 };
}

function dhDemo(s: string | null): DrikhvisRound {
  const g: DrikhvisRound = { kind: 'drikhvis', stage: 'play', ids: [0, 5, 12, 3, 4, 17, 8, 9, 10, 11], idx: 2, startedAt: Date.now() - 1000 };
  if (s === 'pause') return { ...g, paused: true, elapsedMs: 2500 };
  if (s === 'done') return { ...g, stage: 'done', idx: 9 };
  if (s === 'long') return { ...g, ids: [31, ...g.ids.slice(1)], idx: 0, paused: true, elapsedMs: 1500 };
  return g;
}

const HV_TEXT = 'Hvem tabte sin telefon i toilettet i byen? || Kasper | KP | Kaptajn Kaos';
const hvCard = { id: 'c-demo-a', type: 'hvemvar' as const, text: HV_TEXT };

function spillerDemo(s: string | null): GameState {
  const bunder = s === 'bunder' || s === 'doed' || s === 'long';
  const pid = s === 'long' ? 'p11' : 'p1';
  const who = players.find((p) => p.id === pid)!.name;
  const sips = bunder ? 10 : s === 'hygge' ? 2 : 4;
  return { ...base, phase: 'card', round: 13, cards: 13, rules: [],
    settings: s === 'doed' || s === 'long' ? { level: 'doed' } : s === 'hygge' ? { level: 'hygge' } : undefined,
    current: { card: { id: 'spiller-1', type: 'spiller', text: 'x' }, text: `${who} drikker ${sips}`, targets: [pid], spiller: { playerId: pid, sips } } };
}

function hvemvarDemo(s: string | null): GameState {
  const answering: GameState = { ...base, phase: 'card', round: 11, cards: 11, rules: [],
    current: { card: hvCard, text: HV_TEXT, targets: [] } };
  if (s === 'reveal' || s === 'reveal-all') {
    const locked: Record<string, string> = s === 'reveal-all'
      ? { p0: 'kasper', p1: 'KP', p2: 'k.p.', p3: 'Kaser' }
      : { p0: 'Kasper', p1: 'Simon', p2: 'kaptajn kaos', p3: 'Maximilian Sebastian Kristoffer Wilhelm', p4: 'kp', p11: 'ingen idé' };
    const present = players.slice(0, s === 'reveal-all' ? 4 : 12).map((p) => p.id);
    const drinkers = present.filter((id) => !['Kasper', 'kp', 'kaptajn kaos', 'kasper', 'KP', 'k.p.', 'Kaser'].includes(locked[id] ?? ''));
    return { ...answering, phase: 'result', current: { ...answering.current!, answers: locked }, result: { loserIds: drinkers } };
  }
  return answering;
}

function demoAnswers(name: string, s: string | null): RoomSnapshot['answers'] {
  if (name === 'hvemvar') {
    if (s === 'sent') return [{ player_id: 'p3', round: 11, value: 'Kaser' }, { player_id: 'p0', round: 11, value: 'KP' }, { player_id: 'p5', round: 11, value: 'Mikkel' }];
    return [{ player_id: 'p5', round: 11, value: 'Mikkel' }, { player_id: 'p6', round: 11, value: 'kasper' }];
  }
  if (name === 'flipcup') {
    if (s === 'done') return [1, 2, 3, 4].map((i) => ({ player_id: `p${i}`, round: 50, value: '1' }));
    return [{ player_id: 'p1', round: 50, value: '1' }, { player_id: 'p5', round: 50, value: '1' }];
  }
  if (name === 'tosandheder') {
    if (s === 'tell-open') return [{ player_id: 'p4', round: 41, value: '1' }];
    return [{ player_id: 'p2', round: 41, value: '2' }, ...['p4', 'p1', 'p6', 'p3'].map((id, i) => ({ player_id: id, round: 41, value: String((i % 3) + 1) }))];
  }
  if (name === 'forsaet') {
    const texts = ['Holde op med at sige "bare én til"', 'Lære at lave kransekage selv', 'Aldrig mere svare på mails efter kl. 20', 'Løbe en tur hver dag – i hvert fald i januar'];
    if (s === 'skriv') return [{ player_id: 'p1', round: 30, value: texts[0] }, { player_id: 'p4', round: 30, value: texts[1] }];
    return ['p2', 'p4', 'p1', 'p6'].map((id, i) => ({ player_id: id, round: 30, value: texts[i] }));
  }
  if (name === 'quiz' && s !== 'summary') {
    const corr = QUIZ[12].correct;
    return players.slice(0, 11).map((p, i) => ({ player_id: p.id, round: 37, value: String(i < 7 ? corr : (corr + 1 + (i % 2)) % 4) }));
  }
  if (name === 'quiz') {
    const ids = [3, 7, 12, 0, 20, 5, 9, 15];
    return players.slice(0, 6).flatMap((p, pi) => ids.map((qi, ri) => ({ player_id: p.id, round: 30 + ri,
      value: String((ri + pi) % 3 === 0 ? (QUIZ[qi].correct + 1) % 4 : QUIZ[qi].correct) })));
  }
  return [];
}

function forsaetVotes(s: string | null): RoomSnapshot['votes'] {
  const round = s === 'svar' ? 31 : 31;
  return players.slice(0, 8).map((p, i) => ({ voter_id: p.id, target_id: s === 'svar' ? (i < 3 ? 'p2' : `p${3 + (i % 4)}`) : `p${i % 5}`, round }));
}

function givState(done: boolean): GameState {
  const split = { p3: 2, p0: 2, p5: 1 };
  return { ...base, phase: 'card', round: 16, cards: 16, current: { card: { id: 'giv-1', type: 'giv', text: 'x' },
    text: 'Søren må dele 5 tår ud', targets: ['p1'], giv: { playerId: 'p1', sips: 5, ...(done ? { split } : {}) } } };
}

function snapFor(name: string, q: URLSearchParams): RoomSnapshot {
  const votes = (n: number, round: number, target: (i: number) => string) =>
    players.slice(0, n).map((p, i) => ({ voter_id: p.id, target_id: target(i), round }));
  const imposter = { category: 'Dyr', word: 'Pingvin', imposterIds: ['p2', 'p5', 'p9'], revealed: false };
  const states: Record<string, [GameState, RoomSnapshot['votes']]> = {
    lobby: [base, []],
    mest: [{ ...base, phase: 'card', round: 3, current: { card: mest, text: mest.text, targets: [] },
      rules: [{ text: 'Ingen må sige "nej" i 3 runder', untilRound: 6 }, { text: 'Drik med venstre hånd', untilRound: 8 }] },
      votes(9, 3, (i) => `p${i % 4}`)],
    result: [{ ...base, phase: 'result', round: 3, current: { card: mest, text: mest.text, targets: [] },
      rules: [], result: { loserIds: ['p1', 'p3'] } }, []],
    udfordring: [{ ...base, phase: 'card', round: 4, rules: [{ text: 'Drik med venstre hånd', untilRound: 8 }],
      current: { card: { id: 'u1', type: 'udfordring', text: 'x' },
        text: 'Mikkel laver sit bedste hanegal. Nægter han, drikker han 3 tår.', targets: ['p0'] } }, []],
    aldrig: [{ ...base, phase: 'card', round: 5,
      current: { card: { id: 'a1', type: 'aldrig', text: 'x' }, text: 'Jeg har aldrig sendt en sms til min eks nytårsaften', targets: [] } }, []],
    regel: [{ ...base, phase: 'card', round: 6, rules: [{ text: 'Alle skal tale i tredkaserrson', untilRound: 11 }],
      current: { card: { id: 'r1', type: 'regel', text: 'x' }, text: 'Alle skal tale i tredkaserrson', targets: [] } }, []],
    imposter: [{ ...base, phase: 'imposter', round: 10, imposter }, []],
    'imposter-vote': [{ ...base, phase: 'imposter', round: 10, imposter: { ...imposter, voting: true } },
      votes(6, 10, (i) => `p${[2, 5, 9, 2, 1, 5][i]}`)],
    vandfald: [{ ...base, phase: 'game', round: 7, game: { kind: 'vandfald', starterId: 'p3', direction: 'med' } }, []],
    sandhed: [{ ...base, phase: 'game', round: 14, game: { kind: 'sandhed', playerId: 'p1' } }, []],
    'sandhed-reveal': [{ ...base, phase: 'game', round: 14, game: { kind: 'sandhed', playerId: 'p1', choice: 'konsekvens',
      text: 'Lav din bedste imitation af Magnus i 20 sekunder.' } }, []],
    kongen: [{ ...base, phase: 'game', round: 21, game: kongenDemo(q.get('k')) }, []],
    rodsort: [{ ...base, phase: 'game', round: 28, game: { kind: 'rodsort', playerId: 'p1', deck: [], stage: q.get('s') === 'hl' ? 'hojlav' : 'farve', prev: 'D9' } }, []],
    'rodsort-ok': [{ ...base, phase: 'game', round: 28, game: { kind: 'rodsort', playerId: 'p1', deck: [], stage: 'hojlav',
      prev: 'H9', current: 'H9', guess: 'rod', correct: true, ...(q.get('s') === 'last' ? { played: players.map((p) => p.id) } : {}) } }, []],
    'rodsort-wrong': [{ ...base, phase: 'game', round: 28, game: { kind: 'rodsort', playerId: 'p1', deck: [], stage: 'hojlav',
      prev: 'D9', current: 'SQ', guess: 'lav', correct: false, ...(q.get('s') === 'last' ? { played: players.map((p) => p.id) } : {}) } }, []],
    'rodsort-hl': [{ ...base, phase: 'game', round: 28, game: { kind: 'rodsort', playerId: 'p1', deck: [], stage: 'hojlav',
      prev: 'D9', current: 'SK', guess: 'hoj', correct: true } }, []],
    forsaet: [{ ...base, phase: 'game', round: q.get('s') === 'skriv' ? 30 : 31, game: forsaetDemo(q.get('s')) }, []],
    quiz: [{ ...base, phase: 'game', round: 37, game: quizDemo(q.get('s')) }, []],
    spiller: [spillerDemo(q.get('s')), []],
    hvemvar: [hvemvarDemo(q.get('s')), []],
    hvem: [{ ...base, phase: 'card', round: 8, cards: 8, current: { card: { id: 'hvem-01', type: 'hvem', text: 'x' },
      text: 'Hvem i dette rum ville sælge os alle for en gratis kebab kl. 04?', targets: [] }, rules: [] }, votes(5, 8, (i) => `p${i % 3}`)],
    drikhvis_kort: [{ ...base, phase: 'card', round: 9, cards: 9, current: { card: { id: 'drikhvis-0', type: 'drikhvis', text: 'x' },
      text: 'Drik hvis du har ghostet nogen', targets: [] }, rules: [] }, []],
    regler: [{ ...base, phase: 'card', round: 12, cards: 12, lastRuleCard: 12,
      rules: [{ text: 'Alle skal tale i tredkaserrson', untilRound: 99, untilCard: 14 }, { text: 'Drik med venstre hånd', untilRound: 99, untilCard: 12 }],
      expiredRules: ['Man må ikke sige "nej"'],
      current: { card: { id: 'u1', type: 'udfordring', text: 'x' }, text: 'Mikkel laver sit bedste hanegal. Nægter han, drikker han 3 tår.', targets: ['p0'] } }, []],
    tosandheder: [{ ...base, phase: 'game', round: 41, game: tosDemo(q.get('s')) }, []],
    flipcup: [{ ...base, phase: 'game', round: 50, game: q.get('s') === 'done' ? { ...fcDemo(), stage: 'done', winner: 'A' } : fcDemo() }, []],
    drikhvis: [{ ...base, phase: 'game', round: 60, game: dhDemo(q.get('s')) }, []],
    menu: [{ ...base, phase: 'card', round: 3, current: { card: { id: 'u1', type: 'udfordring', text: 'x' },
      text: 'Mikkel laver sit bedste hanegal. Nægter han, drikker han 3 tår.', targets: ['p0'] } }, []],
    giv: [givState(false), []],
    'giv-wait': [givState(false), []],
    'giv-host': [givState(false), []],
    'giv-done': [givState(true), []],
    klar: [{ ...base, phase: 'card', round: 4, cards: 4, current: { card: { id: 'u1', type: 'udfordring', text: 'x' },
      text: 'Mikkel laver sit bedste hanegal. Nægter han, drikker han 3 tår.', targets: ['p0'] } }, []],
    ended: [{ ...base, phase: 'ended', round: 5 }, []],
    'imposter-result': [{ ...base, phase: 'result', round: 10, imposter: { ...imposter, voting: true, revealed: true },
      result: { loserIds: ['p2', 'p5', 'p9'] } }, []],
  };
  const [state, v] = states[name] ?? states.lobby;
  if (name.startsWith('giv')) {
    const ps = players.slice(0, 7);
    const ready = name === 'giv-done' ? ['p1', 'p2'].map((player_id) => ({ player_id, round: 16 })) : [];
    return { room: { host_id: 'p0', state }, players: ps, votes: [], answers: [], ready };
  }
  if (name === 'klar') {
    const ps = players.slice(0, 7);
    const ids = q.get('s') === 'on' ? ['p0', 'p1', 'p2', 'p5'] : ['p1', 'p2', 'p3', 'p5'];
    return { room: { host_id: q.get('host') || 'p0', state }, players: ps, votes: [], answers: [], ready: ids.map((player_id) => ({ player_id, round: 4 })) };
  }
  const away = name === 'away';
  const answers = demoAnswers(name, q.get('s'));
  return { room: { host_id: q.get('host') || 'p0', state }, players: away ? players.map((p) => (['p2', 'p5', 'p0'].includes(p.id) ? { ...p, away: true } : p)) : players, hostAway: away, votes: name === 'forsaet' && q.get('s') !== 'skriv' ? forsaetVotes(q.get('s')) : v, answers };
}

export function runDemo(app: HTMLElement): void {
  const q = new URLSearchParams(location.search);
  const name = q.get('demo') || 'lobby';
  if (name === 'start') {
    app.replaceChildren(startScreen({ onEnter: () => undefined, onOurCards: () => undefined }));
    return;
  }
  if (name === 'ourcards') {
    const rows: CustomRow[] = [
      ['mest', 'Hvem er mest tilbøjelig til at ende i fontænen ved Rådhuspladsen?'],
      ['udfordring', '{spiller} skal imitere Jens-Peters berømte "jeg kan godt køre" – ellers 3 tår'],
      ['aldrig', 'Jeg har aldrig grædt til Mikkels karaoke'],
      ['regel', 'Alle skal sige "mon dog" efter hver sætning'],
    ].map(([type, text], i) => ({ id: `d${i}`, deck: 'demodemo', type: type as CardType, text, created_at: '' }));
    const api: CardsApi = {
      list: async () => [...rows],
      add: async (_d, type, text) => { const r = { id: `n${rows.length}`, deck: 'demodemo', type, text, created_at: '' }; rows.push(r); return r; },
      del: async (_d, id) => { rows.splice(rows.findIndex((r) => r.id === id), 1); },
    };
    localStorage.setItem('gn_deck', 'demodemo');
    app.replaceChildren(ourCardsScreen({ onBack: () => undefined, api }));
    return;
  }
  const noop = () => undefined;
  const actions: Actions = { start: noop, next: noop, imposterRound: noop, showResult: noop, startVoting: noop,
    vote: noop, playGame: noop, backToCards: noop, sandhedSkip: noop, kongenDraw: noop, rodsortNext: noop, rodsortSkip: noop, rodsortContinue: noop, forsaetGaet: noop, forsaetReveal: noop, forsaetNext: noop, quizReveal: noop, quizNext: noop, tosandhederReveal: noop, tosandhederNext: noop, flipcupSkip: noop, flipcupRematch: noop, hvemvarReveal: noop, givRandom: noop, drikhvisNext: noop, drikhvisPause: noop, drikhvisAgain: noop, setAutoSettings: noop, removeRule: noop, answer: noop, claimHost: noop, leave: noop, ourCards: noop, setReady: noop, advanceNow: noop, revealNow: noop, endGame: noop };
  const me = q.get('me') || (name === 'away' ? 'p1' : name === 'sandhed' || name === 'rodsort' || name === 'giv' ? 'p1' : name === 'giv-wait' || name === 'giv-done' ? 'p3' : name === 'quiz' ? 'p3' : name === 'flipcup' ? (q.get('s') === 'wait' ? 'p4' : 'p2') : name === 'tosandheder' ? (q.get('s') === 'teller' ? 'p2' : 'p3') : 'p0');
  app.replaceChildren(roomScreen({ code: 'KXMT', me, snap: snapFor(name === 'qr' ? 'mest' : name, q), actions }));
  if (name === 'qr') void import('./qr').then((m) => m.openQrOverlay('KXMT'));
  if (name === 'menu') app.querySelector<HTMLButtonElement>('.menu-btn')?.click();
}
