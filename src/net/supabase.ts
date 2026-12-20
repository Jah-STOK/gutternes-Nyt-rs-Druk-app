import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config';

let client: SupabaseClient | null = null;

export function getClient(): SupabaseClient {
  if (!client) client = createClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}

export function setClientForTests(c: unknown): void {
  client = c as SupabaseClient | null;
}
