/** Encrypts API credentials at rest. */
export abstract class CredentialCipher {
  abstract encrypt(plain: string): string;
  abstract decrypt(stored: string): string;
}
