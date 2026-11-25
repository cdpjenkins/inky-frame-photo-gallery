#!/usr/bin/env node

import { createApp } from './app';
import { isValidAdminCredential } from './adminAuthorization';
import debug from 'debug';
import http from 'http';

const debugLog = debug('inky-frame-photo-gallery-backend-ts:server');

function normalizePort(val: string): number | string | false {
  const port = parseInt(val, 10);

  if (isNaN(port)) {
    return val;
  }

  if (port >= 0) {
    return port;
  }

  return false;
}

function readAdminCredential(name: string): string | undefined {
  const value = process.env[name];
  if (!isValidAdminCredential(value)) {
    console.error(`Admin configuration error: ${name} must contain a non-whitespace character and be at most 32 characters`);
    return undefined;
  }
  return value;
}

const username = readAdminCredential('ADMIN_USERNAME');
const password = readAdminCredential('ADMIN_PASSWORD');
if (username === undefined || password === undefined) {
  process.exit(1);
}

const app = createApp({
  imageDir: process.env.IMAGE_DIR || './images',
  adminCredentials: { username, password },
  trustProxy: process.env.TRUST_PROXY,
});

const port = normalizePort(process.env.PORT || '3000');
app.set('port', port);

const server = http.createServer(app);

function onError(error: NodeJS.ErrnoException): void {
  if (error.syscall !== 'listen') {
    throw error;
  }

  const bind = typeof port === 'string'
    ? 'Pipe ' + port
    : 'Port ' + port;

  switch (error.code) {
    case 'EACCES':
      console.error(bind + ' requires elevated privileges');
      process.exit(1);
      break;
    case 'EADDRINUSE':
      console.error(bind + ' is already in use');
      process.exit(1);
      break;
    default:
      throw error;
  }
}

function onListening(): void {
  const addr = server.address();
  const bind = typeof addr === 'string'
    ? 'pipe ' + addr
    : 'port ' + addr?.port;
  debugLog('Listening on ' + bind);
}

server.listen(port);
server.on('error', onError);
server.on('listening', onListening);
