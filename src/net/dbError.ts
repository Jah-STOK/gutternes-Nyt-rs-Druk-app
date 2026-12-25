/** Messages our own database functions raise in Danish (supabase/migrations). Anything else is technical and stays hidden. */
const OWN = /^(Rummet er fuldt|For mange )/;
/** Network trouble: kept as is, because errorMessage() in ui/render.ts recognises it. */
const NETWORK = /failed to fetch|load failed|networkerror|aborterror|aborted/i;

/** What players may see of a database error. Table names, constraints and SQL never reach the screen. */
export function dbMessage(error: { message?: string }): string {
  const m = error.message ?? '';
  return OWN.test(m) || NETWORK.test(m) ? m : 'Noget gik galt, prøv igen';
}
