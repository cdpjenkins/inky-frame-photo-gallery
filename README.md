# Inky Frame Photo Gallery

A photo gallery for the Pimoroni Inky Frame: a backend where an admin chooses photos and sends instructions, and the
C++ client that runs on the frame.

| Directory | What it is |
|---|---|
| [`backend-ts/`](backend-ts/) | The TypeScript backend (Express): the admin page, the endpoints the frame uses (`/list`, `/instructions`, `/images/...`), and a browser-based Photo Frame Simulator at `/simulator` |
| [`inky-frame-photo-gallery-cpp/`](inky-frame-photo-gallery-cpp/) | The C++ client for the Inky Frame (Raspberry Pi Pico W), built with the Pico SDK and the Pimoroni libraries |
| [`stories/`](stories/) | The backlog for both, one story per file; see [`AGENTS.md`](AGENTS.md) for the conventions |

## Backend

From `backend-ts/`:

```bash
npm ci                    # install dependencies
npm test                  # run the tests
npm run build             # compile the server and the simulator
npm run dev               # run the server on http://localhost:3000 (photos from ./images, or IMAGE_DIR)
```

Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` in the backend's environment before running `npm run dev` or
`npm start`. Each value must contain a non-whitespace character and be at most 32 characters. The backend
reports a configuration error if either value is missing or invalid.

If a reverse proxy terminates HTTPS, set `TRUST_PROXY` to the IP address or subnet of the trusted proxy
(for example, `loopback` for a proxy on the same host). The proxy must replace the incoming
`X-Forwarded-Proto` header with the original request scheme so HTTPS sign-ins receive a Secure cookie.

Open http://localhost:3000/admin and sign in with those credentials to choose photos and send instructions.
The simulator at http://localhost:3000/simulator and the frame's read endpoints are accessible without an
admin login.

## Inky Frame client

From `inky-frame-photo-gallery-cpp/`: create `wifi_settings.h` from `wifi_settings_template.h` (it is not committed),
then build with CMake against the Pico SDK and the Pimoroni libraries, as described in its
[`README.md`](inky-frame-photo-gallery-cpp/README.md).

## Licence

MIT; see [`LICENCE`](LICENCE).
