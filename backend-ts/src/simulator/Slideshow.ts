// A running slideshow (story 0023): which photo is displayed, which comes next, and when. It knows nothing about the
// page, the network or the clock; times are in milliseconds, and the caller says what time it is.

const MINUTE = 60_000;

// Rule 9: during a slideshow, instructions are checked for at least this often.
const MINUTES_BETWEEN_CHECKS = 5;

export interface SlideshowState {
  photos: string[];
  position: number;
  minutes: number;
  nextChangeAt: number;
}

export class Slideshow {
  constructor(readonly state: SlideshowState) {}

  static start(photos: string[], minutes: number, now: number): Slideshow {
    return new Slideshow({ photos, position: 0, minutes, nextChangeAt: now + minutes * MINUTE });
  }

  get photo(): string {
    return this.state.photos[this.state.position];
  }

  isChangeDue(now: number): boolean {
    return now >= this.state.nextChangeAt;
  }

  // Rule 6: photos are shown in list order, then repeat.
  changePhoto(now: number): void {
    this.state.position = (this.state.position + 1) % this.state.photos.length;
    this.state.nextChangeAt = now + this.state.minutes * MINUTE;
  }

  // How long to sleep before the next check for instructions or change of photo, whichever comes first.
  untilNextWakeUp(now: number): number {
    return Math.min(this.state.nextChangeAt - now, MINUTES_BETWEEN_CHECKS * MINUTE);
  }
}
