import { type CoachTab, openTab } from "../state/store";
import { ForIt } from "./Controls";
import { Farthest } from "./Farthest";
import { PullStart } from "./Pull";
import { Segmented } from "./Segmented";
import { Mine, Shots } from "./Shots";
import { WorkOn } from "./WorkOn";

const PARTS: readonly (readonly [CoachTab, string])[] = [
  ["shots", "Which shot"],
  ["far", "Farthest"],
  ["work", "Work on"],
  ["reach", "Reach a spot"],
  ["mine", "My numbers"],
];

/** All that helps to choose a throw or to get better, in one place. */
export function Coach({ part }: { part: CoachTab }) {
  return (
    <div class="coach">
      <Segmented label="What the coach helps with" value={part} options={PARTS} onChange={openTab} />
      {part === "shots" && <Shots />}
      {part === "far" && <Farthest />}
      {part === "work" && <WorkOn />}
      {part === "reach" && (
        <>
          <PullStart />
          <ForIt />
        </>
      )}
      {part === "mine" && <Mine />}
    </div>
  );
}
