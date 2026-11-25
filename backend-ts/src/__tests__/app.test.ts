import request from 'supertest';
import { createApp } from '../app';

describe('404 error handling', () => {
  it('should return 404 for unknown routes', async () => {
    const app = createApp({ imageDir: './images' });
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve, reject) => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
      listener.once('error', reject);
    });
    try {
      const response = await request(server).get('/unknown-route');
      expect(response.status).toBe(404);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
    }
  });
});
