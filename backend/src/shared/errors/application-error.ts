export type ErrorKind = 'invalid' | 'not-found' | 'rate-limited' | 'unavailable';

/** An expected failure of a use case; the HTTP layer maps `kind` to a status. Messages are user-facing (PT-PT). */
export class ApplicationError extends Error {
  constructor(
    readonly kind: ErrorKind,
    message: string,
  ) {
    super(message);
  }
}

export const invalid = (message: string) => new ApplicationError('invalid', message);
export const notFound = (message: string) => new ApplicationError('not-found', message);
