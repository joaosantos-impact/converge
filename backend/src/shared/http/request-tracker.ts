/**
 * Who a request counts against for rate limits. Every browser call reaches the API through the
 * Next proxy, so the socket IP is the same for all users: signed-in requests are keyed by their
 * session, anonymous ones by the client IP the edge reports.
 */
const SESSION_COOKIES = ['__Secure-better-auth.session_token', 'better-auth.session_token'];

interface TrackedRequest {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
}

const header = (req: TrackedRequest, name: string): string | undefined => {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v;
};

export function sessionToken(cookieHeader: string | undefined): string | null {
  for (const part of (cookieHeader ?? '').split(';')) {
    const eq = part.indexOf('=');
    const name = part.slice(0, eq).trim();
    // The value is "token.signature"; the token alone identifies the session.
    if (eq > 0 && SESSION_COOKIES.includes(name)) return decodeURIComponent(part.slice(eq + 1).trim()).split('.')[0] || null;
  }
  return null;
}

export function clientIp(req: TrackedRequest): string {
  const forwarded = header(req, 'x-forwarded-for')?.split(',')[0]?.trim();
  return header(req, 'x-real-ip')?.trim() || forwarded || req.ip || 'unknown';
}

export function requestTracker(req: Record<string, unknown>): Promise<string> {
  const r = req as unknown as TrackedRequest;
  const token = sessionToken(header(r, 'cookie'));
  return Promise.resolve(token ? `session:${token}` : `ip:${clientIp(r)}`);
}
