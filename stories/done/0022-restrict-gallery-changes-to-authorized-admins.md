# Example Mapping: Restrict gallery changes to authorized admins

## Story (yellow)

As the gallery owner, I want only authorized admins to queue instructions and change photo selections,
so that someone who can reach the server cannot control what my frame displays.

## Context

Raised during a code review. The backend currently accepts requests to queue instructions, show a photo,
and change photo selections without checking whether the requester is an admin.

Sign-out, inactivity timeouts, and limits on repeated failed sign-in attempts are outside this story.

## Rules (blue)

### Rule 1 — Admin credentials are supplied through environment variables

The operator supplies one username and one password. The backend refuses to start and reports a
configuration error if either value is unset, empty, whitespace-only, or longer than 32 characters.

### Rule 2 — The admin page requires sign-in

An unauthenticated visitor to `/admin` sees the gallery sign-in page. A successful sign-in takes them
to `/admin`. The login may end when the browser closes or the backend restarts.

### Rule 3 — Sign-in requires an exact match

Both fields must match their configured values exactly, including case and any surrounding spaces.
Each field has a 32-character maximum. Blank, incorrect, and overlength submissions all show the
same sign-in error and prompt the visitor to try again.

### Rule 4 — Gallery changes require a valid login

Requests to queue an instruction, show a photo, or change a photo selection receive HTTP `401`
without a valid login and leave gallery state unchanged. A signed-in admin can perform those actions
through the existing admin page.

### Rule 5 — Read-only gallery routes remain accessible

The frame can poll `/instructions` and download photos without an admin login. The photo list and
simulator also remain accessible without an admin login.

## Examples (green)

The dummy credentials are username `admin` and password `JHGK&*^(G876BC`.

### For Rule 1 — Startup configuration

- With both dummy credentials configured, the backend starts. If either variable is unset, empty,
  or whitespace-only, startup fails with a configuration error.
- With `1234567890ABCDEFGHIJ0987654321AB` (32 characters) configured for either field and a valid
  value for the other, the backend starts. With `1234567890ABCDEFGHIJ0987654321ABC` (33 characters)
  configured for either field, startup fails with a configuration error.

### For Rule 2 — Accessing the admin page

- Opening `/admin` without a valid login shows the sign-in page. Submitting the dummy pair takes
  the visitor to `/admin`.

### For Rule 3 — Sign-in validation

- `not-the-admin` with `JHGK&*^(G876BC`, or `admin` with `the-wr0ng-password`, shows the sign-in
  error and prompts the visitor to try again. Leaving either field blank gives the same result.
- When the 32-character value is configured for either field, submitting it with the other
  configured value succeeds. Submitting the 33-character value in either field shows the same
  error and retry prompt as an incorrect credential.

### For Rule 4 — Changing gallery state

- Without a valid login, posting an instruction, requesting SHOW, or changing a photo selection
  receives HTTP `401`. The instruction queue and photo selections stay as they were.
- With a valid login, the admin can queue an instruction, request SHOW, and change a photo
  selection through the admin page.

### For Rule 5 — Reading gallery state

- Without an admin login, the frame can fetch instructions and photos, and a visitor can open
  `/list` and the simulator.

## Questions (red)

No open questions.

## New Stories (sliced out)

None.
