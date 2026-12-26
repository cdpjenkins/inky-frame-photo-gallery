// Test list for story 0023: Slideshow instruction, Photo Frame Simulator part (Rules 3-10)
// (stories/ready/0023-slideshow-instruction.md). Backend behaviour (Rules 1-2) is in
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
//
// Not covered here: the fake view records only a path, so these tests cannot show that the browser really displays a
// downloaded photo while the backend is unreachable. Check that in a real browser (the adapter in main.ts).

describe('Photo Frame Simulator slideshow (story 0023)', () => {
  // Rule 4: starting
  it.todo('/list is cat; Fetch, response "7 SLIDESHOW 60" -> cat displayed straight away, no warning logged');
  it.todo('/list is cat, dog, fish; Fetch, response "7 SLIDESHOW 60" -> cat, dog and fish are all downloaded, cat displayed');

  // Rule 6: changing
  it.todo('slideshow of cat, dog, fish every 5; 5 minutes pass -> dog displayed');
  it.todo('slideshow of cat, dog, fish every 5; 10 then 15 minutes pass -> fish displayed, then cat again');
  it.todo('slideshow of cat only every 5; 5 minutes pass -> cat is not displayed a second time (no redraw)');

  // Rule 5: nothing to show
  it.todo('bird displayed, /list is empty; Fetch, response "7 SLIDESHOW 60" -> bird still displayed, message shown, no slideshow running');
  it.todo('bird displayed, /list returns 500; Fetch, response "7 SLIDESHOW 60" -> bird still displayed, message shown, no slideshow running');
  it.todo('bird displayed, the backend becomes unreachable before /list is fetched -> bird still displayed, message shown, no slideshow running');

  // Rule 4: photos that fail to download
  it.todo('/list is cat, dog, fish and dog returns 404; slideshow every 5 -> cat, fish, cat; message shown');
  it.todo('/list is cat, dog, fish and the backend cannot be reached while downloading dog -> cat, fish, cat; message shown');
  it.todo('bird displayed, /list is cat, dog and both return 404 -> bird still displayed, message shown, no slideshow running');

  // Rule 9: checking for instructions
  it.todo('slideshow every 1, N is 7; 1 minute passes -> GET /instructions?after=7 is requested without clicking Fetch');
  it.todo('slideshow of cat, dog every 7; 5 minutes pass -> one check, cat still displayed; 2 more pass -> a second check, dog displayed');
  it.todo('slideshow of cat, dog every 5; the backend cannot be reached when the change is due -> dog displayed, message shown');

  // Rule 7: ending
  it.todo('slideshow of cat, dog every 5; a check brings "8 SHOW /images/bird.jpg" -> bird displayed, and still displayed 5 minutes later');
  it.todo('slideshow has been ended by a SHOW; 10 minutes pass -> no more checks');
  it.todo('slideshow of cat, dog every 5; a check brings a SHOW for bird, which returns 404 -> dog displayed, and the slideshow carries on');
  it.todo('slideshow of cat, dog every 5; a check brings "8 SLIDESHOW 10" with /list now fish, bird -> fish displayed; bird displayed 10 minutes later, not 5');

  // Rule 8: several in one response
  it.todo('/list is dog, fish; Fetch, response "8 SLIDESHOW 60\\n9 SHOW /images/cat.jpg" -> cat displayed, no slideshow running, /list not requested');
  it.todo('/list is dog, fish; Fetch, response "8 SHOW /images/cat.jpg\\n9 SLIDESHOW 60" -> dog displayed, cat never downloaded or displayed');

  // Rule 10: reloading
  it.todo('slideshow of cat, dog, fish every 5 is displaying dog; reload -> dog displayed');
  it.todo('slideshow of cat, dog, fish every 5 is displaying dog; reload after 2 minutes -> fish displayed 3 minutes after the reload');
  it.todo('slideshow of cat, dog, fish every 5 is displaying cat; the page is closed for 60 minutes and reopened -> dog displayed straight away');
  it.todo('slideshow has been ended by a SHOW; reload, 10 minutes pass -> the slideshow does not resume');

  describe('verification', () => {
    // Relies on: changing, with the set of photos taken from /list at the start (Rule 3)
    it.todo('slideshow of cat, dog every 5; fish is then added to /list -> cat, dog, cat; fish never displayed');
    it.todo('slideshow of cat, dog every 5; dog is then removed from /list -> cat, dog, cat');
    it.todo('slideshow of cat, dog every 5; reload with /list now cat, dog, fish -> fish never displayed');

    // Relies on: all photos downloaded at the start (Rule 4)
    it.todo('slideshow of cat, dog; another SLIDESHOW arrives with the same /list -> cat and dog are both downloaded again');
    it.todo('/list is cat, dog, fish and cat (the first) returns 404 -> dog displayed straight away');
    it.todo('dog returned 404 at the start and is now available; slideshow of cat, fish carries on -> dog is not requested again');

    // Relies on: not starting (Rule 5) + a running slideshow
    it.todo('slideshow of cat, dog every 5; a SLIDESHOW arrives with an empty /list -> the old slideshow carries on every 5');
    it.todo('slideshow of cat, dog every 5; a SLIDESHOW arrives and /list returns 500 -> the old slideshow carries on every 5');
    it.todo('slideshow of cat, dog every 5; a SLIDESHOW arrives and every new photo returns 404 -> the old slideshow carries on every 5');

    // Relies on: N updated separately from carrying out (story 0006, Rule 7)
    it.todo('N is 6; Fetch, response "7 SLIDESHOW 60" with an empty /list -> N becomes 7 (the instruction is dropped, not retried)');

    // Relies on: checking at least every 5 minutes (Rule 9)
    it.todo('slideshow of cat, dog every 1; 3 minutes pass -> 3 checks; dog, cat, dog displayed');
    it.todo('slideshow of cat, dog every 5; 5 minutes pass -> exactly one check');
    it.todo('slideshow of cat, dog every 12; 12 minutes pass -> checks at 5, 10 and 12 minutes, dog displayed at 12');
    it.todo('slideshow of cat, dog every 240; dog displayed at 240 minutes and not before');
    it.todo('slideshow of cat, dog every 7; /instructions returns 500 at 5 minutes -> cat stays, dog displayed at 7 minutes');
    it.todo('slideshow of cat, dog every 60; a check at 5 minutes brings a SHOW for bird -> bird displayed at 5 minutes');
    it.todo('no slideshow has been started; 10 minutes pass -> no checks');

    // Relies on: Fetch (story 0006) + the change timer
    it.todo('slideshow of cat, dog every 5; the user clicks Fetch after 2 minutes, empty response -> dog still displayed at 5 minutes');

    // Relies on: the last SHOW or SLIDESHOW wins (Rule 8)
    it.todo('bird displayed; Fetch, response "8 SLIDESHOW 60\\n9 SHOW /images/cat.jpg", cat returns 404 -> bird still displayed, no slideshow running');
    it.todo('Fetch, response "8 SLIDESHOW 60\\n9 SLIDESHOW 5" -> photos change every 5 minutes');
    it.todo('Fetch, response "8 SLIDESHOW 60\\n9 sleep" -> slideshow starts, warning logged for sleep only');

    // Relies on: unknown instructions being ignored (story 0006, Rule 9)
    it.todo('Fetch, response "7 SLIDESHOW 0" -> nothing displayed, warning logged');
    it.todo('Fetch, response "7 slideshow 60" -> nothing displayed, warning logged');
  });
});
