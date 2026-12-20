import { drinkLevel, scaleText, sips } from '../game/sips';
import type { RoomCtx } from './types';

/** Drinking level of the room (host setting; default normal). */
export const levelOf = (ctx: RoomCtx) => drinkLevel(ctx.snap.room.state.settings);
/** Rewrites "N tår" in a built-in text for the room's level (display only). */
export const tx = (ctx: RoomCtx, text: string): string => scaleText(text, levelOf(ctx));
/** "3 tår" / "BUNDER (10 tår)" for a base amount at the room's level. */
export const sp = (ctx: RoomCtx, n: number): string => sips(n, levelOf(ctx));
