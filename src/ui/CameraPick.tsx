import { asked, myPlace } from "../state/look";
import { type CameraMode, camera, isOwn, type OwnMode } from "../state/store";
import { LineSettings, ThrowerSwitch } from "./Lines";
import { phone } from "./layout";
import { Down, Popover } from "./Popover";
import { Segmented } from "./Segmented";

const READY: readonly (readonly [Exclude<CameraMode, OwnMode>, string])[] = [
  ["flight", "Flight"],
  ["tee", "Tee"],
  ["close", "Close"],
  ["side", "Side"],
  ["above", "Above"],
];
const OWN: readonly (readonly [OwnMode, string])[] = [
  ["stay", "Stay"],
  ["look", "Look"],
  ["follow", "Follow"],
];
const SAYS: Record<CameraMode, string> = {
  flight: "Flies after the disc, above it",
  tee: "The whole flight from behind the tee",
  close: "Right behind the disc",
  side: "From the side: height and glide. Trees in front are left out",
  above: "From above: turn and fade",
  stay: "Yours: locked in place",
  look: "Yours: locked in place, turns after the disc",
  follow: "Yours: flies along with the disc",
};
const nameOf = (m: CameraMode) => [...READY, ...OWN].find(([k]) => k === m)![1];
const set = (m: CameraMode) => (camera.value = m);
const wish = (what: typeof asked.value) => () => (asked.value = what);

/** Ready-made cameras, the visitor's own one, and the way back to a picture with every throw in it. */
export function CameraPick() {
  return phone.value ? <Menu /> : <Dock />;
}

/** Keeps one place the visitor liked, and goes back to it. */
function MyPlace() {
  return (
    <div class="menu-pair">
      <button type="button" onClick={wish("keep")}>
        Keep this view
      </button>
      <button type="button" disabled={!myPlace.value} onClick={wish("mine")}>
        Go to my view
      </button>
    </div>
  );
}

function Dock() {
  const mode = camera.value;
  return (
    <div class="cameras">
      <div class="tray">
        <div class="segmented" role="group" aria-label="Camera">
          {READY.map(([m, name]) => (
            <button key={m} type="button" aria-pressed={m === mode} title={SAYS[m]} onClick={() => set(m)}>
              {name}
            </button>
          ))}
        </div>
        <Popover
          label={
            <>
              {isOwn(mode) ? nameOf(mode) : "Yours"}
              <Down />
            </>
          }
          says="Your own camera"
          lit={isOwn(mode)}
        >
          {() => (
            <>
              <Segmented label="Your own camera" value={mode} options={OWN} onChange={set} />
              <p>{isOwn(mode) ? SAYS[mode] : "Take hold of the picture and the camera is yours."}</p>
              <MyPlace />
              <dl class="ways">
                <dt>Drag</dt>
                <dd>Turn</dd>
                <dt>Right button, or Shift</dt>
                <dd>Move</dd>
                <dt>Wheel, or two fingers</dt>
                <dd>Nearer, farther</dd>
                <dt>Double click</dt>
                <dd>Go to that spot</dd>
              </dl>
            </>
          )}
        </Popover>
        <span class="gap" />
        <button type="button" class="glass step" aria-label="Farther away" onClick={wish("farther")}>
          −
        </button>
        <button type="button" class="glass step" aria-label="Nearer" onClick={wish("nearer")}>
          +
        </button>
        <button
          type="button"
          class="glass"
          title="Brings every throw you see into the picture"
          onClick={wish("fit")}
        >
          Fit
        </button>
      </div>
    </div>
  );
}

/** On a phone one button with the name of the camera. The own one has its three settings beside it, one tap away. */
function Menu() {
  const mode = camera.value;
  return (
    <div class="cameras">
      {isOwn(mode) && <Segmented label="Your own camera" value={mode} options={OWN} onChange={set} />}
      <Popover
        label={
          <>
            {isOwn(mode) ? "View" : nameOf(mode)}
            <Down />
          </>
        }
      >
        {() => (
          <>
            <div class="menu-part">
              <Segmented label="Camera" value={mode} options={READY} onChange={set} />
              <Segmented label="Your own camera" value={mode} options={OWN} onChange={set} />
              <p>{SAYS[mode]}</p>
              <button type="button" onClick={wish("fit")}>
                Fit every throw in
              </button>
              <MyPlace />
              <ThrowerSwitch />
            </div>
            <div class="menu-part">
              <h3>Lines</h3>
              <LineSettings />
            </div>
          </>
        )}
      </Popover>
    </div>
  );
}
