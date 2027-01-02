import { computed } from "@preact/signals";
import type { ThrowType } from "../physics";
import { isBegin, setBegin } from "./begin";
import { clampTo, fieldOf, TYPICAL_SPIN } from "./fields";
import {
  hasKept,
  isMine,
  type Mine,
  type Numbers,
  numbers,
  OWN_KEYS,
  ownPart,
  setNumbers,
  speedAs,
} from "./numbers";
import { addFlight, atFullPower, backToMine, mine, notices, ownRun, setThrow } from "./store";

type Part = ReturnType<typeof ownPart>;
const otherOf = (type: ThrowType): ThrowType => (type === "backhand" ? "forehand" : "backhand");
/** What an arm that does this in the other type is worth in this one. */
const worth = (type: ThrowType, other: Part): Part => ({
  ...ownPart(other),
  speedMs: clampTo(fieldOf("speedMs"), speedAs(type, other.speedMs)),
  spinRpm: TYPICAL_SPIN[type],
});

/**
 * Whose arm the shots are searched with. The numbers somebody entered under "My numbers". For who has entered none: the
 * throw on the field, and for the other type what that is worth there. Never anybody else's without saying so.
 */
export const player = computed<Numbers>(() => {
  const all = numbers.value;
  const t = atFullPower(ownRun.value.entry);
  const of = (type: ThrowType): Mine => {
    const kept = all[type];
    if (kept.own) return kept;
    if (t.throwType === type) return { ...kept, ...ownPart(t) };
    const other = all[otherOf(type)];
    return { ...kept, ...worth(type, other.own ? other : t) };
  };
  return { backhand: of("backhand"), forehand: of("forehand") };
});

/** Enters own numbers. What is not in `patch` stays as it was shown. */
export function enterMine(type: ThrowType, patch: Partial<Mine>): void {
  setNumbers(type, { ...ownPart(player.value[type]), ...patch, own: true });
}
/** The numbers of the selected throw become the ones that are kept for its type. */
export function saveMine(): void {
  const { throw: t } = ownRun.value.entry;
  enterMine(t.throwType, ownPart(t));
}
/**
 * This browser starts with this throw from now on, and it gives the own numbers. From a friend's link it also joins the
 * own throws, which come back. Pressed again, the standard throw is the first one again.
 */
export function startWithThis(): void {
  const { entry } = ownRun.value;
  const { discId, throw: t, air, ground, name } = entry;
  if (isBegin(entry) && !mine.value) {
    setBegin(null);
    return;
  }
  setBegin({ discId, throw: { ...t } });
  saveMine();
  if (!mine.value) return;
  backToMine();
  if (!addFlight({ name, discId, throw: t, air, ground }))
    notices.value = [
      "The app starts with this throw from now on. You have five throws, so it is not among them yet.",
    ];
}
/** One tap: this player's own backhand or forehand, with the launch, hyzer and aim that are set. */
export function throwMine(throwType: ThrowType): void {
  setThrow({ throwType, ...ownPart(player.value[throwType]) });
}
/**
 * Changes the throw type. Own numbers change to the own ones of the other type. Otherwise only the spin follows, unless
 * the player has set it to something of their own.
 */
export function setThrowType(throwType: ThrowType): void {
  const { throw: t } = ownRun.value.entry;
  if (t.throwType === throwType) return;
  const untouched = t.spinRpm === TYPICAL_SPIN[t.throwType];
  const to = numbers.value[throwType];
  const from = worth(t.throwType, to);
  // back to the one that was entered, from the other type that was worked out from it
  const back = to.own && !numbers.value[t.throwType].own && OWN_KEYS.every((key) => t[key] === from[key]);
  if (isMine(t) || back) throwMine(throwType);
  else if (hasKept(t)) setThrow({ throwType, ...ownPart(numbers.value[throwType]) });
  else setThrow({ throwType, ...(untouched ? { spinRpm: TYPICAL_SPIN[throwType] } : {}) });
}
