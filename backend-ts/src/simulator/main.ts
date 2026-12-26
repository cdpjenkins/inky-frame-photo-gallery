// Browser adapter for the Photo Frame Simulator (story 0006): connects the page, local storage, fetch and the
// console to PhotoFrameSimulator. Compiled for the browser by `npm run build:simulator`.

import { PhotoFrameSimulator, SimulatorClock, SimulatorView } from './PhotoFrameSimulator.js';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (found === null) {
    throw new Error(`Simulator page is missing #${id}`);
  }
  return found as T;
}

const nDisplay = element<HTMLElement>('simulator-n');
const photo = element<HTMLImageElement>('simulator-photo');
const message = element<HTMLElement>('simulator-message');

// The photos downloaded since the page was opened, as object URLs, so that they can be displayed when the backend
// cannot be reached (story 0023, Rule 9). They stand in for the photos on the real frame's SD card.
const downloadedPhotos = new Map<string, string>();

// A request that gets no answer counts as failed after this long, so that it cannot hold up a slideshow for ever.
const REQUEST_TIMEOUT_MS = 30_000;

async function fetchAndKeepPhotos(url: string): Promise<Response> {
  const response = await window.fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (response.ok && url.startsWith('/images/')) {
    const downloaded = URL.createObjectURL(await response.blob());
    URL.revokeObjectURL(downloadedPhotos.get(url) ?? '');
    downloadedPhotos.set(url, downloaded);
  }
  return response;
}

const view: SimulatorView = {
  showN(n) {
    nDisplay.textContent = String(n);
  },
  showPhoto(path) {
    // After a reload, a resumed slideshow's photos have not been downloaded by this page.
    photo.src = downloadedPhotos.get(path) ?? path;
    photo.alt = path;
    photo.hidden = false;
  },
  showMessage(text) {
    message.textContent = text;
  },
  clearMessage() {
    message.textContent = '';
  },
};

let wakeUpTimer: number | undefined;

const clock: SimulatorClock = {
  now: () => Date.now(),
  wakeUpIn(milliseconds, callback) {
    window.clearTimeout(wakeUpTimer);
    wakeUpTimer = window.setTimeout(callback, milliseconds);
  },
  cancelWakeUp() {
    window.clearTimeout(wakeUpTimer);
  },
};

const simulator = new PhotoFrameSimulator({
  fetch: fetchAndKeepPhotos,
  storage: window.localStorage,
  clock,
  view,
  log: text => console.log(text),
});

element<HTMLButtonElement>('simulator-fetch').addEventListener('click', () => simulator.fetchInstructions());
element<HTMLButtonElement>('simulator-reset').addEventListener('click', () => simulator.reset());

simulator.start();
