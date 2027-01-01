import { shareHash } from "../state/store";

const ISSUES = "https://github.com/Beastro12/DiscFlightMaster/issues/new";
/** The questions that make a report useful, with the throws as a link so that they can be thrown again. */
const report = () => {
  const link = `${location.origin}${location.pathname}#${shareHash.value}`;
  const body = `What I expected, and how I know (my own throws, a video, a measurement):


What the app showed:


My throws (this link opens them):
${link}
`;
  return `${ISSUES}?title=${encodeURIComponent("This flight looks wrong: ")}&body=${encodeURIComponent(body)}`;
};

/** A way to say what is wrong. Nothing is sent from here: it opens a form at GitHub, filled in. */
export function Feedback() {
  return (
    <div class="feedback">
      <a
        class="button"
        href={ISSUES}
        target="_blank"
        rel="noopener"
        // filled in at the moment of the tap, with the throws of that moment
        onClick={(e) => (e.currentTarget.href = report())}
      >
        Does a flight look wrong? Tell us
      </a>
      <p class="hint">
        Opens a form at GitHub with your throws in it. No account there? Press Share link and send it to
        whoever showed you this page.
      </p>
    </div>
  );
}
