// Test list for story 0023: Slideshow instruction, backend part (Rules 1-2)
// (stories/done/0023-slideshow-instruction.md). Simulator behaviour (Rules 3-10) is in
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

import request from 'supertest';
import path from 'path';
import fs from 'fs';
import http from 'http';
import os from 'os';
import { createApp } from '../../app';

const SLIDESHOW_ERROR_MESSAGE =
  'A SLIDESHOW instruction must be in the form "SLIDESHOW <minutes>", where minutes is a whole number from 1 to 240.';

// Each test gets a fresh temporary directory holding its own images and instructions file.
let testDir: string;
let testApp: http.Server;

// Started explicitly on 127.0.0.1; see the note in instructions.test.ts.
async function startApp({ bypassAdminLoginForTests = true } = {}) {
  const app = createApp({
    bypassAdminLoginForTests,
    imageDir: path.join(testDir, 'images'),
    instructionsPath: path.join(testDir, 'instructions.json'),
  });
  testApp = await new Promise<http.Server>(resolve => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function stopApp() {
  return new Promise<void>(resolve => testApp.close(() => resolve()));
}

function typeInstruction(text: string) {
  return request(testApp).post('/admin/instructions').type('form').send({ text });
}

// Form fields are sent as a raw urlencoded string, so tests can leave the minutes out.
function startSlideshow(form: string) {
  return request(testApp).post('/admin/start-slideshow').type('form').send(form);
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function errorMessage(html: string): string | undefined {
  const message = html.match(/<[^>]*role="alert"[^>]*>([^<]*)</)?.[1].trim();
  return message === undefined ? undefined : decodeHtmlEntities(message);
}

async function instructionsAfter(n: number) {
  return (await request(testApp).get(`/instructions?after=${n}`)).text;
}

async function expectRejected(submission: request.Test) {
  const response = await submission;

  expect(response.status).toBe(400);
  expect(errorMessage(response.text)).toBe(SLIDESHOW_ERROR_MESSAGE);
  expect(await instructionsAfter(0)).toBe('');
}

beforeEach(async () => {
  testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slideshow-instruction-test-'));
  fs.mkdirSync(path.join(testDir, 'images'));
  await startApp();
});

afterEach(async () => {
  await stopApp();
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe('Slideshow instruction (story 0023)', () => {
  // Rule 1: validation
  it('admin types "SLIDESHOW" -> rejected: admin page shows the SLIDESHOW error message, instruction not added', async () => {
    await expectRejected(typeInstruction('SLIDESHOW'));
  });

  it('admin types "SLIDESHOW 0" -> rejected with the SLIDESHOW error message, instruction not added', async () => {
    await expectRejected(typeInstruction('SLIDESHOW 0'));
  });

  it('admin types "SLIDESHOW 241" -> rejected with the SLIDESHOW error message, instruction not added', async () => {
    await expectRejected(typeInstruction('SLIDESHOW 241'));
  });

  it('admin types "slideshow 60" -> rejected with the SLIDESHOW error message, instruction not added', async () => {
    await expectRejected(typeInstruction('slideshow 60'));
  });

  it('admin types "SLIDESHOW 1.5" -> rejected with the SLIDESHOW error message, instruction not added', async () => {
    await expectRejected(typeInstruction('SLIDESHOW 1.5'));
  });

  it('admin types "SLIDESHOWS 60" -> accepted as free text: frame asks after 0 and receives "1 SLIDESHOWS 60"', async () => {
    const response = await typeInstruction('SLIDESHOWS 60');

    expect(response.status).toBe(302);
    expect(await instructionsAfter(0)).toBe('1 SLIDESHOWS 60');
  });


  // Rule 2: the button
  it('/admin has a form with a minutes box and a "Start slideshow" button', async () => {
    const page = await request(testApp).get('/admin');

    const form = page.text.match(/<form([^>]*action="\/admin\/start-slideshow"[^>]*)>([\s\S]*?)<\/form>/);
    expect(form?.[1]).toMatch(/method="post"/);
    expect(form?.[2]).toMatch(/<input[^>]*name="minutes"/);
    expect(form?.[2]).toMatch(/<button[^>]*>Start slideshow<\/button>/);
  });

  it('no instructions exist, admin starts a slideshow with 60 minutes -> frame asks after 0 and receives "1 SLIDESHOW 60"', async () => {
    const response = await startSlideshow('minutes=60');

    expect(response.status).toBe(302);
    expect(await instructionsAfter(0)).toBe('1 SLIDESHOW 60');
  });

  it('starting a slideshow without a valid admin login -> 401, instruction not added (story 0022)', async () => {
    await stopApp();
    await startApp({ bypassAdminLoginForTests: false });

    const response = await startSlideshow('minutes=60');

    expect(response.status).toBe(401);
    expect(await instructionsAfter(0)).toBe('');
  });

  // Found in review: such a value cannot be turned into text
  it('starting a slideshow with the JSON body { "minutes": { "toString": null } } -> rejected with the SLIDESHOW error message, instruction not added', async () => {
    await expectRejected(request(testApp).post('/admin/start-slideshow').send({ minutes: { toString: null } }));
  });

  describe('verification', () => {
    // Relies on: the validation tests above
    it('admin types "SLIDESHOW 1" -> accepted: frame receives "1 SLIDESHOW 1"', async () => {
      await typeInstruction('SLIDESHOW 1');

      expect(await instructionsAfter(0)).toBe('1 SLIDESHOW 1');
    });

    it('admin types "SLIDESHOW 240" -> accepted: frame receives "1 SLIDESHOW 240"', async () => {
      await typeInstruction('SLIDESHOW 240');

      expect(await instructionsAfter(0)).toBe('1 SLIDESHOW 240');
    });

    it('admin types "  SLIDESHOW 60  " -> trimmed and accepted: frame receives "1 SLIDESHOW 60"', async () => {
      await typeInstruction('  SLIDESHOW 60  ');

      expect(await instructionsAfter(0)).toBe('1 SLIDESHOW 60');
    });

    it('admin types "SLIDESHOW -5" -> rejected with the SLIDESHOW error message, instruction not added', async () => {
      await expectRejected(typeInstruction('SLIDESHOW -5'));
    });

    it('admin types "SLIDESHOW abc" -> rejected with the SLIDESHOW error message, instruction not added', async () => {
      await expectRejected(typeInstruction('SLIDESHOW abc'));
    });

    it('admin types "SLIDESHOW 60 extra" -> rejected with the SLIDESHOW error message, instruction not added', async () => {
      await expectRejected(typeInstruction('SLIDESHOW 60 extra'));
    });

    it('admin types "SLIDESHOW  60" (two spaces) -> rejected with the SLIDESHOW error message, instruction not added', async () => {
      await expectRejected(typeInstruction('SLIDESHOW  60'));
    });

    it('latest seq is 3, admin types "SLIDESHOW 0" then "SLIDESHOW 60" -> the latter gets seq 4 (rejection uses up no sequence number)', async () => {
      for (let i = 1; i <= 3; i++) {
        await typeInstruction(`instruction ${i}`);
      }
      expect((await typeInstruction('SLIDESHOW 0')).status).toBe(400);

      await typeInstruction('SLIDESHOW 60');

      expect(await instructionsAfter(3)).toBe('4 SLIDESHOW 60');
    });


    // Relies on: starting with 60 minutes + story 0001's numbering
    it('latest seq is 6, admin starts a slideshow with 60 minutes -> frame asks after 6 and receives "7 SLIDESHOW 60"', async () => {
      for (let i = 1; i <= 6; i++) {
        await typeInstruction(`instruction ${i}`);
      }

      await startSlideshow('minutes=60');

      expect(await instructionsAfter(6)).toBe('7 SLIDESHOW 60');
    });


    // Relies on: starting with 60 minutes + the validation tests
    it('admin starts a slideshow with 0 minutes -> rejected with the SLIDESHOW error message, instruction not added', async () => {
      await expectRejected(startSlideshow('minutes=0'));
    });

    it('admin starts a slideshow with 241 minutes -> rejected with the SLIDESHOW error message, instruction not added', async () => {
      await expectRejected(startSlideshow('minutes=241'));
    });

    it('admin starts a slideshow with an empty minutes box -> rejected with the SLIDESHOW error message, instruction not added', async () => {
      await expectRejected(startSlideshow('minutes='));
    });


    // Relies on: "SLIDESHOW 1.5" being rejected, which forced the exact "SLIDESHOW <digits>" pattern
    it('starting a slideshow with no minutes in the request body -> rejected with the SLIDESHOW error message, instruction not added', async () => {
      await expectRejected(startSlideshow(''));
    });

  });
});
