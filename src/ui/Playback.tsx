import { difference } from "../state/difference";
import { sampleAt } from "../state/sampling";
import { activeRun, duration, playing, rate, seek, time, togglePlay, units } from "../state/store";
import { show } from "../state/units";
import { Segmented } from "./Segmented";

/** seconds per slider step */
const STEP = 0.01;

/** Play, scrub and speed. Also reads out the disc at this moment, in text. */
export function Playback() {
  const { flight, start } = activeRun.value;
  const now = sampleAt(flight, time.value);
  const land = flight.samples[flight.landIndex]!.t;
  const phase =
    time.value === 0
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
        options={[
          ["1", "1×"],
          ["0.5", "½×"],
          ["0.1", "⅒×"],
        ]}
        onChange={(r) => (rate.value = Number(r))}
      />
      <p class="short-result">
        <strong>{show("distance", units.value, flight.summary.carryM)}</strong>
        {start && difference(start.summary, flight.summary, units.value)}
      </p>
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
        <div>
          <dt>Now</dt>
          <dd>{phase}</dd>
        </div>
      </dl>
    </div>
  );
}
