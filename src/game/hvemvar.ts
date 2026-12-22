/** "Hvem var det?" – question + accepted answers, typed-name matching. Card text format: `Spørgsmål || svar1 | svar2`. */

export const HVEMVAR_SEP = '||';

export interface HvemvarCard {
  question: string;
  answers: string[];
}

export function parseHvemvar(text: string): HvemvarCard {
  const i = text.indexOf(HVEMVAR_SEP);
  if (i < 0) return { question: text.trim(), answers: [] };
  return {
    question: text.slice(0, i).trim(),
    answers: text.slice(i + HVEMVAR_SEP.length).split('|').map((a) => a.trim()).filter(Boolean),
  };
}

/** Editor input (comma separated answers) → stored card text. */
export function composeHvemvar(question: string, answersCsv: string): string {
  const answers = answersCsv.split(/[,|]/).map((a) => a.trim()).filter(Boolean);
  return `${question.trim()} ${HVEMVAR_SEP} ${answers.join(' | ')}`;
}

/** "Kasper (KP / Kaptajn Kaos)". */
export function displayAnswer(answers: string[]): string {
  if (!answers.length) return '';
  const [first, ...rest] = answers;
  return rest.length ? `${first} (${rest.join(' / ')})` : first;
}

/** Lowercase, æ/ø/å → ae/oe/aa, other accents stripped, only a–z left. */
export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/æ/g, 'ae').replace(/ø/g, 'oe').replace(/å/g, 'aa')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
}

export function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Allowed typos for a (normalized) accepted answer: <4 chars exact, 4–7 one, 8+ two. */
export function allowedDistance(accepted: string): number {
  return accepted.length >= 8 ? 2 : accepted.length >= 4 ? 1 : 0;
}

export function matchesAnswer(guess: string, accepted: string[]): boolean {
  const g = normalizeName(guess);
  if (!g) return false;
  return accepted.some((a) => {
    const n = normalizeName(a);
    return !!n && (g === n || levenshtein(g, n) <= allowedDistance(n));
  });
}

export const HVEMVAR_SIPS = 2;

/** Who guessed right and who drinks (wrong or no answer). `locked` = answers copied into state at reveal. */
export function hvemvarOutcome(locked: Record<string, string>, accepted: string[], presentIds: string[]): { right: string[]; drinkers: string[] } {
  const right = presentIds.filter((id) => matchesAnswer(locked[id] ?? '', accepted));
  return { right, drinkers: presentIds.filter((id) => !right.includes(id)) };
}
