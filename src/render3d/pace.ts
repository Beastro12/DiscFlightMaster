/** Under ten pictures a second nobody can use the field, milliseconds a picture */
const CRAWL = 100;
/** as fast as a screen takes them, and how many of those in a row show that the trouble is over */
const QUICK = 20;
const PROVEN = 90;
/** after a second fall it is not worth trying again for a long time */
const LONGER = 8;

/**
 * Tells a computer without a graphics chip from every other device. Such a one gets a poor picture, or it could not be
 * used at all. Everybody else gets all there is, always: the field is made for a good phone.
 *
 * It only hears of pictures that had to keep up, and how long they took from the moment they were wanted. A finger that
 * rests on the glass is no slow picture.
 */
export class Pace {
  poor = false;
  private last: number[] = [];
  private quick = 0;
  private need = PROVEN;

  /** One picture took this long, ms. True when the next ones are drawn the other way. */
  took(ms: number): boolean {
    this.quick = ms <= QUICK ? this.quick + 1 : 0;
    this.last = [...this.last.slice(-4), ms];
    const crawls = this.last.filter((v) => v > CRAWL).length >= 4;
    if (this.poor ? this.quick < this.need : !crawls) return false;
    if (this.poor) this.need *= LONGER;
    this.poor = !this.poor;
    this.last = [];
    this.quick = 0;
    return true;
  }
}
