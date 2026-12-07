/** Asks for a sync of the user's accounts (implemented by the sync module). */
export abstract class SyncRequester {
  /** Fire and forget; `skipCooldown` for a just-added account. */
  abstract requestSync(userId: string, skipCooldown: boolean): Promise<unknown>;
}
