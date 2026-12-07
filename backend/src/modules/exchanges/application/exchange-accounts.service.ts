import { Injectable, Logger } from '@nestjs/common';
import { invalid, notFound } from '../../../shared/errors/application-error';
import { connectionErrorMessage } from '../domain/connection-error';
import type { ExchangeCredentials, StoredExchangeAccount } from '../domain/exchange-account';
import { maskStoredKey, previewKey } from '../domain/key-preview';
import { exchangeName, requiresPassphrase } from '../domain/supported-exchanges';
import { ExchangeConnector } from './exchange-connector';
import { CredentialCipher } from './ports/credential-cipher';
import { ExchangeAccountChanges, ExchangeAccountRepository } from './ports/exchange-account.repository';
import { ExchangeGateway } from './ports/exchange-gateway';
import { SyncRequester } from './ports/sync-requester';

export interface NewAccountInput {
  name: string;
  exchange: string;
  apiKey: string;
  apiSecret: string;
  apiPassphrase?: string;
}

export type AccountUpdateInput = Partial<Omit<NewAccountInput, 'exchange'>> & { isActive?: boolean };

const HIDDEN = '••••••••';

/** Connecting, listing, editing and removing the user's exchange accounts. */
@Injectable()
export class ExchangeAccountsService {
  private readonly log = new Logger(ExchangeAccountsService.name);

  constructor(
    private readonly accounts: ExchangeAccountRepository,
    private readonly cipher: CredentialCipher,
    private readonly gateway: ExchangeGateway,
    private readonly connector: ExchangeConnector,
    private readonly sync: SyncRequester,
  ) {}

  async list(userId: string) {
    const accounts = await this.accounts.list(userId);
    return accounts.map((a) => ({ ...a, apiKey: maskStoredKey(a.apiKey) }));
  }

  async details(userId: string, id: string) {
    const a = await this.require(userId, id);
    return {
      id: a.id, name: a.name, exchange: a.exchange, isActive: a.isActive,
      lastSyncAt: a.lastSyncAt, lastSyncTradeCount: a.lastSyncTradeCount, createdAt: a.createdAt, updatedAt: a.updatedAt,
      // Only the public key is previewed: no part of the secret or passphrase ever leaves the server.
      apiKeyPreview: this.preview(a.apiKey),
      hasPassphrase: !!a.apiPassphrase,
    };
  }

  /** Test the credentials, store them encrypted and start a first sync. */
  async connect(userId: string, input: NewAccountInput) {
    if (requiresPassphrase(input.exchange) && !input.apiPassphrase) throw invalid(`A ${exchangeName(input.exchange)} pede também a passphrase da API`);
    await this.verify({ ...input, apiPassphrase: input.apiPassphrase ?? null });
    const account = await this.accounts.create({
      userId, name: input.name, exchange: input.exchange,
      apiKey: this.cipher.encrypt(input.apiKey),
      apiSecret: this.cipher.encrypt(input.apiSecret),
      apiPassphrase: input.apiPassphrase ? this.cipher.encrypt(input.apiPassphrase) : null,
    });
    this.sync.requestSync(userId, true).catch((err) => this.log.error(`Auto-sync enqueue failed for ${account.name}:`, err));
    return { id: account.id, name: account.name, exchange: account.exchange, isActive: account.isActive, createdAt: account.createdAt };
  }

  /** New credentials are tested (with the stored ones they don't replace) before saving. */
  async update(userId: string, id: string, input: AccountUpdateInput) {
    const existing = await this.require(userId, id);
    if (input.apiKey || input.apiSecret || input.apiPassphrase) await this.verify(mergedCredentials(this.connector.decrypt(existing), input));
    const account = await this.accounts.update(id, this.changes(input));
    return { id: account.id, name: account.name, exchange: account.exchange, isActive: account.isActive, updatedAt: account.updatedAt };
  }

  async remove(userId: string, id: string) {
    await this.require(userId, id);
    await this.accounts.delete(id);
    return { success: true };
  }

  private async require(userId: string, id: string): Promise<StoredExchangeAccount> {
    const account = await this.accounts.find(userId, id);
    if (!account) throw notFound('Conta não encontrada');
    return account;
  }

  private async verify(credentials: ExchangeCredentials): Promise<void> {
    try {
      await this.gateway.verify(credentials);
    } catch (err) {
      this.log.warn(`Connection test failed for ${credentials.exchange}:`, err);
      throw invalid(connectionErrorMessage(err, credentials.exchange));
    }
  }

  private changes(input: AccountUpdateInput): ExchangeAccountChanges {
    const changes: ExchangeAccountChanges = {};
    if (input.name !== undefined) changes.name = input.name;
    if (input.isActive !== undefined) changes.isActive = input.isActive;
    if (input.apiKey !== undefined) changes.apiKey = this.cipher.encrypt(input.apiKey);
    if (input.apiSecret !== undefined) changes.apiSecret = this.cipher.encrypt(input.apiSecret);
    if (input.apiPassphrase !== undefined) changes.apiPassphrase = input.apiPassphrase ? this.cipher.encrypt(input.apiPassphrase) : null;
    return changes;
  }

  private preview(stored: string): string {
    try {
      return previewKey(this.cipher.decrypt(stored));
    } catch {
      return HIDDEN;
    }
  }
}

function mergedCredentials(stored: ExchangeCredentials, input: AccountUpdateInput): ExchangeCredentials {
  return {
    exchange: stored.exchange,
    apiKey: input.apiKey || stored.apiKey,
    apiSecret: input.apiSecret || stored.apiSecret,
    apiPassphrase: input.apiPassphrase || stored.apiPassphrase,
  };
}
