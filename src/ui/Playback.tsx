import { MAX_FLIGHTS } from "../state/codec";
import { sampleAt } from "../state/sampling";
import {
  activeRun,
  auto,
  clearPast,
  duration,
  entries,
  newThrow,
  onField,
  pastRuns,
  playing,
  rate,
  runUp,
  seek,
  time,
  togglePlay,
  units,
} from "../state/store";
import { show } from "../state/units";
import { phone } from "./layout";
import { Segmented } from "./Segmented";

/** seconds per slider step */
const STEP = 0.01;
const RATES: readonly (readonly [string, string])[] = [
  ["1", "1×"],
  ["0.5", "½×"],
  ["0.1", "⅒×"],
];
/** The next speed, for the one button that a phone has room for. */
const nextRate = () => {
  const i = RATES.findIndex(([r]) => Number(r) === rate.value);
  rate.value = Number(RATES[(i + 1) % RATES.length]![0]);
};

/** Play, scrub and speed. Also reads out the disc at this moment, in text. */
export function Playback() {
  const { flight } = activeRun.value;
  const full = entries.value.length >= MAX_FLIGHTS;
  const now = sampleAt(flight, time.value);
  const land = flight.samples[flight.landIndex]!.t;
  const phase =
    runUp.value < 0
      ? "Run-up"
      : time.value === 0
        ? "At release"
        : time.value < land
          ? "In the air"
          : now.speed > 0.05
            ? "On the ground"
            : "At rest";
  return (
    <div class="playback">
      <button type="button" class="primary play" onClick={togglePlay}>
        {playing.value ? "Pause" : "Throw"}
      </button>
      {onField.value === "last" ? (
        <button
          type="button"
          class="new"
          aria-label="Clear the throws before this one"
          title="Takes the throws before this one off the field"
          disabled={pastRuns.value.length === 0}
          onClick={clearPast}
        >
          Clear
        </button>
      ) : (
        <button
          type="button"
          class="new"
          aria-label={full ? undefined : "New throw"}
          disabled={full}
          title={full ? "Five throws is the limit. Remove one first" : "Adds a copy of this throw"}
          onClick={newThrow}
        >
          {full ? "5 of 5" : phone.value ? "New" : "New throw"}
        </button>
      )}
      <button
        type="button"
        class="auto lamp"
        aria-pressed={auto.value}
        title="On: a new throw and every change fly at once. Off: they wait for the Throw button"
        onClick={() => (auto.value = !auto.value)}
      >
        Auto
      </button>
      <input
        type="range"
        aria-label="Time in the flight"
        aria-valuetext={`${time.value.toFixed(1)} seconds, ${phase.toLowerCase()}`}
        min={0}
        max={duration.value}
        step={STEP}
        value={time.value}
        onInput={(e) => {
          playing.value = false;
          // the end rarely falls on a slider step, so the last step means the very end
          const t = e.currentTarget.valueAsNumber;
          seek(t > duration.value - STEP ? duration.value : t);
        }}
      />
      <Segmented
        label="Playback speed"
        value={String(rate.value)}
        options={RATES}
        onChange={(r) => (rate.value = Number(r))}
      />
      <button
        type="button"
        class="rate"
        aria-label={`Playback speed ${RATES.find(([r]) => Number(r) === rate.value)?.[1]}`}
        onClick={nextRate}
      >
        {RATES.find(([r]) => Number(r) === rate.value)?.[1]}
      </button>
      <dl class="now">
        <div>
          <dt>Time</dt>
          <dd>{time.value.toFixed(1)} s</dd>
        </div>
        <div>
          <dt>Speed</dt>
          <dd>{show("speed", units.value, now.speed)}</dd>
        </div>
        <div>
          <dt>Height</dt>
          <dd>{show("height", units.value, now.z, 1)}</dd>
        </div>
        <div>
          <dt>Spin</dt>
          <dd>{show("spin", units.value, (Math.abs(now.spin) * 60) / (2 * Math.PI))}</dd>
        </div>
        <div data-name="Now">
          <dt>Now</dt>
          <dd>{phase}</dd>
        </div>
      </dl>
    </div>
  );
}
