import { useId } from "preact/hooks";
import { HEAD, HEAD_PLACE, MASTER, STAMP_NAME } from "./emblem";

interface Props {
  color: string;
  ink: string;
  size: number;
  /** flight numbers on the stamp. Without them only his head is drawn, for small sizes */
  numbers?: string;
}

/** The disc from above. With numbers it has the true sizes: the stamp ends where the 2.2 cm wide rim begins. */
export function DiscFace({ color, ink, size, numbers }: Props) {
  const id = useId();
  return (
    <svg class="disc-face" viewBox="-256 -256 512 512" width={size} height={size} aria-hidden="true">
      <circle r="254" fill={color} />
      <circle r="199" fill="none" stroke="#000" stroke-opacity="0.2" stroke-width="4" />
      <g transform={numbers ? "scale(0.75)" : HEAD_PLACE}>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="-256" y="-256" width="512" height="512">
          {(numbers ? MASTER : HEAD).map(({ d, gap, cut }) => (
            <path
              d={d}
              fill={cut ? "#000" : "#fff"}
              stroke={gap ? "#000" : "none"}
              stroke-width={2 * gap}
              stroke-linejoin="round"
              paint-order="stroke"
            />
          ))}
        </mask>
        <rect x="-256" y="-256" width="512" height="512" fill={ink} mask={`url(#${id}m)`} />
        {numbers && (
          <g fill={ink} class="disc-text">
            <path id={`${id}t`} d="M-207 0A207 207 0 0 1 207 0" fill="none" />
            <path id={`${id}b`} d="M-237 0A237 237 0 0 0 237 0" fill="none" />
            <text>
              <textPath href={`#${id}t`} startOffset="50%">
                {STAMP_NAME}
              </textPath>
            </text>
            <text>
              <textPath href={`#${id}b`} startOffset="50%">
                {numbers}
              </textPath>
            </text>
          </g>
        )}
      </g>
    </svg>
  );
}
