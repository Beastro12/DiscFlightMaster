/** The number keypad of an iPhone has no minus. Shown on touch screens, beside boxes that can go below zero. */
export function SignButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      class="flip-sign"
      aria-label={`Plus or minus: ${label.toLowerCase()}`}
      // the box keeps the focus and what was typed into it
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      ±
    </button>
  );
}
export const flipped = (text: string): string =>
  /^\s*[-\u2212]/.test(text) ? text.replace(/^\s*[-\u2212]/, "") : `-${text.trim()}`;
