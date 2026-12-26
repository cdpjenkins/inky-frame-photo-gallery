# Example Mapping: Slideshow instruction, in the backend and the simulator

## Story (yellow)

As an admin,
I want to send the frame a `SLIDESHOW <minutes>` instruction,
so that it cycles through my selected photos by itself, without the server choosing each photo.

This story covers the backend, the admin page and the Photo Frame Simulator.
[Story 0024](../ready/0024-frame-runs-slideshow.md) makes the real frame do the same, as story 0013 does for story 0006.

It builds on [story 0001](../done/0001-instructions.md) (instructions) and
[story 0006](../done/0006-show-photo-instruction.md) (SHOW and the simulator). The selected photos are the ones
`/list` already serves.

Out of scope:

- Retrying photos that fail to download. This can be changed later if it turns out to be a problem.

## Rules (blue)

### Rule 1: A SLIDESHOW instruction is `SLIDESHOW <minutes>`, with a whole number of minutes from 1 to 240
It is validated when typed, as SHOW is (story 0006, Rule 3). A malformed one shows an error message on the admin page,
is not added, and does not use up a sequence number.

### Rule 2: The admin page has a minutes box and a "Start slideshow" button
The button adds a SLIDESHOW instruction with the next sequence number.

### Rule 3: The photos are those selected when the instruction is received
Selecting or unselecting photos later does not change a running slideshow; SLIDESHOW must be sent again.

### Rule 4: Every photo is downloaded at the start, and the first is shown straight away
Photos are always downloaded again, in case they have been edited. A photo that fails to download is left out and is
not retried until SLIDESHOW is sent again.

### Rule 5: A slideshow with no photos to show does not start
This is the case if no photos are selected, the list cannot be fetched, or every photo fails to download. The
instruction is dropped, and the photo on screen and any slideshow already running carry on unchanged.

### Rule 6: Photos are shown in list order, then repeat, changing after the given number of minutes
If there is only one photo, it is not redrawn.

### Rule 7: The slideshow runs until a SHOW succeeds or another slideshow starts
A SHOW whose photo fails to download does not end it.

### Rule 8: If one response contains several SHOW or SLIDESHOW instructions, only the last is carried out
This extends story 0006, Rule 8.

### Rule 9: During a slideshow, the simulator checks for instructions by itself, at least every 5 minutes
It works in real time. It checks when a change is due and, for intervals longer than 5 minutes, every 5 minutes in
between. If a check fails, the slideshow carries on.

### Rule 10: The slideshow resumes after the simulator page is reloaded

## Examples (green)

### For Rule 1: Validation
- `SLIDESHOW 1` -> accepted
- `SLIDESHOW 240` -> accepted
- `SLIDESHOW` -> rejected, error message shown
- `slideshow 60` -> rejected
- `SLIDESHOW 0` -> rejected
- `SLIDESHOW 241` -> rejected

### For Rule 2: The button
- Latest seq is 6; admin enters 60 and clicks "Start slideshow" -> `7 SLIDESHOW 60` is added

### For Rule 3: Which photos
- cat.jpg and dog.jpg are selected when SLIDESHOW is received; fish.jpg is selected later -> still only cat and dog

### For Rule 4: Downloading
- cat, dog and fish are selected -> all three are downloaded, and cat is shown straight away
- dog.jpg fails to download -> cat, fish, cat, fish...

### For Rule 5: Nothing to show
- No photos are selected -> the photo on screen and any running slideshow are unchanged
- `/list` returns an error -> the same
- Every photo fails to download -> the same

### For Rule 6: Order
- cat, dog and fish -> cat, dog, fish, cat...
- Only cat -> shown once, and not redrawn

### For Rule 7: Ending
- A slideshow is running; `SHOW /images/bird.jpg` succeeds -> bird stays on screen and the slideshow has ended
- A slideshow is running; the SHOW's photo fails to download -> the slideshow carries on
- A slideshow is running; another SLIDESHOW starts -> the new photos and interval replace the old ones

### For Rule 8: Several in one response
- `8 SLIDESHOW 60` and `9 SHOW /images/cat.jpg` -> cat is shown, with no slideshow
- `8 SHOW /images/cat.jpg` and `9 SLIDESHOW 60` -> the slideshow starts, and the SHOW is not carried out

### For Rule 9: Checking for instructions
- `SLIDESHOW 1` -> checks and changes every minute
- `SLIDESHOW 7` -> checks after 5 minutes, then checks and changes after 2 more
- The backend cannot be reached when a change from cat to dog is due -> dog is shown

### For Rule 10: Reloading
- A slideshow is running; the page is reloaded -> the slideshow resumes

## Questions (red)

No open questions - all ambiguities were resolved.

## New Stories (sliced out)

- [0024](../ready/0024-frame-runs-slideshow.md): The Inky Frame runs a slideshow

## What was done

- **Backend and admin page** (Rules 1-2): `src/instructions/slideshowInstruction.ts` holds the format and the 1 to 240
  limits. The button posts to `/admin/start-slideshow`, which needs an admin login (story 0022).
- **Simulator** (Rules 3-10): `Slideshow.ts` decides which photo is next and when; `PhotoFrameSimulator.ts` fetches,
  downloads, displays and stores the slideshow in local storage.
- **Offline display**: `main.ts` keeps the photos it has downloaded, so they can be displayed when the backend cannot
  be reached. Checked in Chromium with the server stopped.
- **Fix to story 0006**: a SHOW whose download cannot reach the backend now shows a message (Rule 10 of story 0006);
  it used to throw an error.

## Decisions made during implementation

- A message is shown when a slideshow cannot start, and when a photo is left out.
- When a change is due, the check for instructions comes first, so a successful SHOW replaces the next photo.
- "Fetch instructions" works during a slideshow and does not move the next change.
- After a reload, the next change keeps its original time. If that has passed, the next photo is shown straight away.
- "Reset N to 0" leaves the slideshow running.
- Fetches are carried out one at a time, so instructions are always carried out in order. A request with no answer
  counts as failed after 30 seconds, so that it cannot hold up a slideshow for ever.

Known limitation: a page reload loses the simulator's downloaded photos. A resumed slideshow loads each photo from the
backend when it is shown, so it cannot display them offline.
