/** Sends test-table problems to the database (table test_reports, write-only from here). */
import { getClient } from '../net/supabase';
import type { PhoneView, Problem } from './watch';

const MAX_AUTO = 25;
const sent = new Set<string>();

export type Detail = { phones: (PhoneView & { status: string; log: string[] })[]; speed: string; count: number; build: string; browser: string; size: string };

/** The same problem is reported once per visit; a note from a person is always sent. */
export function isNew(p: Problem): boolean {
  const key = `${p.kind}|${p.message.replace(/\d+/g, '#')}`;
  if (p.kind === 'fra-dig') return true;
  if (sent.has(key) || sent.size >= MAX_AUTO) return false;
  sent.add(key);
  return true;
}

export async function send(p: Problem, detail: Detail): Promise<boolean> {
  try {
    const { error } = await getClient().rpc('submit_test_report', { p_kind: p.kind, p_message: p.message, p_detail: { ...detail, seat: p.seat ?? null } });
    return !error;
  } catch { return false; }
}
