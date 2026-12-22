/**
 * Autopilot for the test table: looks at one phone's screen and picks the next tap a player would make.
 * It only reads and taps the real DOM, so it tests the same buttons a person uses.
 */
export type Act = {
  key: string;
  label: string;
  clicks?: HTMLElement[];
  fill?: [HTMLInputElement | HTMLTextAreaElement, string][];
  hold?: { el: HTMLElement; ms: number };
};

export type Ctx = { seat: number; code: string; recent: Map<string, number> };

/** Buttons a bot never taps ("Til forsiden" on the end screen is fine: that is how it gets to the next room): leaving, ending, host takeover, settings, sound, the deck and sharing. */
const NEVER = /Forlad|Afslut|Bliv vært|Vores kort|interne|kodeord|QR|Menu|Luk|Slet|Tilføj kort|kortstokken|Lyd|Musik|Opdater|Del link|Gå videre nu|Spring over|Lege/i;
/** Text fields a bot leaves alone. */
const SKIP_FIELD = /Dit navn|Rumkode|kodeord|Skriv kortet/i;

const NAMES = ['Kasper', 'KP', 'Simon', 'Oliver', 'Gustav', 'Mikkel'];
const PROMISES = ['Jeg vil drikke mere vand', 'Jeg vil løbe en halvmaraton', 'Jeg vil lære at lave lasagne', 'Jeg vil ringe til mormor hver søndag'];
const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];

const visible = (e: Element): boolean => (e as HTMLElement).getClientRects().length > 0 && !(e as HTMLElement).closest('[hidden]');
const usable = (b: Element): b is HTMLButtonElement => b instanceof b.ownerDocument.defaultView!.HTMLButtonElement && !b.disabled && visible(b);
const text = (e: Element): string => (e.textContent ?? '').replace(/\s+/g, ' ').trim();
const cooled = (ctx: Ctx, key: string, ms: number): boolean => Date.now() - (ctx.recent.get(key) ?? 0) > ms;

function sampleFor(field: HTMLInputElement | HTMLTextAreaElement): string {
  const p = field.placeholder;
  if (/forsæt|holde op/i.test(p)) return pick(PROMISES);
  if (/navn|Kasper/i.test(p)) return pick(NAMES);
  return 'Ved ikke';
}

/** The button that sends a text field: the nearest non-ghost button around it. */
function submitFor(field: Element): HTMLButtonElement | null {
  let node: Element | null = field.parentElement;
  for (let i = 0; i < 5 && node; i++, node = node.parentElement) {
    const b = [...node.querySelectorAll('button')].find((x) => usable(x) && !x.classList.contains('ghost') && !NEVER.test(text(x)));
    if (b) return b;
  }
  return null;
}

export function pickAction(doc: Document, ctx: Ctx): Act | null {
  const q = <T extends Element>(sel: string): T[] => [...doc.querySelectorAll<T>(sel)].filter(visible);

  // Start screen: join the room (phone 1 creates one when no code is known).
  const codeIn = doc.querySelector<HTMLInputElement>('input[placeholder="Rumkode"]');
  const nameIn = doc.querySelector<HTMLInputElement>('input[placeholder="Dit navn"]');
  if (codeIn && nameIn && visible(codeIn)) {
    const fill: [HTMLInputElement, string][] = nameIn.value.trim() ? [] : [[nameIn, `Bot ${ctx.seat}`]];
    const btns = q<HTMLButtonElement>('button');
    if (ctx.code) {
      const join = btns.find((b) => text(b) === 'Deltag');
      if (join && cooled(ctx, 'join', 6000)) return { key: 'join', label: `Deltager i ${ctx.code}`, fill: [...fill, [codeIn, ctx.code]], clicks: [join] };
      return null;
    }
    if (ctx.seat === 1) {
      const create = btns.find((b) => text(b) === 'Opret spil');
      if (create && cooled(ctx, 'create', 8000)) return { key: 'create', label: 'Opretter et spil', fill, clicks: [create] };
    }
    return null;
  }

  // Klar.
  const ready = q<HTMLButtonElement>('button.ready-btn[aria-pressed="false"]').find(usable);
  if (ready && cooled(ctx, 'ready', 2500)) return { key: 'ready', label: 'Trykker Klar', clicks: [ready] };

  // Text answers: nytårsforsæt, Hvem var det?, and the like.
  for (const f of q<HTMLInputElement | HTMLTextAreaElement>('input[type="text"], input:not([type]), textarea')) {
    if (f.disabled || f.readOnly || f.value.trim() || SKIP_FIELD.test(f.placeholder)) continue;
    const send = submitFor(f);
    const key = 'text:' + f.placeholder;
    if (send && cooled(ctx, key, 5000)) {
      const v = sampleFor(f);
      return { key, label: `Skriver "${v}"`, fill: [[f, v]], clicks: [send] };
    }
  }

  // Del ud: one sip per tick, then send.
  const givSend = q<HTMLButtonElement>('button.giv-send')[0];
  if (givSend) {
    if (usable(givSend)) return { key: 'giv-send', label: 'Deler tårer ud', clicks: [givSend] };
    const plus = q<HTMLButtonElement>('button.giv-step').filter((b) => usable(b) && text(b) === '+');
    if (plus.length) return { key: 'giv+' + Date.now(), label: 'Giver en tår', clicks: [pick(plus)] };
  }

  // Flip the cup: bund first, then hold for a random power.
  const bund = q<HTMLButtonElement>('button.fc-bundbtn').find(usable);
  if (bund && cooled(ctx, 'bund', 2500)) return { key: 'bund', label: 'Bunder', clicks: [bund] };
  const holdBtn = q<HTMLButtonElement>('button.fc-hold').find(usable);
  if (holdBtn && cooled(ctx, 'flip', 3500)) {
    const ms = 150 + Math.floor(Math.random() * 1400);
    return { key: 'flip', label: `Flipper koppen (${ms} ms)`, hold: { el: holdBtn, ms } };
  }

  // Choices: vote for a player, quiz answer, sandhed/konsekvens, higher/lower, red/black.
  const opts = [
    ...q<HTMLButtonElement>('.grid button.pbtn'),
    ...q<HTMLButtonElement>('button.quiz-opt'),
    ...q<HTMLButtonElement>('button.choice-btn'),
    ...q<HTMLButtonElement>('button').filter((b) => /^(Højere|Lavere|Rød|Sort)$/.test(text(b))),
  ].filter(usable);
  if (opts.length) {
    const sig = 'opt:' + text(doc.querySelector('.card') ?? doc.body).slice(0, 60);
    if (cooled(ctx, sig, 9000)) {
      const b = pick(opts);
      return { key: sig, label: `Vælger "${text(b).slice(0, 30)}"`, clicks: [b] };
    }
  }

  // Anything else big and obvious: Start, Næste, Træk kort, Afslør nu …
  const big = q<HTMLButtonElement>('button.big').find((b) => usable(b) && !b.classList.contains('ghost') && !b.matches('.ready-btn, .fc-hold') && !NEVER.test(text(b)));
  if (big) {
    const key = 'big:' + text(big).slice(0, 30);
    if (cooled(ctx, key, 3000)) return { key, label: `Trykker "${text(big).slice(0, 30)}"`, clicks: [big] };
  }
  return null;
}
