import request from 'supertest';
import dedent from 'dedent';
import path from 'path';
import fs from 'fs';
import http from 'node:http';
import { createApp } from '../../app';

const testImageDir = path.join(__dirname, '../../../test-fixtures/images');
const testMetadataPath = path.join(__dirname, '../../../test-fixtures/test-metadata.json');

let testApp: http.Server;
const servers: http.Server[] = [];

async function listen(app: ReturnType<typeof createApp>): Promise<http.Server> {
  const server = http.createServer(app);
  // Supertest sends requests to IPv4 loopback, so bind the listener there too.
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  servers.push(server);
  return server;
}

beforeEach(async () => {
  if (fs.existsSync(testMetadataPath)) {
    fs.unlinkSync(testMetadataPath);
  }
  testApp = await listen(createApp({ bypassAdminLoginForTests: true, imageDir: testImageDir, metadataPath: testMetadataPath }));
});

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  })));
  if (fs.existsSync(testMetadataPath)) {
    fs.unlinkSync(testMetadataPath);
  }
});

describe('GET /', () => {
  it('should render the index page with title Photo Gallery', async () => {
    const response = await request(testApp).get('/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('Photo Gallery');
    expect(response.text).not.toContain('Express');
  });

  it('should contain links to /list and /admin', async () => {
    const response = await request(testApp).get('/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('href="/list"');
    expect(response.text).toContain('href="/admin"');
  });
});

describe('GET /list', () => {
  it('should return only selected photos', async () => {
    await request(testApp).patch('/api/photos/test1.jpg').send({ selected: true });
    await request(testApp).patch('/api/photos/test3.jpg').send({ selected: true });

    const response = await request(testApp).get('/list');

    expect(response.status).toBe(200);
    expect(response.type).toBe('text/plain');
    expect(response.text).toBe(dedent`
      /images/test1.jpg
      /images/test3.jpg
    `);
  });

  it('should return empty list when no photos are selected', async () => {
    const response = await request(testApp).get('/list');

    expect(response.status).toBe(200);
    expect(response.type).toBe('text/plain');
    expect(response.text).toBe('');
  });

  it('should return 404 without leaking internal info when directory does not exist', async () => {
    const nonExistentDir = path.join(__dirname, '../../../non-existent-directory');
    const appWithBadDir = await listen(createApp({ bypassAdminLoginForTests: true, imageDir: nonExistentDir }));

    const response = await request(appWithBadDir).get('/list');

    expect(response.status).toBe(404);
    expect(response.type).toBe('application/json');
    expect(response.body).toEqual({ error: 'Not found' });
    expect(JSON.stringify(response.body)).not.toContain('ENOENT');
    expect(JSON.stringify(response.body)).not.toContain('scandir');
    expect(JSON.stringify(response.body)).not.toContain(nonExistentDir);
  });
});

describe('GET /admin', () => {
  it('should return 200 with HTML content', async () => {
    const response = await request(testApp).get('/admin');

    expect(response.status).toBe(200);
    expect(response.type).toBe('text/html');
  });

  it('should render an img tag for each image in the directory', async () => {
    const response = await request(testApp).get('/admin');

    expect(response.text).toContain('<img src="/images/test1.jpg"');
    expect(response.text).toContain('<img src="/images/test2.jpg"');
    expect(response.text).toContain('<img src="/images/test3.jpg"');
  });

  it('should not render img tags for non-jpg files', async () => {
    const response = await request(testApp).get('/admin');

    expect(response.text).not.toContain('readme.txt');
  });

  it('should include selection state in data-selected attribute', async () => {
    await request(testApp).patch('/api/photos/test1.jpg').send({ selected: true });

    const response = await request(testApp).get('/admin');

    expect(response.text).toContain('data-selected="true"');
    expect(response.text).toContain('data-selected="false"');
  });

  it('should display selected photos section at top when photos are selected', async () => {
    await request(testApp).patch('/api/photos/test1.jpg').send({ selected: true });
    await request(testApp).patch('/api/photos/test2.jpg').send({ selected: true });

    const response = await request(testApp).get('/admin');

    expect(response.text).toContain('selected-photos-section');
    expect(response.text).toContain('selected-photos-container');
  });

  it('should show only selected photos in the selected photos section', async () => {
    await request(testApp).patch('/api/photos/test1.jpg').send({ selected: true });
    await request(testApp).patch('/api/photos/test3.jpg').send({ selected: true });

    const response = await request(testApp).get('/admin');

    const selectedSectionStart = response.text.indexOf('selected-photos-section');
    const selectedSectionEnd = response.text.indexOf('class="gallery"');
    const selectedSection = response.text.substring(selectedSectionStart, selectedSectionEnd);

    expect(selectedSection).toContain('test1.jpg');
    expect(selectedSection).toContain('test3.jpg');
    expect(selectedSection).not.toContain('test2.jpg');
  });

  it('should display selected photos in both selected section and main gallery', async () => {
    await request(testApp).patch('/api/photos/test1.jpg').send({ selected: true });

    const response = await request(testApp).get('/admin');

    const firstOccurrence = response.text.indexOf('test1.jpg');
    const secondOccurrence = response.text.indexOf('test1.jpg', firstOccurrence + 1);

    expect(firstOccurrence).toBeGreaterThan(-1);
    expect(secondOccurrence).toBeGreaterThan(-1);
  });

  it('should return 404 without leaking internal info when directory does not exist', async () => {
    const nonExistentDir = path.join(__dirname, '../../../non-existent-directory');
    const appWithBadDir = await listen(createApp({ bypassAdminLoginForTests: true, imageDir: nonExistentDir }));

    const response = await request(appWithBadDir).get('/admin');

    expect(response.status).toBe(404);
    expect(response.type).toBe('application/json');
    expect(response.body).toEqual({ error: 'Not found' });
    expect(JSON.stringify(response.body)).not.toContain('ENOENT');
    expect(JSON.stringify(response.body)).not.toContain('scandir');
    expect(JSON.stringify(response.body)).not.toContain(nonExistentDir);
  });
});

describe('GET /images/:filename', () => {
  it('should return the image file with correct content type', async () => {
    const response = await request(testApp).get('/images/test1.jpg');

    expect(response.status).toBe(200);
    expect(response.type).toBe('image/jpeg');
    expect(response.body).toBeInstanceOf(Buffer);
  });

  it('should return 404 for non-jpg files', async () => {
    const response = await request(testApp).get('/images/readme.txt');

    expect(response.status).toBe(404);
  });

  it('should return 404 for non-existent files', async () => {
    const response = await request(testApp).get('/images/nonexistent.jpg');

    expect(response.status).toBe(404);
  });

  it('should prevent directory traversal attacks', async () => {
    const response = await request(testApp).get('/images/../should-not-be-accessible.jpg');

    expect(response.status).toBe(404);
  });

  it('should return 404 without leaking internal info when directory does not exist', async () => {
    const nonExistentDir = path.join(__dirname, '../../../non-existent-directory');
    const appWithBadDir = await listen(createApp({ bypassAdminLoginForTests: true, imageDir: nonExistentDir }));

    const response = await request(appWithBadDir).get('/images/test1.jpg');

    expect(response.status).toBe(404);
    expect(response.type).toBe('application/json');
    expect(response.body).toEqual({ error: 'Not found' });
    expect(JSON.stringify(response.body)).not.toContain('ENOENT');
    expect(JSON.stringify(response.body)).not.toContain('sendFile');
    expect(JSON.stringify(response.body)).not.toContain(nonExistentDir);
  });
});

describe('PATCH /api/photos/:filename', () => {
  it('should update photo selection state to true', async () => {
    const response = await request(testApp)
      .patch('/api/photos/test1.jpg')
      .send({ selected: true });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ selected: true });
  });

  it('should update photo selection state to false', async () => {
    const response = await request(testApp)
      .patch('/api/photos/test1.jpg')
      .send({ selected: false });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ selected: false });
  });

  it('should return 404 for non-existent photo', async () => {
    const response = await request(testApp)
      .patch('/api/photos/nonexistent.jpg')
      .send({ selected: true });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Not found' });
  });
});