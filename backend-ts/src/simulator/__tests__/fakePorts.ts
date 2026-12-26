// Fakes for the ports of PhotoFrameSimulator, shared by simulator.test.ts (story 0006) and slideshow.test.ts
// (story 0023).

import { SimulatorClock, SimulatorView } from '../PhotoFrameSimulator';

type FakeResponse = { status: number; body: string };

export class FakeBackend {
  readonly requests: string[] = [];
  private readonly responses = new Map<string, FakeResponse>();
  private readonly brokenBodies = new Set<string>();
  private readonly held = new Map<string, Promise<void>>();
  private readonly unreachableUrls = new Set<string>();
  reachable = true;

  respond(url: string, status: number, body = ''): void {
    this.responses.set(url, { status, body });
  }

  // This URL answers, but the connection is lost while its body is being read.
  loseConnectionDuring(url: string): void {
    this.brokenBodies.add(url);
  }

  // This URL does not answer until the returned function is called.
  hold(url: string): () => void {
    let release = () => {};
    this.held.set(url, new Promise(resolve => (release = resolve)));
    return release;
  }

  // Only this URL cannot be reached.
  makeUnreachable(url: string): void {
    this.unreachableUrls.add(url);
  }

  fetch = async (url: string) => {
    this.requests.push(url);
    if (!this.reachable || this.unreachableUrls.has(url)) {
      throw new TypeError('Failed to fetch');
    }
    await this.held.get(url);
    const { status, body } = this.responses.get(url) ?? { status: 404, body: '' };
    return { ok: status >= 200 && status < 300, status, text: () => this.readBody(url, body) };
  };

  private async readBody(url: string, body: string): Promise<string> {
    if (this.brokenBodies.has(url)) {
      throw new TypeError('Connection lost');
    }
    return body;
  }
}

export class FakeStorage {
  private readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }
}

export class FakeView implements SimulatorView {
  n?: number;
  // The photo on the page, and every photo shown so far (each one is a redraw).
  photo?: string;
  readonly photosShown: string[] = [];
  // Every message shown so far, and the message currently on the page (undefined once cleared).
  readonly messages: string[] = [];
  message?: string;

  showN(n: number): void {
    this.n = n;
  }

  showPhoto(path: string): void {
    this.photo = path;
    this.photosShown.push(path);
  }

  showMessage(message: string): void {
    this.messages.push(message);
    this.message = message;
  }

  clearMessage(): void {
    this.message = undefined;
  }
}

const MINUTE = 60_000;

// Time passes only when a test says so. Like the real clock, it holds at most one wake-up.
export class FakeClock implements SimulatorClock {
  private time = 0;
  private wakeUp?: { at: number; callback: () => Promise<void> };

  now(): number {
    return this.time;
  }

  wakeUpIn(milliseconds: number, callback: () => Promise<void>): void {
    this.wakeUp = { at: this.time + Math.max(0, milliseconds), callback };
  }

  cancelWakeUp(): void {
    this.wakeUp = undefined;
  }

  // Lets the minutes pass, carrying out every wake-up that falls due, each at its own time.
  async pass(minutes: number): Promise<void> {
    const end = this.time + minutes * MINUTE;
    while (this.wakeUp && this.wakeUp.at <= end) {
      const { at, callback } = this.wakeUp;
      this.wakeUp = undefined;
      this.time = at;
      await callback();
    }
    this.time = end;
  }
}
