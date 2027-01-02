import { signal } from "@preact/signals";

/** What a visitor sees who opens the page with ?speed: how well the device keeps up. */
export const reading = signal<string[]>([]);

/** Counts the pictures of a movement, and measures what one costs when everything stands still again. */
export class Speed {
  private times: number[] = [];
  private slowest = 0;
  private said = 0;
  private cost = 0;

  constructor(private readonly size: () => { dots: number; width: number; height: number }) {}

  /** A throw starts: the slowest picture is counted from here. */
  begin(): void {
    this.times = [];
    this.slowest = 0;
  }
  /** One picture of a movement took this long, ms. */
  took(ms: number, now: number): void {
    this.times.push(ms);
    if (this.times.length > 60) this.times.shift();
    this.slowest = Math.max(this.slowest, ms);
    if (now - this.said > 500) this.say(now);
  }
  /**
   * What one picture costs the graphics chip. A screen shows 60 a second however little they cost, so the count alone
   * says nothing about the room that is left. `draw` has to come back when the picture is done. Half a second at most.
   */
  measure(draw: () => void): void {
    draw();
    const from = performance.now();
    let pictures = 0;
    while (pictures < 30 && performance.now() - from < 500) {
      draw();
      pictures++;
    }
    this.cost = (performance.now() - from) / pictures;
    this.say(performance.now());
  }

  private say(now: number): void {
    this.said = now;
    const { times, slowest, cost } = this;
    const mean = times.reduce((a, b) => a + b, 0) / (times.length || 1);
    const { dots, width, height } = this.size();
    reading.value = [
      times.length ? `${Math.round(1000 / mean)} pictures a second` : "Throw to count the pictures",
      ...(times.length ? [`slowest ${Math.round(slowest)} ms`] : []),
      ...(cost ? [`one picture costs ${cost.toFixed(1)} ms`] : []),
      `${dots === 1 ? "1 dot" : `${dots} dots`} a point, ${width} × ${height}`,
    ];
  }
}
