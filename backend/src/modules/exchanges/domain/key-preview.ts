/** "****" + the last 4 characters of the stored (encrypted) key: shows which key it is without decrypting. */
export function maskStoredKey(storedKey: string): string {
  return `****${storedKey.slice(-4)}`;
}

/** First and last 4 characters of a plain key, the middle dotted. */
export function previewKey(plain: string): string {
  if (plain.length <= 8) return '••••••••';
  return `${plain.slice(0, 4)}${'•'.repeat(Math.min(plain.length - 8, 20))}${plain.slice(-4)}`;
}
