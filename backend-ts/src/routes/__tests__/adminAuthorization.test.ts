import { spawnSync } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import request from 'supertest';
import { createApp } from '../../app';

function startBackend(username: string | undefined, password: string | undefined) {
  const env = { ...process.env };
  delete env.ADMIN_USERNAME;
  delete env.ADMIN_PASSWORD;
  if (username !== undefined) env.ADMIN_USERNAME = username;
  if (password !== undefined) env.ADMIN_PASSWORD = password;

  // Observe whether startup reaches the listener without opening a port.
  const script = `
    require('node:http').Server.prototype.listen = function () {
      console.log('Backend reached listen');
      return this;
    };
    require('./src/server');
  `;
  return spawnSync(process.execPath, ['-r', 'ts-node/register/transpile-only', '-e', script], {
    cwd: path.resolve(__dirname, '../../..'),
    env,
    encoding: 'utf8',
    timeout: 5000,
  });
}

const username = 'admin';
const password = 'JHGK&*^(G876BC';
const atLimit = '1234567890ABCDEFGHIJ0987654321AB';
const overLimit = '1234567890ABCDEFGHIJ0987654321ABC';
const signInError = 'Invalid username or password. Please try again.';

async function withGallery(
  check: (
    agent: ReturnType<typeof request.agent>,
    publicAgent: ReturnType<typeof request.agent>,
    anonymous: ReturnType<typeof request>,
  ) => Promise<void>,
  adminCredentials = { username, password },
  overrides: Partial<Parameters<typeof createApp>[0]> = {},
) {
  const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gallery-auth-'));
  const config = {
    imageDir: path.resolve(__dirname, '../../../test-fixtures/images'),
    metadataPath: path.join(stateDir, 'metadata.json'),
    instructionsPath: path.join(stateDir, 'instructions.json'),
    adminCredentials,
    ...overrides,
  };
  const server = http.createServer(createApp(config));
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    await check(request.agent(server), request.agent(server), request(server));
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
    await fs.rm(stateDir, { recursive: true, force: true });
  }
}

function signIn(agent: ReturnType<typeof request.agent>, submittedUsername = username, submittedPassword = password) {
  return agent.post('/admin/sign-in').type('form').send({
    username: submittedUsername,
    password: submittedPassword,
  });
}

async function expectSignInRejected(agent: ReturnType<typeof request.agent>, submittedUsername: string, submittedPassword: string) {
  const response = await signIn(agent, submittedUsername, submittedPassword);
  expect(response.text).toContain(signInError);
  expect(response.text).toContain('action="/admin/sign-in"');
  expect(response.headers['set-cookie']).toBeUndefined();
}

// Story 0022. Login persistence across browser closure and backend restart is optional.
describe('story 0022: restrict gallery changes to authorized admins', () => {
  it('refuses to start and reports a configuration error when the username is unset', () => {
    const result = startBackend(undefined, 'JHGK&*^(G876BC');
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ADMIN_USERNAME');
    expect(result.stdout).not.toContain('Backend reached listen');
  });
  it('refuses to start and reports a configuration error when the password is unset', () => {
    const result = startBackend('admin', undefined);
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ADMIN_PASSWORD');
    expect(result.stdout).not.toContain('Backend reached listen');
  });
  it('refuses to start and reports a configuration error when the username is whitespace-only', () => {
    const result = startBackend(' \t ', 'JHGK&*^(G876BC');
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ADMIN_USERNAME');
    expect(result.stdout).not.toContain('Backend reached listen');
  });
  it('refuses to start and reports a configuration error when the username is 1234567890ABCDEFGHIJ0987654321ABC (33 characters)', () => {
    const result = startBackend('1234567890ABCDEFGHIJ0987654321ABC', 'JHGK&*^(G876BC');
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ADMIN_USERNAME');
    expect(result.stdout).not.toContain('Backend reached listen');
  });
  it('shows the gallery sign-in page to an unauthenticated visitor to GET /admin', async () => {
    await withGallery(async agent => {
      const response = await agent.get('/admin');
      expect(response.text).toContain('Gallery sign-in');
    });
  });
  it('takes the visitor to /admin and shows the admin page after sign-in with the configured credentials', async () => {
    await withGallery(async agent => {
      const response = await agent.post('/admin/sign-in').type('form')
        .send({ username: 'admin', password: 'JHGK&*^(G876BC' });
      expect(response.status).toBe(302);
      expect(response.headers.location).toBe('/admin');
      const admin = await agent.get('/admin');
      expect(admin.text).toContain('<h1>Admin</h1>');
    });
  });
  it('shows a sign-in error and retry prompt for not-the-admin with JHGK&*^(G876BC', async () => {
    await withGallery(async agent => {
      const response = await agent.post('/admin/sign-in').type('form')
        .send({ username: 'not-the-admin', password: 'JHGK&*^(G876BC' });
      expect(response.text).toContain('Invalid username or password. Please try again.');
      expect(response.text).toContain('action="/admin/sign-in"');
      expect(response.headers['set-cookie']).toBeUndefined();
    });
  });
  it('returns HTTP 401 for POST /admin/instructions without a valid login and leaves the instruction queue unchanged', async () => {
    await withGallery(async agent => {
      const response = await agent.post('/admin/instructions').type('form').send({ text: 'sleep' });
      expect(response.status).toBe(401);
      expect(response.text).toContain('Gallery sign-in');
      expect((await agent.get('/instructions?after=0')).text).toBe('');
    });
  });
  it('returns HTTP 401 for POST /admin/show-photo without a valid login and leaves the instruction queue unchanged', async () => {
    await withGallery(async agent => {
      const response = await agent.post('/admin/show-photo').type('form').send({ filename: 'test1.jpg' });
      expect(response.status).toBe(401);
      expect(response.text).toContain('Gallery sign-in');
      expect((await agent.get('/instructions?after=0')).text).toBe('');
    });
  });
  it('returns HTTP 401 for PATCH /api/photos/:filename without a valid login and leaves the photo selection unchanged', async () => {
    await withGallery(async agent => {
      const response = await agent.patch('/api/photos/test1.jpg').send({ selected: true });
      expect(response.status).toBe(401);
      expect(response.text).toBe('Unauthorized');
      expect((await agent.get('/list')).text).toBe('');
    });
  });

  describe('verification', () => {
    it('reports both configuration errors when both credential variables are unset', () => {
      const result = startBackend(undefined, undefined);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('ADMIN_USERNAME');
      expect(result.stderr).toContain('ADMIN_PASSWORD');
      expect(result.stdout).not.toContain('Backend reached listen');
    });

    it('requires a login when the app is created without credentials', async () => {
      await withGallery(async agent => {
        expect((await agent.get('/admin')).text).toContain('Gallery sign-in');
        const response = await agent.post('/admin/instructions').type('form').send({ text: 'sleep' });
        expect(response.status).toBe(401);
        expect((await agent.get('/instructions?after=0')).text).toBe('');
      }, undefined, { adminCredentials: undefined });
    });

    it('renders the sign-in error for malformed JSON at sign-in', async () => {
      await withGallery(async agent => {
        const response = await agent.post('/admin/sign-in').type('json').send('{username:');
        expect(response.status).toBe(401);
        expect(response.text).toContain(signInError);
        expect(response.headers['set-cookie']).toBeUndefined();
      });
    });

    it('sets Secure on the session cookie when a trusted proxy reports HTTPS', async () => {
      await withGallery(async agent => {
        const response = await signIn(agent).set('X-Forwarded-Proto', 'https');
        expect(response.status).toBe(302);
        expect(response.headers['set-cookie'][0]).toMatch(/; Secure(?:;|$)/);
      }, undefined, { trustProxy: 'loopback' });
    });

    it('ignores HTTPS forwarding headers from an untrusted peer', async () => {
      await withGallery(async agent => {
        const response = await signIn(agent).set('X-Forwarded-Proto', 'https');
        expect(response.status).toBe(302);
        expect(response.headers['set-cookie'][0]).not.toMatch(/; Secure(?:;|$)/);
      });
    });

    it('issues distinct sessions and revokes the previous session presented at sign-in', async () => {
      await withGallery(async (agent, independentAgent, anonymous) => {
        const first = await signIn(agent);
        const independent = await signIn(independentAgent);
        const renewed = await signIn(agent);
        const firstCookie = first.headers['set-cookie'][0].split(';')[0];
        expect(independent.headers['set-cookie'][0].split(';')[0]).not.toBe(firstCookie);
        expect(renewed.headers['set-cookie'][0].split(';')[0]).not.toBe(firstCookie);
        const stale = await anonymous.get('/admin').set('Cookie', firstCookie);
        expect(stale.text).toContain('Gallery sign-in');
        expect((await agent.get('/admin')).text).toContain('<h1>Admin</h1>');
        expect((await independentAgent.get('/admin')).text).toContain('<h1>Admin</h1>');
      });
    });

    it('returns HTTP 401 before parsing malformed JSON on an unauthenticated photo selection request', async () => {
      await withGallery(async agent => {
        const response = await agent.patch('/api/photos/test1.jpg')
          .set('Content-Type', 'application/json')
          .send('{selected:');
        expect(response.status).toBe(401);
        expect((await agent.get('/list')).text).toBe('');
      });
    });

    // Relies on exact credential matching and the shared sign-in retry response.
    it('shows the same sign-in error and retry prompt for admin with the-wr0ng-password', async () => {
      await withGallery(agent => expectSignInRejected(agent, username, 'the-wr0ng-password'));
    });
    // Valid configuration preserves existing startup behavior.
    it('starts with admin and JHGK&*^(G876BC as the configured credentials', async () => {
      const result = startBackend(username, password);
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Backend reached listen');
    });
    // Relies on startup presence and whitespace validation.
    it('refuses to start and reports a configuration error when the username is empty', async () => {
      const result = startBackend('', password);
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(1);
      expect(result.stdout).not.toContain('Backend reached listen');
      expect(result.stderr).toContain('ADMIN_USERNAME');
    });
    it('refuses to start and reports a configuration error when the password is empty', async () => {
      const result = startBackend(username, '');
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(1);
      expect(result.stdout).not.toContain('Backend reached listen');
      expect(result.stderr).toContain('ADMIN_PASSWORD');
    });
    it('refuses to start and reports a configuration error when the password is whitespace-only', async () => {
      const result = startBackend(username, ' \t ');
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(1);
      expect(result.stdout).not.toContain('Backend reached listen');
      expect(result.stderr).toContain('ADMIN_PASSWORD');
    });

    // Relies on startup length validation.
    it('refuses to start and reports a configuration error when the password is 1234567890ABCDEFGHIJ0987654321ABC (33 characters)', async () => {
      const result = startBackend(username, overLimit);
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(1);
      expect(result.stdout).not.toContain('Backend reached listen');
      expect(result.stderr).toContain('ADMIN_PASSWORD');
    });
    it('starts with 1234567890ABCDEFGHIJ0987654321AB (32 characters) as the username and the dummy password', async () => {
      const result = startBackend(atLimit, password);
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Backend reached listen');
    });
    it('starts with the dummy username and 1234567890ABCDEFGHIJ0987654321AB (32 characters) as the password', async () => {
      const result = startBackend(username, atLimit);
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Backend reached listen');
    });

    // Relies on exact username and password matching and the sign-in error.
    it('shows the same sign-in error and retry prompt when the submitted username is blank', async () => {
      await withGallery(agent => expectSignInRejected(agent, '', password));
    });
    it('shows the same sign-in error and retry prompt when the submitted password is blank', async () => {
      await withGallery(agent => expectSignInRejected(agent, username, ''));
    });
    it('shows the same sign-in error and retry prompt when the submitted username is 1234567890ABCDEFGHIJ0987654321ABC (33 characters)', async () => {
      await withGallery(agent => expectSignInRejected(agent, overLimit, password));
    });
    it('shows the same sign-in error and retry prompt when the submitted password is 1234567890ABCDEFGHIJ0987654321ABC (33 characters)', async () => {
      await withGallery(agent => expectSignInRejected(agent, username, overLimit));
    });
    it('shows the sign-in error and retry prompt when only the username case differs', async () => {
      await withGallery(agent => expectSignInRejected(agent, username.toUpperCase(), password));
    });
    it('shows the sign-in error and retry prompt when only the password case differs', async () => {
      await withGallery(agent => expectSignInRejected(agent, username, password.toLowerCase()));
    });

    // Relies on exact credential matching and successful sign-in.
    it('accepts a configured username with leading and trailing spaces only when those spaces are submitted exactly', async () => {
      await withGallery(async (agent, publicAgent) => {
        await expectSignInRejected(publicAgent, username, password);
        const response = await signIn(agent, ` ${username} `, password);
        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/admin');
      }, { username: ` ${username} `, password: password });
    });
    it('accepts a configured password with leading and trailing spaces only when those spaces are submitted exactly', async () => {
      await withGallery(async (agent, publicAgent) => {
        await expectSignInRejected(publicAgent, username, password);
        const response = await signIn(agent, username, ` ${password} `);
        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/admin');
      }, { username: username, password: ` ${password} ` });
    });

    // Relies on startup length validation, exact matching and successful sign-in.
    it('takes the visitor to /admin when the configured and submitted username is 1234567890ABCDEFGHIJ0987654321AB (32 characters) and the password matches', async () => {
      await withGallery(async agent => {
        const response = await signIn(agent, atLimit, password);
        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/admin');
      }, { username: atLimit, password: password });
    });
    it('takes the visitor to /admin when the username matches and the configured and submitted password is 1234567890ABCDEFGHIJ0987654321AB (32 characters)', async () => {
      await withGallery(async agent => {
        const response = await signIn(agent, username, atLimit);
        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/admin');
      }, { username: username, password: atLimit });
    });

    // Relies on successful sign-in and each corresponding mutation guard, plus the existing gallery actions.
    it('lets a signed-in admin queue an instruction through /admin and adds it to the instruction queue', async () => {
      await withGallery(async (agent) => {
        expect((await signIn(agent)).status).toBe(302);
        expect((await agent.post('/admin/instructions').type('form').send({ text: 'sleep' })).status).toBe(302);
        const result = await agent.get('/instructions?after=0');
        expect(result.status).toBe(200);
        expect(result.text).toBe('1 sleep');
      });
    });
    it('lets a signed-in admin request SHOW through /admin and queues the SHOW instruction', async () => {
      await withGallery(async (agent) => {
        expect((await signIn(agent)).status).toBe(302);
        expect((await agent.post('/admin/show-photo').type('form').send({ filename: 'test1.jpg' })).status).toBe(302);
        const result = await agent.get('/instructions?after=0');
        expect(result.status).toBe(200);
        expect(result.text).toBe('1 SHOW /images/test1.jpg');
      });
    });
    it('lets a signed-in admin change a photo selection through /admin and updates the selection', async () => {
      await withGallery(async (agent) => {
        expect((await signIn(agent)).status).toBe(302);
        expect((await agent.patch('/api/photos/test1.jpg').send({ selected: true })).status).toBe(200);
        const result = await agent.get('/list');
        expect(result.status).toBe(200);
        expect(result.text).toBe('/images/test1.jpg');
      });
    });

    // Relies on admin-page and mutation guards, plus the existing public read routes.
    it('serves GET /instructions?after=0 without an admin login and returns the queued instructions', async () => {
      await withGallery(async (agent, publicAgent) => {
        expect((await signIn(agent)).status).toBe(302);
        expect((await agent.post('/admin/instructions').type('form').send({ text: 'sleep' })).status).toBe(302);
        const result = await publicAgent.get('/instructions?after=0');
        expect(result.status).toBe(200);
        expect(result.text).toBe('1 sleep');
      });
    });
    it('serves a photo from GET /images/:filename without an admin login and returns the photo bytes', async () => {
      await withGallery(async agent => {
        const response = await agent.get('/images/test1.jpg');
        expect(response.status).toBe(200);
        expect(response.body).toEqual(await fs.readFile(path.resolve(__dirname, '../../../test-fixtures/images/test1.jpg')));
      });
    });
    it('serves GET /list without an admin login and returns the selected photo paths', async () => {
      await withGallery(async (agent, publicAgent) => {
        expect((await signIn(agent)).status).toBe(302);
        expect((await agent.patch('/api/photos/test1.jpg').send({ selected: true })).status).toBe(200);
        const result = await publicAgent.get('/list');
        expect(result.status).toBe(200);
        expect(result.text).toBe('/images/test1.jpg');
      });
    });
    it('serves GET /simulator without an admin login and shows the simulator page', async () => {
      await withGallery(async agent => {
        const response = await agent.get('/simulator');
        expect(response.status).toBe(200);
        expect(response.text).toContain('Photo Frame Simulator');
      });
    });
  });
});
