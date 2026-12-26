// Test list for story 0023: Slideshow instruction, Photo Frame Simulator part (Rules 3-10)
// (stories/done/0023-slideshow-instruction.md). Backend behaviour (Rules 1-2) is in
// src/routes/__tests__/slideshowInstruction.test.ts.
//
// These tests drive PhotoFrameSimulator through fake ports, as simulator.test.ts does (see its header for the terms
// "Fetch", "Response", "Displayed photo", "Message shown", "Warning logged" and "Reload"). They also need a fake
// clock, so that minutes can pass instantly.
//
// Terms:
// - cat, dog, fish and bird are /images/cat.jpg and so on.
// - "/list is X, Y" = GET /list returns those photos, in that order.
// - "Slideshow of X, Y every M" = a running slideshow, started by a response containing SLIDESHOW M, displaying X.
// - "Check" = the simulator requests /instructions by itself.
//
// Chosen readings, where the story does not say:
// - When SLIDESHOW does not start, or a photo is left out, a message is shown, as for a failed SHOW (story 0006,
//   Rule 10).
// - When a change is due, the check comes first. If it brings a SHOW or SLIDESHOW that succeeds, that is displayed
//   instead of the next photo.
// - Automatic checks happen only during a slideshow. "Fetch instructions" still works during one, and does not move
//   the time of the next change.
// - After a reload, the photo that was on screen is displayed again and the next change is still due at its original
//   time. If that time passed while the page was closed, the next photo is displayed straight away (only one change,
//   however long the page was closed).
// - A malformed SLIDESHOW (e.g. one stored before this story) is ignored as an unknown instruction.
// - "Reset N to 0" only resets N: a running slideshow carries on.
//
// Not covered here: the fake view records only a path, so these tests cannot show that the browser really displays a
// downloaded photo while the backend is unreachable. The adapter in main.ts does that; check it in a real browser.

import { N_STORAGE_KEY, PhotoFrameSimulator } from '../PhotoFrameSimulator';
import { FakeBackend, FakeClock, FakeStorage, FakeView } from './fakePorts';

const CAT = '/images/cat.jpg';
const DOG = '/images/dog.jpg';
const FISH = '/images/fish.jpg';
const BIRD = '/images/bird.jpg';

let backend: FakeBackend;
let storage: FakeStorage;
let clock: FakeClock;
let view: FakeView;
let logged: string[];

function openSimulator(): PhotoFrameSimulator {
  view = new FakeView();
  const simulator = new PhotoFrameSimulator({
    fetch: backend.fetch,
    storage,
    clock,
    view,
    log: message => logged.push(message),
  });
  simulator.start();
  return simulator;
}

function storedN(): number {
  return Number(storage.getItem(N_STORAGE_KEY) ?? '0');
}

// The next fetch of /instructions, whether automatic or by the user, receives these instructions.
function nextInstructions(...texts: string[]): void {
  const n = storedN();
  backend.respond(`/instructions?after=${n}`, 200, texts.map((text, i) => `${n + 1 + i} ${text}`).join('\n'));
  backend.respond(`/instructions?after=${n + texts.length}`, 200, '');
}

async function receive(simulator: PhotoFrameSimulator, ...texts: string[]): Promise<void> {
  nextInstructions(...texts);
  await simulator.fetchInstructions();
}

function listIs(...photos: string[]): void {
  backend.respond('/list', 200, photos.join('\n'));
}

// The page is closed, and its wake-up with it; a new one opens with the same local storage.
function reload(): PhotoFrameSimulator {
  clock.cancelWakeUp();
  return openSimulator();
}

async function slideshowOf(photos: string[], minutes: number): Promise<PhotoFrameSimulator> {
  const simulator = openSimulator();
  listIs(...photos);
  await receive(simulator, `SLIDESHOW ${minutes}`);
  return simulator;
}

// Given: bird is displayed because of a SHOW, and no slideshow is running.
async function birdDisplayed(): Promise<PhotoFrameSimulator> {
  const simulator = openSimulator();
  await receive(simulator, `SHOW ${BIRD}`);
  expect(view.photo).toBe(BIRD);
  return simulator;
}

function checks(): string[] {
  return backend.requests.filter(url => url.startsWith('/instructions'));
}

// Longer than any slideshow interval used here: nothing on the page changes, and the simulator checks nothing.
async function expectNoSlideshowRunning(): Promise<void> {
  const photosShown = [...view.photosShown];
  const checksSoFar = checks().length;
  await clock.pass(240);
  expect(view.photosShown).toEqual(photosShown);
  expect(checks()).toHaveLength(checksSoFar);
}

beforeEach(() => {
  backend = new FakeBackend();
  for (const photo of [CAT, DOG, FISH, BIRD]) {
    backend.respond(photo, 200);
  }
  storage = new FakeStorage();
  clock = new FakeClock();
  logged = [];
});

describe('Photo Frame Simulator slideshow (story 0023)', () => {
  // Rule 4: starting
  it('/list is cat; Fetch, response "7 SLIDESHOW 60" -> cat displayed straight away, no warning logged', async () => {
    await slideshowOf([CAT], 60);

    expect(view.photo).toBe(CAT);
    expect(logged).toEqual([]);
  });

  it('/list is cat, dog, fish; Fetch, response "7 SLIDESHOW 60" -> cat, dog and fish are all downloaded, cat displayed', async () => {
    await slideshowOf([CAT, DOG, FISH], 60);

    expect(backend.requests).toEqual(expect.arrayContaining([CAT, DOG, FISH]));
    expect(view.photo).toBe(CAT);
  });


  // Rule 6: changing
  it('slideshow of cat, dog, fish every 5; 5 minutes pass -> dog displayed', async () => {
    await slideshowOf([CAT, DOG, FISH], 5);

    await clock.pass(5);

    expect(view.photo).toBe(DOG);
  });

  it('slideshow of cat, dog, fish every 5; 10 then 15 minutes pass -> fish displayed, then cat again', async () => {
    await slideshowOf([CAT, DOG, FISH], 5);

    await clock.pass(10);
    expect(view.photo).toBe(FISH);

    await clock.pass(5);
    expect(view.photo).toBe(CAT);
  });

  it('slideshow of cat only every 5; 5 minutes pass -> cat is not displayed a second time (no redraw)', async () => {
    await slideshowOf([CAT], 5);

    await clock.pass(5);

    expect(view.photosShown).toEqual([CAT]);
  });


  // Rule 5: nothing to show
  it('bird displayed, /list is empty; Fetch, response "7 SLIDESHOW 60" -> bird still displayed, message shown, no slideshow running', async () => {
    const simulator = await birdDisplayed();
    listIs();

    await receive(simulator, 'SLIDESHOW 60');

    expect(view.photo).toBe(BIRD);
    expect(view.message).toBeTruthy();
    await expectNoSlideshowRunning();
  });

  it('bird displayed, /list returns 500; Fetch, response "7 SLIDESHOW 60" -> bird still displayed, message shown, no slideshow running', async () => {
    const simulator = await birdDisplayed();
    backend.respond('/list', 500, 'Internal Server Error');

    await receive(simulator, 'SLIDESHOW 60');

    expect(view.photo).toBe(BIRD);
    expect(view.message).toBeTruthy();
    await expectNoSlideshowRunning();
  });

  it('bird displayed, the backend becomes unreachable before /list is fetched -> bird still displayed, message shown, no slideshow running', async () => {
    const simulator = await birdDisplayed();
    backend.makeUnreachable('/list');

    await receive(simulator, 'SLIDESHOW 60');

    expect(view.photo).toBe(BIRD);
    expect(view.message).toBeTruthy();
    await expectNoSlideshowRunning();
  });


  // Rule 4: photos that fail to download
  it('/list is cat, dog, fish and dog returns 404; slideshow every 5 -> cat, fish, cat; message shown', async () => {
    backend.respond(DOG, 404);
    await slideshowOf([CAT, DOG, FISH], 5);
    expect(view.photo).toBe(CAT);
    expect(view.message).toBeTruthy();

    await clock.pass(5);
    expect(view.photo).toBe(FISH);

    await clock.pass(5);
    expect(view.photo).toBe(CAT);
  });

  it('/list is cat, dog, fish and the backend cannot be reached while downloading dog -> cat, fish, cat; message shown', async () => {
    backend.makeUnreachable(DOG);
    await slideshowOf([CAT, DOG, FISH], 5);
    expect(view.photo).toBe(CAT);
    expect(view.message).toBeTruthy();

    await clock.pass(5);
    expect(view.photo).toBe(FISH);

    await clock.pass(5);
    expect(view.photo).toBe(CAT);
  });

  it('bird displayed, /list is cat, dog and both return 404 -> bird still displayed, message shown, no slideshow running', async () => {
    const simulator = await birdDisplayed();
    listIs(CAT, DOG);
    backend.respond(CAT, 404);
    backend.respond(DOG, 404);

    await receive(simulator, 'SLIDESHOW 60');

    expect(view.photo).toBe(BIRD);
    expect(view.message).toBeTruthy();
    await expectNoSlideshowRunning();
  });


  // Rule 9: checking for instructions
  it('slideshow every 1, N is 7; 1 minute passes -> GET /instructions?after=7 is requested without clicking Fetch', async () => {
    storage.setItem(N_STORAGE_KEY, '6');
    await slideshowOf([CAT, DOG], 1);

    await clock.pass(1);

    expect(checks()).toEqual(['/instructions?after=6', '/instructions?after=7']);
  });

  it('slideshow of cat, dog every 7; 5 minutes pass -> one check, cat still displayed; 2 more pass -> a second check, dog displayed', async () => {
    await slideshowOf([CAT, DOG], 7);
    expect(checks()).toHaveLength(1);

    await clock.pass(5);
    expect(checks()).toHaveLength(2);
    expect(view.photo).toBe(CAT);

    await clock.pass(2);
    expect(checks()).toHaveLength(3);
    expect(view.photo).toBe(DOG);
  });


  // Rule 7: ending
  it('slideshow of cat, dog every 5; a check brings "8 SHOW /images/bird.jpg" -> bird displayed, and still displayed 5 minutes later', async () => {
    await slideshowOf([CAT, DOG], 5);
    nextInstructions(`SHOW ${BIRD}`);

    await clock.pass(5);
    expect(view.photo).toBe(BIRD);

    await clock.pass(5);
    expect(view.photo).toBe(BIRD);
  });

  it('slideshow has been ended by a SHOW; 10 minutes pass -> no more checks', async () => {
    const simulator = await slideshowOf([CAT, DOG], 5);
    await clock.pass(2);
    await receive(simulator, `SHOW ${BIRD}`);
    const checksSoFar = checks().length;

    await clock.pass(10);

    expect(checks()).toHaveLength(checksSoFar);
  });

  it('slideshow of cat, dog every 5; a check brings a SHOW for bird, which returns 404 -> dog displayed, and the slideshow carries on', async () => {
    await slideshowOf([CAT, DOG], 5);
    backend.respond(BIRD, 404);
    nextInstructions(`SHOW ${BIRD}`);

    await clock.pass(5);
    expect(view.photo).toBe(DOG);

    await clock.pass(5);
    expect(view.photo).toBe(CAT);
  });


  // Rule 8: several in one response
  it('/list is dog, fish; Fetch, response "8 SLIDESHOW 60\\n9 SHOW /images/cat.jpg" -> cat displayed, no slideshow running, /list not requested', async () => {
    const simulator = openSimulator();
    listIs(DOG, FISH);

    await receive(simulator, 'SLIDESHOW 60', `SHOW ${CAT}`);

    expect(view.photo).toBe(CAT);
    expect(backend.requests).not.toContain('/list');
    await expectNoSlideshowRunning();
  });


  // Rule 10: reloading
  it('slideshow of cat, dog, fish every 5 is displaying dog; reload -> dog displayed', async () => {
    await slideshowOf([CAT, DOG, FISH], 5);
    await clock.pass(5);

    reload();

    expect(view.photo).toBe(DOG);
  });

  it('slideshow of cat, dog, fish every 5 is displaying dog; reload after 2 minutes -> fish displayed 3 minutes after the reload', async () => {
    await slideshowOf([CAT, DOG, FISH], 5);
    await clock.pass(7);

    reload();
    expect(view.photo).toBe(DOG);

    await clock.pass(3);
    expect(view.photo).toBe(FISH);
  });

  it('slideshow has been ended by a SHOW; reload, 10 minutes pass -> the slideshow does not resume', async () => {
    const simulator = await slideshowOf([CAT, DOG], 5);
    await receive(simulator, `SHOW ${BIRD}`);

    reload();

    expect(view.photo).toBeUndefined();
    await expectNoSlideshowRunning();
  });


  // A SLIDESHOW the backend would reject is an unknown instruction (story 0006, Rule 9)
  it('Fetch, response "7 SLIDESHOW 0" -> nothing displayed, warning logged', async () => {
    await slideshowOf([CAT, DOG], 0);

    expect(view.photo).toBeUndefined();
    expect(logged).toHaveLength(1);
  });

  // Found in review: a failure part-way through a response, and overlapping fetches
  it('slideshow of cat, dog every 5; the connection is lost while a check is read -> dog displayed, message shown, and the slideshow carries on', async () => {
    await slideshowOf([CAT, DOG], 5);
    backend.loseConnectionDuring(`/instructions?after=${storedN()}`);

    await clock.pass(5);
    expect(view.photo).toBe(DOG);
    expect(view.message).toBeTruthy();

    await clock.pass(5);
    expect(view.photo).toBe(CAT);
  });

  it('slideshow of cat, dog every 5; a check brings a SLIDESHOW, and the connection is lost while /list is read -> dog displayed, message shown', async () => {
    await slideshowOf([CAT, DOG], 5);
    nextInstructions('SLIDESHOW 60');
    backend.loseConnectionDuring('/list');

    await clock.pass(5);

    expect(view.photo).toBe(DOG);
    expect(view.message).toBeTruthy();
  });

  it('a check brings a SLIDESHOW; while its photo downloads, the user clicks Fetch and receives a SHOW for bird -> bird displayed, no slideshow running', async () => {
    const simulator = await slideshowOf([CAT, DOG], 5);
    listIs(FISH);
    nextInstructions('SLIDESHOW 5');
    backend.respond(`/instructions?after=${storedN() + 1}`, 200, `${storedN() + 2} SHOW ${BIRD}`);
    const finishDownload = backend.hold(FISH);

    const check = clock.pass(5);
    await new Promise(setImmediate);
    const userFetch = simulator.fetchInstructions();
    await new Promise(setImmediate);
    finishDownload();
    await Promise.all([check, userFetch]);

    expect(view.photo).toBe(BIRD);
    await expectNoSlideshowRunning();
  });

  describe('verification', () => {
    // Relies on: changing, with the set of photos taken from /list at the start (Rule 3)
    it('slideshow of cat, dog every 5; fish is then added to /list -> cat, dog, cat; fish never displayed', async () => {
      await slideshowOf([CAT, DOG], 5);
      listIs(CAT, DOG, FISH);

      await clock.pass(10);

      expect(view.photosShown).toEqual([CAT, DOG, CAT]);
    });

    it('slideshow of cat, dog every 5; dog is then removed from /list -> cat, dog, cat', async () => {
      await slideshowOf([CAT, DOG], 5);
      listIs(CAT);

      await clock.pass(10);

      expect(view.photosShown).toEqual([CAT, DOG, CAT]);
    });

    it('slideshow of cat, dog every 5; reload with /list now cat, dog, fish -> fish never displayed', async () => {
      await slideshowOf([CAT, DOG], 5);
      listIs(CAT, DOG, FISH);

      reload();
      await clock.pass(10);

      expect(view.photosShown).toEqual([CAT, DOG, CAT]);
    });


    // Relies on: all photos downloaded at the start (Rule 4)
    it('slideshow of cat, dog; another SLIDESHOW arrives with the same /list -> cat and dog are both downloaded again', async () => {
      const simulator = await slideshowOf([CAT, DOG], 5);
      const requestsSoFar = backend.requests.length;

      await receive(simulator, 'SLIDESHOW 5');

      expect(backend.requests.slice(requestsSoFar)).toEqual(expect.arrayContaining([CAT, DOG]));
    });

    it('/list is cat, dog, fish and cat (the first) returns 404 -> dog displayed straight away', async () => {
      backend.respond(CAT, 404);

      await slideshowOf([CAT, DOG, FISH], 5);

      expect(view.photo).toBe(DOG);
    });

    it('dog returned 404 at the start and is now available; slideshow of cat, fish carries on -> dog is not requested again', async () => {
      backend.respond(DOG, 404);
      await slideshowOf([CAT, DOG, FISH], 5);
      backend.respond(DOG, 200);

      await clock.pass(15);

      expect(view.photosShown).toEqual([CAT, FISH, CAT, FISH]);
      expect(backend.requests.filter(url => url === DOG)).toHaveLength(1);
    });


    // Relies on: not starting (Rule 5) + a running slideshow
    it('slideshow of cat, dog every 5; a SLIDESHOW arrives with an empty /list -> the old slideshow carries on every 5', async () => {
      const simulator = await slideshowOf([CAT, DOG], 5);
      await clock.pass(2);
      listIs();

      await receive(simulator, 'SLIDESHOW 60');
      await clock.pass(8);

      expect(view.photosShown).toEqual([CAT, DOG, CAT]);
    });

    it('slideshow of cat, dog every 5; a SLIDESHOW arrives and /list returns 500 -> the old slideshow carries on every 5', async () => {
      const simulator = await slideshowOf([CAT, DOG], 5);
      await clock.pass(2);
      backend.respond('/list', 500);

      await receive(simulator, 'SLIDESHOW 60');
      await clock.pass(8);

      expect(view.photosShown).toEqual([CAT, DOG, CAT]);
    });

    it('slideshow of cat, dog every 5; a SLIDESHOW arrives and every new photo returns 404 -> the old slideshow carries on every 5', async () => {
      const simulator = await slideshowOf([CAT, DOG], 5);
      await clock.pass(2);
      listIs(FISH, BIRD);
      backend.respond(FISH, 404);
      backend.respond(BIRD, 404);

      await receive(simulator, 'SLIDESHOW 60');
      await clock.pass(8);

      expect(view.photosShown).toEqual([CAT, DOG, CAT]);
    });


    // Relies on: N updated separately from carrying out (story 0006, Rule 7)
    it('N is 6; Fetch, response "7 SLIDESHOW 60" with an empty /list -> N becomes 7 (the instruction is dropped, not retried)', async () => {
      storage.setItem(N_STORAGE_KEY, '6');

      await slideshowOf([], 60);

      expect(storedN()).toBe(7);
      expect(view.n).toBe(7);
    });


    // Relies on: checking at least every 5 minutes (Rule 9)
    it('slideshow of cat, dog every 1; 3 minutes pass -> 3 checks; dog, cat, dog displayed', async () => {
      await slideshowOf([CAT, DOG], 1);
      const checksSoFar = checks().length;

      await clock.pass(3);

      expect(checks()).toHaveLength(checksSoFar + 3);
      expect(view.photosShown).toEqual([CAT, DOG, CAT, DOG]);
    });

    it('slideshow of cat, dog every 5; 5 minutes pass -> exactly one check', async () => {
      await slideshowOf([CAT, DOG], 5);
      const checksSoFar = checks().length;

      await clock.pass(5);

      expect(checks()).toHaveLength(checksSoFar + 1);
    });

    it('slideshow of cat, dog every 12; 12 minutes pass -> checks at 5, 10 and 12 minutes, dog displayed at 12', async () => {
      await slideshowOf([CAT, DOG], 12);
      const checksSoFar = checks().length;

      await clock.pass(4);
      expect(checks()).toHaveLength(checksSoFar);
      await clock.pass(1);
      expect(checks()).toHaveLength(checksSoFar + 1);
      await clock.pass(5);
      expect(checks()).toHaveLength(checksSoFar + 2);
      await clock.pass(1);
      expect(checks()).toHaveLength(checksSoFar + 2);
      expect(view.photo).toBe(CAT);
      await clock.pass(1);
      expect(checks()).toHaveLength(checksSoFar + 3);
      expect(view.photo).toBe(DOG);
    });

    it('slideshow of cat, dog every 240; dog displayed at 240 minutes and not before', async () => {
      await slideshowOf([CAT, DOG], 240);

      await clock.pass(239);
      expect(view.photo).toBe(CAT);

      await clock.pass(1);
      expect(view.photo).toBe(DOG);
    });

    it('slideshow of cat, dog every 7; /instructions returns 500 at 5 minutes -> cat stays, dog displayed at 7 minutes', async () => {
      await slideshowOf([CAT, DOG], 7);
      backend.respond(`/instructions?after=${storedN()}`, 500);

      await clock.pass(5);
      expect(view.photo).toBe(CAT);
      expect(view.message).toBeTruthy();

      await clock.pass(2);
      expect(view.photo).toBe(DOG);
    });

    it('slideshow of cat, dog every 60; a check at 5 minutes brings a SHOW for bird -> bird displayed at 5 minutes', async () => {
      await slideshowOf([CAT, DOG], 60);
      nextInstructions(`SHOW ${BIRD}`);

      await clock.pass(5);

      expect(view.photo).toBe(BIRD);
    });

    it('no slideshow has been started; 10 minutes pass -> no checks', async () => {
      openSimulator();

      await clock.pass(10);

      expect(checks()).toEqual([]);
    });


    // Relies on: Fetch (story 0006) + the change timer
    it('slideshow of cat, dog every 5; the user clicks Fetch after 2 minutes, empty response -> dog still displayed at 5 minutes', async () => {
      const simulator = await slideshowOf([CAT, DOG], 5);
      await clock.pass(2);

      await receive(simulator);

      await clock.pass(2);
      expect(view.photo).toBe(CAT);
      await clock.pass(1);
      expect(view.photo).toBe(DOG);
    });


    // Relies on: the last SHOW or SLIDESHOW wins (Rule 8)
    it('bird displayed; Fetch, response "8 SLIDESHOW 60\\n9 SHOW /images/cat.jpg", cat returns 404 -> bird still displayed, no slideshow running', async () => {
      const simulator = await birdDisplayed();
      listIs(DOG, FISH);
      backend.respond(CAT, 404);

      await receive(simulator, 'SLIDESHOW 60', `SHOW ${CAT}`);

      expect(view.photo).toBe(BIRD);
      await expectNoSlideshowRunning();
    });

    it('Fetch, response "8 SLIDESHOW 60\\n9 SLIDESHOW 5" -> photos change every 5 minutes', async () => {
      const simulator = openSimulator();
      listIs(CAT, DOG);

      await receive(simulator, 'SLIDESHOW 60', 'SLIDESHOW 5');
      await clock.pass(5);

      expect(view.photo).toBe(DOG);
    });

    it('Fetch, response "8 SLIDESHOW 60\\n9 sleep" -> slideshow starts, warning logged for sleep only', async () => {
      const simulator = openSimulator();
      listIs(CAT, DOG);

      await receive(simulator, 'SLIDESHOW 60', 'sleep');

      expect(view.photo).toBe(CAT);
      expect(logged).toHaveLength(1);
      expect(logged[0]).toContain('sleep');
    });


    // Relies on: unknown instructions being ignored (story 0006, Rule 9)
    it('Fetch, response "7 slideshow 60" -> nothing displayed, warning logged', async () => {
      const simulator = openSimulator();
      listIs(CAT, DOG);

      await receive(simulator, 'slideshow 60');

      expect(view.photo).toBeUndefined();
      expect(logged).toHaveLength(1);
    });


    // Relies on: checking at each wake-up + a failed fetch being handled (story 0006, Rule 10)
    it('slideshow of cat, dog every 5; the backend cannot be reached when the change is due -> dog displayed, message shown', async () => {
      await slideshowOf([CAT, DOG], 5);
      backend.reachable = false;

      await clock.pass(5);

      expect(view.photo).toBe(DOG);
      expect(view.message).toBeTruthy();
    });


    // Relies on: the time of the next change (every 7) + a SHOW ending the slideshow
    it('slideshow of cat, dog every 5; a check brings "8 SLIDESHOW 10" with /list now fish, bird -> fish displayed; bird displayed 10 minutes later, not 5', async () => {
      await slideshowOf([CAT, DOG], 5);
      listIs(FISH, BIRD);
      nextInstructions('SLIDESHOW 10');

      await clock.pass(5);
      expect(view.photo).toBe(FISH);

      await clock.pass(5);
      expect(view.photo).toBe(FISH);

      await clock.pass(5);
      expect(view.photo).toBe(BIRD);
    });


    // Relies on: the last of SHOW and SLIDESHOW winning ("8 SLIDESHOW 60\\n9 SHOW")
    it('/list is dog, fish; Fetch, response "8 SHOW /images/cat.jpg\\n9 SLIDESHOW 60" -> dog displayed, cat never downloaded or displayed', async () => {
      const simulator = openSimulator();
      listIs(DOG, FISH);

      await receive(simulator, `SHOW ${CAT}`, 'SLIDESHOW 60');

      expect(view.photosShown).toEqual([DOG]);
      expect(backend.requests).not.toContain(CAT);
    });


    // Relies on: the next change keeping its original time after a reload
    it('slideshow of cat, dog, fish every 5 is displaying cat; the page is closed for 60 minutes and reopened -> dog displayed straight away', async () => {
      await slideshowOf([CAT, DOG, FISH], 5);
      clock.cancelWakeUp();
      await clock.pass(60);

      reload();
      await clock.pass(0);
      expect(view.photo).toBe(DOG);

      await clock.pass(5);
      expect(view.photo).toBe(FISH);
    });


    // Relies on: Reset only setting N to 0 (story 0006, Rule 6)
    it('slideshow of cat, dog every 5, N is 7; the user clicks Reset -> the slideshow carries on, and its next check asks after 0', async () => {
      storage.setItem(N_STORAGE_KEY, '6');
      const simulator = await slideshowOf([CAT, DOG], 5);

      simulator.reset();
      await clock.pass(5);

      expect(checks().slice(-1)).toEqual(['/instructions?after=0']);
      expect(view.photo).toBe(DOG);
    });


    // Relies on: failed downloads being handled in one place + a failed SHOW not ending the slideshow
    it('slideshow of cat, dog every 5; a check brings a SHOW for bird, which cannot be reached -> dog displayed, and the slideshow carries on', async () => {
      await slideshowOf([CAT, DOG], 5);
      backend.makeUnreachable(BIRD);
      nextInstructions(`SHOW ${BIRD}`);

      await clock.pass(5);
      expect(view.photo).toBe(DOG);

      await clock.pass(5);
      expect(view.photo).toBe(CAT);
    });

  });
});
