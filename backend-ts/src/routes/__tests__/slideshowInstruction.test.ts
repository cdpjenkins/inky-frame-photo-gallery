// Test list for story 0023: Slideshow instruction, backend part (Rules 1-2)
// (stories/ready/0023-slideshow-instruction.md). Simulator behaviour (Rules 3-10) is in
// src/simulator/__tests__/slideshow.test.ts.
//
// "Admin types X" = the admin submits X via the existing add-instruction form on /admin (story 0001).
// "Admin starts a slideshow with M minutes" = the admin enters M in the minutes box on /admin and clicks
// "Start slideshow".
// "Frame asks after N" = GET /instructions?after=N (story 0001).
//
// Rejection contract: as for SHOW (story 0006), the admin page is shown with status 400 and an error in its
// role="alert" element, and the instruction is not added. The story does not give the error's text. Chosen reading:
//   A SLIDESHOW instruction must be in the form "SLIDESHOW <minutes>", where minutes is a whole number from 1 to 240.
//
// Chosen reading of "attempted SLIDESHOW", also as for SHOW: the first word is "slideshow" in any case.

describe('Slideshow instruction (story 0023)', () => {
  // Rule 1: validation
  it.todo('admin types "SLIDESHOW" -> rejected: admin page shows the SLIDESHOW error message, instruction not added');
  it.todo('admin types "SLIDESHOW 0" -> rejected with the SLIDESHOW error message, instruction not added');
  it.todo('admin types "SLIDESHOW 241" -> rejected with the SLIDESHOW error message, instruction not added');
  it.todo('admin types "slideshow 60" -> rejected with the SLIDESHOW error message, instruction not added');
  it.todo('admin types "SLIDESHOW 1.5" -> rejected with the SLIDESHOW error message, instruction not added');
  it.todo('admin types "SLIDESHOWS 60" -> accepted as free text: frame asks after 0 and receives "1 SLIDESHOWS 60"');

  // Rule 2: the button
  it.todo('/admin has a form with a minutes box and a "Start slideshow" button');
  it.todo('no instructions exist, admin starts a slideshow with 60 minutes -> frame asks after 0 and receives "1 SLIDESHOW 60"');
  it.todo('starting a slideshow without a valid admin login -> 401, instruction not added (story 0022)');
  it.todo('starting a slideshow with no minutes in the request body -> rejected with the SLIDESHOW error message, instruction not added');

  describe('verification', () => {
    // Relies on: the validation tests above
    it.todo('admin types "SLIDESHOW 1" -> accepted: frame receives "1 SLIDESHOW 1"');
    it.todo('admin types "SLIDESHOW 240" -> accepted: frame receives "1 SLIDESHOW 240"');
    it.todo('admin types "  SLIDESHOW 60  " -> trimmed and accepted: frame receives "1 SLIDESHOW 60"');
    it.todo('admin types "SLIDESHOW -5" -> rejected with the SLIDESHOW error message, instruction not added');
    it.todo('admin types "SLIDESHOW abc" -> rejected with the SLIDESHOW error message, instruction not added');
    it.todo('admin types "SLIDESHOW 60 extra" -> rejected with the SLIDESHOW error message, instruction not added');
    it.todo('admin types "SLIDESHOW  60" (two spaces) -> rejected with the SLIDESHOW error message, instruction not added');
    it.todo('latest seq is 3, admin types "SLIDESHOW 0" then "SLIDESHOW 60" -> the latter gets seq 4 (rejection uses up no sequence number)');

    // Relies on: starting with 60 minutes + story 0001's numbering
    it.todo('latest seq is 6, admin starts a slideshow with 60 minutes -> frame asks after 6 and receives "7 SLIDESHOW 60"');

    // Relies on: starting with 60 minutes + the validation tests
    it.todo('admin starts a slideshow with 0 minutes -> rejected with the SLIDESHOW error message, instruction not added');
    it.todo('admin starts a slideshow with 241 minutes -> rejected with the SLIDESHOW error message, instruction not added');
    it.todo('admin starts a slideshow with an empty minutes box -> rejected with the SLIDESHOW error message, instruction not added');
  });
});
