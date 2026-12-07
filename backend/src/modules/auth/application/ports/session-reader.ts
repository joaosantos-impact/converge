export interface SessionUser {
  id: string;
  email: string;
  name: string;
  [field: string]: unknown;
}

export interface UserSession {
  user: SessionUser;
  session: unknown;
}

/** Resolves the signed-in user from request headers (cookies). */
export abstract class SessionReader {
  abstract read(headers: Headers): Promise<UserSession | null>;
}
