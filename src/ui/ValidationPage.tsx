import { Fit } from "./validation/Fit";
import { OwnThrows } from "./validation/OwnThrows";
import { Published } from "./validation/Published";
import { Sources } from "./validation/Sources";
import { Verdict } from "./validation/Verdict";
import "./validation.css";

/** What the model is worth: checked against published throws, then against the visitor's own. */
export function ValidationPage() {
  return (
    <div class="accuracy">
      <Verdict />
      <Published />
      <OwnThrows />
      <Fit />
      <Sources />
    </div>
  );
}
