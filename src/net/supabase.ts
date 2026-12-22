import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config';
import { fetchWithTimeout } from './timeout';

let client: SupabaseClient | null = null;

export function getClient(): SupabaseClient {
  if (!client) client = createClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: fetchWithTimeout((i, o) => fetch(i, o)) } });
  return client;
}

export function setClientForTests(c: unknown): void {
  client = c as SupabaseClient | null;
}
