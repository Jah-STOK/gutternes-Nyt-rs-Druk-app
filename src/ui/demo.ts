// Dev-only: ?demo=start|ourcards|lobby|mest|result|udfordring|imposter|imposter-vote|imposter-result|menu|vandfald|sandhed|sandhed-reveal [&me=p3]
import type { RoomSnapshot } from '../net/room';
import type { GameState } from '../game/types';
import type { CardType } from '../game/types';
import type { CustomRow } from '../net/cards';
import { ourCardsScreen, type CardsApi } from './ourCards';
import { roomScreen } from './room';
import { startScreen } from './start';
import type { Actions } from './types';

const NAMES = ['Mikkel', 'Søren', 'Frederik', 'Anders', 'Christian', 'Jonathan', 'Magnus', 'Emil', 'Oliver',
  'Sebastian', 'Kristoffer', 'Maximilian', 'Alexander', 'Jens-Peter', 'Wilhelm'];
const players = NAMES.map((name, i) => ({ id: `p${i}`, name }));
const base: GameState = { phase: 'lobby', round: 0, deck: [], used: [], rules: [] };
const mest = { id: 'm1', type: 'mest' as const, text: 'Hvem er mest tilbøjelig til at falde i søvn før midnat?' };

function snapFor(name: string): RoomSnapshot {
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
        text: 'Mikkel laver sit bedste hanegal. Nægter han, drikker han 3 slurke.', targets: ['p0'] } }, []],
    aldrig: [{ ...base, phase: 'card', round: 5,
      current: { card: { id: 'a1', type: 'aldrig', text: 'x' }, text: 'Jeg har aldrig sendt en sms til min eks nytårsaften', targets: [] } }, []],
    regel: [{ ...base, phase: 'card', round: 6, rules: [{ text: 'Alle skal tale i tredjeperson', untilRound: 11 }],
      current: { card: { id: 'r1', type: 'regel', text: 'x' }, text: 'Alle skal tale i tredjeperson', targets: [] } }, []],
    imposter: [{ ...base, phase: 'imposter', round: 10, imposter }, []],
    'imposter-vote': [{ ...base, phase: 'imposter', round: 10, imposter: { ...imposter, voting: true } },
      votes(6, 10, (i) => `p${[2, 5, 9, 2, 1, 5][i]}`)],
    vandfald: [{ ...base, phase: 'game', round: 7, game: { kind: 'vandfald', starterId: 'p3', direction: 'med' } }, []],
    sandhed: [{ ...base, phase: 'game', round: 14, game: { kind: 'sandhed', playerId: 'p1' } }, []],
    'sandhed-reveal': [{ ...base, phase: 'game', round: 14, game: { kind: 'sandhed', playerId: 'p1', choice: 'konsekvens',
      text: 'Lav din bedste imitation af Søren i 20 sekunder.' } }, []],
    menu: [{ ...base, phase: 'card', round: 3, current: { card: { id: 'u1', type: 'udfordring', text: 'x' },
      text: 'Mikkel laver sit bedste hanegal. Nægter han, drikker han 3 slurke.', targets: ['p0'] } }, []],
    'imposter-result': [{ ...base, phase: 'result', round: 10, imposter: { ...imposter, voting: true, revealed: true },
      result: { loserIds: ['p2', 'p5', 'p9'] } }, []],
  };
  const [state, v] = states[name] ?? states.lobby;
  return { room: { host_id: 'p0', state }, players, votes: v, answers: [] };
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
      ['udfordring', '{spiller} skal imitere Jens-Peters berømte "jeg kan godt køre" – ellers 3 slurke'],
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
    vote: noop, playGame: noop, backToCards: noop, sandhedSkip: noop, answer: noop, claimHost: noop, leave: noop, ourCards: noop };
  const me = q.get('me') || (name === 'sandhed' ? 'p1' : 'p0');
  app.replaceChildren(roomScreen({ code: 'KXMT', me, snap: snapFor(name), actions }));
  if (name === 'menu') app.querySelector<HTMLButtonElement>('.actions .ghost:not([disabled])')?.click();
}
