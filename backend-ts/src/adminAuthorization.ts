import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf16le').digest();
}

export function isValidAdminCredential(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && [...value].length <= 32;
}

export class AdminAuthorization {
  private readonly sessions = new Set<Buffer>();
  private readonly username: Buffer;
  private readonly password: Buffer;

  constructor(credentials: { username: string; password: string }) {
    this.username = digest(credentials.username);
    this.password = digest(credentials.password);
  }

  matchesCredentials(username: unknown, password: unknown): boolean {
    if (!isValidAdminCredential(username) || !isValidAdminCredential(password)) {
      return false;
    }
    const usernameMatches = timingSafeEqual(digest(username), this.username);
    const passwordMatches = timingSafeEqual(digest(password), this.password);
    return usernameMatches && passwordMatches;
  }

  private findSession(token: unknown): Buffer | undefined {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
      return undefined;
    }
    const candidate = digest(token);
    let match: Buffer | undefined;
    for (const session of this.sessions) {
      if (timingSafeEqual(candidate, session)) match = session;
    }
    return match;
  }

  hasSession(token: unknown): boolean {
    return this.findSession(token) !== undefined;
  }

  startSession(previousToken: unknown): string {
    const previousSession = this.findSession(previousToken);
    if (previousSession) this.sessions.delete(previousSession);
    const token = randomBytes(32).toString('hex');
    this.sessions.add(digest(token));
    return token;
  }
}
