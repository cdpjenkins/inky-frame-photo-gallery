// The Photo Frame Simulator (story 0006): emulates the photo frame so SHOW instructions can be tested without one.
// Story 0023 adds SLIDESHOW.

import { Slideshow } from './Slideshow.js';

// The local storage key holding N, the sequence number of the last instruction the simulator consumed.
export const N_STORAGE_KEY = 'photoFrameSimulator.lastSequenceNumber';

// The local storage key holding the running slideshow, if there is one (story 0023, Rule 10).
const SLIDESHOW_STORAGE_KEY = 'photoFrameSimulator.slideshow';

// A brand-new frame has consumed no instructions, so it asks for all instructions after 0.
const FIRST_VISIT_N = 0;

export interface SimulatorResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}

export interface SimulatorStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

// Like the real frame's clock, it holds at most one wake-up: setting one replaces any earlier one.
export interface SimulatorClock {
  now(): number;
  wakeUpIn(milliseconds: number, callback: () => Promise<void>): void;
  cancelWakeUp(): void;
}

export interface SimulatorView {
  showN(n: number): void;
  showPhoto(path: string): void;
  showMessage(message: string): void;
  clearMessage(): void;
}

export interface SimulatorPorts {
  fetch(url: string): Promise<SimulatorResponse>;
  storage: SimulatorStorage;
  clock: SimulatorClock;
  view: SimulatorView;
  log(message: string): void;
}

interface Instruction {
  sequenceNumber: number;
  text: string;
}

// The /instructions response (story 0001): one instruction per line, as "<seq> <text>".
function parseInstructions(body: string): Instruction[] {
  return body
    .split('\n')
    .map(line => line.match(/^(\d+) (.*)$/))
    .filter((match): match is RegExpMatchArray => match !== null)
    .map(([, sequenceNumber, text]) => ({ sequenceNumber: Number(sequenceNumber), text }));
}

// A SHOW instruction is "SHOW <path>"; returns the path, or undefined if the text is not a SHOW.
function showPathOf(text: string): string | undefined {
  return text.match(/^SHOW (\S+)$/)?.[1];
}

// A SLIDESHOW instruction is "SLIDESHOW <minutes>" (story 0023). Returns the minutes, or undefined if the
// text is not a SLIDESHOW. The limits are the backend's (src/instructions/slideshowInstruction.ts), which the simulator
// cannot import: its code is compiled separately, for the browser.
function slideshowMinutesOf(text: string): number | undefined {
  const minutes = text.match(/^SLIDESHOW (\d+)$/)?.[1];
  return minutes !== undefined && Number(minutes) >= 1 && Number(minutes) <= 240 ? Number(minutes) : undefined;
}

export class PhotoFrameSimulator {
  private slideshow?: Slideshow;
  private lastFetch: Promise<void> = Promise.resolve();

  constructor(private readonly ports: SimulatorPorts) {}

  start(): void {
    this.ports.view.showN(this.storedN());
    this.resumeSlideshow();
  }

  private resumeSlideshow(): void {
    const stored = this.ports.storage.getItem(SLIDESHOW_STORAGE_KEY);
    if (stored === null) {
      return;
    }
    this.slideshow = new Slideshow(JSON.parse(stored));
    this.ports.view.showPhoto(this.slideshow.photo);
    this.sleep(this.slideshow);
  }

  private storeSlideshow(slideshow: Slideshow): void {
    this.ports.storage.setItem(SLIDESHOW_STORAGE_KEY, JSON.stringify(slideshow.state));
  }

  // The user can click Fetch while an automatic check is still being carried out. One waits for the other, so that
  // instructions are always carried out in order.
  fetchInstructions(): Promise<void> {
    const thisFetch = this.lastFetch.then(() => this.fetchAndCarryOut());
    this.lastFetch = thisFetch.catch(() => {});
    return thisFetch;
  }

  private async fetchAndCarryOut(): Promise<void> {
    const instructions = await this.fetchNewInstructions();
    if (instructions === undefined) {
      return;
    }

    this.consume(instructions);
    await this.carryOut(instructions);
  }

  // Rule 6: Reset makes the simulator behave like a brand-new frame again.
  reset(): void {
    this.setN(FIRST_VISIT_N);
  }

  // Asks the backend for the instructions after N. If the fetch fails, a message is shown and undefined is returned,
  // so that nothing is consumed or carried out (Rules 7 and 10). If it succeeds, any earlier message is cleared
  // (Rule 10).
  private async fetchNewInstructions(): Promise<Instruction[] | undefined> {
    let response: SimulatorResponse;
    let body: string;
    try {
      response = await this.ports.fetch(`/instructions?after=${this.storedN()}`);
      body = await response.text();
    } catch {
      this.ports.view.showMessage('Could not reach the backend');
      return undefined;
    }
    if (!response.ok) {
      this.ports.view.showMessage(`Could not fetch instructions (${response.status})`);
      return undefined;
    }
    this.ports.view.clearMessage();
    return parseInstructions(body);
  }

  // Rule 6: N is kept in local storage and displayed on the page; a first visit has none stored yet.
  private storedN(): number {
    const stored = this.ports.storage.getItem(N_STORAGE_KEY);
    return stored === null ? FIRST_VISIT_N : Number(stored);
  }

  private setN(n: number): void {
    this.ports.storage.setItem(N_STORAGE_KEY, String(n));
    this.ports.view.showN(n);
  }

  // Rule 7: once fetched, instructions are consumed: N becomes the highest sequence number among them, whether or
  // not each one is carried out successfully. An empty response consumes nothing, so N is unchanged.
  private consume(instructions: Instruction[]): void {
    if (instructions.length === 0) {
      return;
    }
    this.setN(Math.max(...instructions.map(instruction => instruction.sequenceNumber)));
  }

  // Rule 8: of the SHOW and SLIDESHOW instructions in one response, only the last is carried out (story 0023, Rule 8).
  // Rule 9: an instruction the simulator does not know is ignored, with a warning.
  private async carryOut(instructions: Instruction[]): Promise<void> {
    let carryOutLast: (() => Promise<void>) | undefined;
    for (const instruction of instructions) {
      const showPath = showPathOf(instruction.text);
      const slideshowMinutes = slideshowMinutesOf(instruction.text);
      if (showPath !== undefined) {
        carryOutLast = () => this.showPhoto(showPath);
      } else if (slideshowMinutes !== undefined) {
        carryOutLast = () => this.startSlideshow(slideshowMinutes);
      } else {
        this.ports.log(`Ignoring unknown instruction ${instruction.sequenceNumber}: ${instruction.text}`);
      }
    }

    await carryOutLast?.();
  }

  // Carries out a SLIDESHOW instruction: downloads every selected photo, then displays the first. Photos that cannot be
  // downloaded are left out. If there is nothing to display, nothing changes (story 0023, Rules 4 and 5).
  private async startSlideshow(minutes: number): Promise<void> {
    const selected = await this.fetchSelectedPhotos();
    if (selected === undefined) {
      return;
    }
    if (selected.length === 0) {
      this.ports.view.showMessage('Could not start the slideshow: no photos are selected');
      return;
    }
    const photos: string[] = [];
    for (const photo of selected) {
      if (await this.download(photo)) {
        photos.push(photo);
      }
    }
    if (photos.length === 0) {
      return;
    }
    this.slideshow = Slideshow.start(photos, minutes, this.ports.clock.now());
    this.storeSlideshow(this.slideshow);
    this.ports.view.showPhoto(this.slideshow.photo);
    this.sleep(this.slideshow);
  }

  // Returns the paths of the selected photos. If they cannot be fetched, a message is shown and undefined is returned.
  private async fetchSelectedPhotos(): Promise<string[] | undefined> {
    let list: SimulatorResponse;
    let body: string;
    try {
      list = await this.ports.fetch('/list');
      body = await list.text();
    } catch {
      this.ports.view.showMessage('Could not fetch the list of photos: could not reach the backend');
      return undefined;
    }
    if (!list.ok) {
      this.ports.view.showMessage(`Could not fetch the list of photos (${list.status})`);
      return undefined;
    }
    return body.split('\n').filter(photo => photo !== '');
  }

  private sleep(slideshow: Slideshow): void {
    const { clock } = this.ports;
    clock.wakeUpIn(slideshow.untilNextWakeUp(clock.now()), () => this.wakeUp());
  }

  // During a slideshow, the simulator checks for instructions each time it wakes up. The slideshow may have been ended
  // or replaced by the time the check is done; if not, the photo is changed if that is due (story 0023, Rule 9).
  private async wakeUp(): Promise<void> {
    await this.fetchInstructions();
    const slideshow = this.slideshow;
    if (slideshow === undefined) {
      return;
    }
    if (slideshow.isChangeDue(this.ports.clock.now())) {
      this.changePhoto(slideshow);
    }
    this.sleep(slideshow);
  }

  // A slideshow of one photo does not redraw it (story 0023, Rule 6).
  private changePhoto(slideshow: Slideshow): void {
    const previousPhoto = slideshow.photo;
    slideshow.changePhoto(this.ports.clock.now());
    this.storeSlideshow(slideshow);
    if (slideshow.photo !== previousPhoto) {
      this.ports.view.showPhoto(slideshow.photo);
    }
  }

  // Carries out a SHOW instruction: downloads the photo, then displays it (Rule 8). If the download fails, the
  // currently displayed photo stays and a message is shown (Rule 10).
  private async showPhoto(path: string): Promise<void> {
    if (await this.download(path)) {
      this.ports.view.showPhoto(path);
      this.endSlideshow();
    }
  }

  private endSlideshow(): void {
    this.slideshow = undefined;
    this.ports.storage.removeItem(SLIDESHOW_STORAGE_KEY);
    this.ports.clock.cancelWakeUp();
  }

  // Returns whether the photo was downloaded. If it was not, a message is shown.
  private async download(path: string): Promise<boolean> {
    let photo: SimulatorResponse;
    try {
      photo = await this.ports.fetch(path);
    } catch {
      this.ports.view.showMessage(`Could not download ${path}: could not reach the backend`);
      return false;
    }
    if (!photo.ok) {
      this.ports.view.showMessage(`Could not download ${path} (${photo.status})`);
    }
    return photo.ok;
  }
}
