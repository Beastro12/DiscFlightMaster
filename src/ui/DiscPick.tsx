import { useEffect, useRef, useState } from "preact/hooks";
import { DISC_TYPES, flightNumbers, fullName, HELD, shortName } from "../data/discs";
import { discOf, plainId } from "../data/discs/own";
import type { Disc, DiscType } from "../physics";
import { bag, findDiscs, HELD_DISCS, inBag, toggleBag } from "../state/bag";
import { ownDiscs, savedDiscs } from "../state/owndiscs";
import { ownRun, replay, setDisc } from "../state/store";
import { DiscFace } from "./DiscFace";

/** The disc in the hand. A tap opens the list: the own bag first, then every disc, by name or by kind. */
export function DiscPick() {
  const { entry, style } = ownRun.value;
  const [open, setOpen] = useState(false);
  const disc = discOf(entry.discId);
  const box = useRef<HTMLElement>(null);
  const close = () => {
    setOpen(false);
    box.current?.querySelector<HTMLElement>("button")?.focus();
  };
  return (
    <section
      class="disc-pick"
      aria-label="The disc"
      ref={box}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        close();
      }}
    >
      <button
        type="button"
        class="chosen"
        aria-expanded={open}
        aria-label={`Disc: ${shortName(disc)}. Choose another`}
        onClick={() => setOpen(!open)}
      >
        <DiscFace color={style.color} ink={style.ink} size={44} disc={disc} />
        <span>
          <b>{shortName(disc)}</b>
          <small>
            {entry.discId === entry.start.discId
              ? flightNumbers(disc)
              : `was ${fullName(discOf(entry.start.discId))}`}
          </small>
        </span>
        <svg viewBox="0 0 12 8" width="14" height="10" aria-hidden="true">
          <path
            d={open ? "M1 7 6 2l5 5" : "m1 1 5 5 5-5"}
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          />
        </svg>
      </button>
      {open && (
        <List
          now={plainId(entry.discId)}
          onPick={(id) => {
            setDisc(id);
            replay();
            close();
          }}
        />
      )}
    </section>
  );
}

const KINDS: readonly (readonly [DiscType | null, string])[] = [
  [null, "All"],
  ["distance", "Distance"],
  ["fairway", "Fairway"],
  ["midrange", "Midrange"],
  ["putter", "Putter"],
];

function List({ now, onPick }: { now: string; onPick: (id: string) => void }) {
  const [words, setWords] = useState("");
  const [kind, setKind] = useState<DiscType | null>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => top.current?.scrollIntoView({ block: "nearest" }), []);
  const row = (d: Disc, note?: string) => (
    <Row key={d.id} disc={d} on={d.id === now} note={note} onPick={onPick} />
  );
  const searching = words.trim() !== "" || kind !== null;
  const found = findDiscs(words, kind);
  return (
    <div class="disc-list" ref={top}>
      <input
        type="search"
        placeholder="Name, maker or speed"
        aria-label="Search the discs"
        value={words}
        onInput={(e) => setWords(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
      />
      <fieldset class="kinds" aria-label="Kind of disc">
        {KINDS.map(([type, name]) => (
          <button key={name} type="button" aria-pressed={kind === type} onClick={() => setKind(type)}>
            {name}
          </button>
        ))}
      </fieldset>
      {!searching && (
        <>
          {ownDiscs.value.length > 0 && (
            <section>
              <h3>Set on own throws</h3>
              {ownDiscs.value.map((d) =>
                row(d, savedDiscs.value.includes(d.id) ? undefined : "older or shared"),
              )}
            </section>
          )}
          <section>
            <h3>My bag</h3>
            {bag.value.length ? (
              bag.value.map((d) => row(d))
            ) : (
              <p class="hint">Empty. The star beside a disc puts it in.</p>
            )}
          </section>
        </>
      )}
      {DISC_TYPES.map(([type, title]) => {
        const list = found.filter((d) => d.type === type);
        return (
          list.length > 0 && (
            <section key={type}>
              <h3>{title}</h3>
              {list.map((d) => row(d))}
            </section>
          )
        );
      })}
      <Held words={words} kind={kind} none={!found.length} />
    </div>
  );
}

/** Which discs are missing, and why: players look for theirs. */
function Held({ words, kind, none }: { words: string; kind: DiscType | null; none: boolean }) {
  const held = findDiscs(words, kind, HELD_DISCS);
  if (!held.length) return none ? <p class="hint">No disc like that here yet.</p> : null;
  if (held.length > 3)
    return (
      <p class="hint">
        Held back, because two sources disagree about them: {held.map(shortName).join(", ")}.
      </p>
    );
  return (
    <>
      {held.map((d) => (
        <p key={d.id} class="hint">
          {shortName(d)} is held back. {HELD[d.id]}.
        </p>
      ))}
    </>
  );
}

function Row({
  disc,
  on,
  note,
  onPick,
}: {
  disc: Disc;
  on: boolean;
  note: string | undefined;
  onPick: (id: string) => void;
}) {
  const name = shortName(disc);
  const maker = disc.name.slice(0, disc.name.length - name.length).trim();
  return (
    <div class="disc-row">
      <button type="button" class="take" aria-pressed={on} onClick={() => onPick(disc.id)}>
        <b>{name}</b>
        <small>{note ?? maker}</small>
        <span>{flightNumbers(disc)}</span>
      </button>
      {disc.kind !== "own" && (
        <button
          type="button"
          class="star"
          aria-pressed={inBag(disc.id)}
          aria-label={`${name} in my bag`}
          onClick={() => toggleBag(disc.id)}
        >
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <path
              d="m10 2 2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L10 14.3l-5 2.9 1.2-5.6L2 7.8l5.6-.6Z"
              stroke="currentColor"
              stroke-width="1.4"
              stroke-linejoin="round"
            />
          </svg>
        </button>
      )}
    </div>
  );
}
