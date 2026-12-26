# Example Mapping: The Inky Frame runs a slideshow

## Story (yellow)

As an admin,
I want the Inky Frame to carry out the SLIDESHOW instructions it fetches,
so that the real frame cycles through my selected photos by itself, even when the server is unavailable.

Sliced out of [0023-slideshow-instruction](../doing/0023-slideshow-instruction.md) during its Example Mapping session. The
frame follows that story's Rules 3-8 (which photos, downloading, order, and what ends a slideshow). The rules below
are the ones that are particular to the frame.

Order: comes after story 0023 and [story 0013](../doing/0013-frame-carries-out-show.md), which makes the frame carry
out SHOW.

Notes for implementation:

- On battery the frame powers off between wake-ups, so the slideshow's state must be kept on the SD card.
- Today a failed WiFi connection or instruction fetch ends the cycle; Rule 3 needs it to carry on.
- The clock chip's timer, as used today, can time at most 255 minutes; Rule 2 never sleeps longer than 5.

## Rules (blue)

### Rule 1: If a photo fails to download, an older copy on the SD card is used
The photo is left out only if there is no copy on the card. A slideshow whose downloads all fail therefore still starts
if the card has a copy of at least one of its photos.

### Rule 2: The frame sleeps for the interval between changes, waking at least every 5 minutes to check for instructions
The interval is time spent asleep: the time taken to connect, download and draw is extra. When no slideshow is running,
the frame wakes every 5 minutes, as in [story 0016](../done/0016-frame-fetches-instructions.md).

### Rule 3: The slideshow carries on when the WiFi or the server is unavailable
Photos are shown from the SD card.

### Rule 4: The slideshow survives the frame powering off

## Examples (green)

### For Rule 1: Older copies
- dog.jpg fails to download, with an older copy on the card -> the older dog is in the slideshow
- dog.jpg fails to download, with no copy on the card -> dog is left out
- Every download fails and no copies are on the card -> the slideshow does not start (story 0023, Rule 5)

### For Rule 2: Sleeping
- `SLIDESHOW 1` -> sleep 1 minute, check for instructions, change the photo
- `SLIDESHOW 7` -> sleep 5 minutes, check, sleep 2 minutes, check, change the photo
- A SHOW ends the slideshow -> the frame goes back to waking every 5 minutes

### For Rule 3: Offline
- cat is on screen and the WiFi is down when a change is due -> dog is shown from the SD card

### For Rule 4: Powering off
- cat is on screen; the frame powers off to sleep, then wakes when a change is due -> dog is shown, not cat

## Questions (red)

No open questions - all ambiguities were resolved.

## New Stories (sliced out)

None.
