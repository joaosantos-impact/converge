/** A user-facing message for a failed connection test (CCXT errors are in English and technical). */
export function connectionErrorMessage(err: unknown, exchange: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  const rule = RULES.find((r) => r.test(lower));
  if (rule) return rule.message(exchange);
  const hint = raw.length <= 80 ? raw : raw.slice(0, 77) + '...';
  return `Falha ao conectar à exchange: ${hint}`;
}

const has = (s: string, ...words: string[]) => words.some((w) => s.includes(w));

const RULES: { test: (lower: string) => boolean; message: (exchange: string) => string }[] = [
  { test: (s) => has(s, 'invalid api-key', 'invalid apikey'), message: () => 'API Key inválida. Verifica se copiaste a chave corretamente.' },
  { test: (s) => s.includes('signature') && has(s, 'invalid', 'not valid'), message: () => 'API Secret inválida. Verifica se copiaste o secret corretamente.' },
  {
    test: (s) => s.includes('ip') && has(s, 'whitelist', 'restrict'),
    message: (exchange) => `IP não permitido. Na ${exchange}, adiciona o IP do servidor à whitelist da API ou remove a restrição.`,
  },
  { test: (s) => has(s, 'econnrefused', 'enotfound'), message: () => 'Não foi possível contactar a exchange. Verifica a tua ligação à internet.' },
  { test: (s) => has(s, 'etimedout', 'timeout'), message: () => 'A exchange demorou demasiado a responder. Tenta novamente.' },
  { test: (s) => has(s, '429', 'rate limit'), message: () => 'Demasiados pedidos. Aguarda alguns minutos e tenta novamente.' },
  {
    test: (s) => has(s, 'permission', 'not allowed'),
    message: () => 'A API key não tem permissões de leitura. Ativa "Enable Reading" nas definições da API.',
  },
];
