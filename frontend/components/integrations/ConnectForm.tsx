'use client';

import { useState, type FormEvent } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIdempotentPost } from '@/lib/idempotency';
import type { Integration } from '@/lib/integrations';
import { ExchangeLogo } from './ExchangeLogo';

type Field = 'apiKey' | 'apiSecret' | 'apiPassphrase';

/**
 * Connect an exchange: the server tests the keys before saving them, so a wrong key
 * shows its error here, under the form, instead of failing later in a sync.
 */
export function ConnectForm({ integration, existing, onSuccess, onCancel }: { integration: Integration; existing: number; onSuccess: () => void; onCancel: () => void }) {
  const post = useIdempotentPost();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', apiKey: '', apiSecret: '', apiPassphrase: '' });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const defaultName = existing > 0 ? `${integration.name} ${existing + 1}` : integration.name;
  const missing = (['apiKey', 'apiSecret', ...(integration.requiresPassphrase ? ['apiPassphrase'] : [])] as Field[]).filter((k) => !form[k].trim());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (missing.length) return setError('Preenche os campos em falta.');
    setSending(true);
    setError(null);
    try {
      const res = await post('/api/exchange-accounts', {
        name: form.name.trim() || defaultName,
        exchange: integration.id,
        apiKey: form.apiKey.trim(),
        apiSecret: form.apiSecret.trim(),
        apiPassphrase: form.apiPassphrase.trim() || undefined,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.message || body.error || 'Não foi possível ligar a exchange.');
        return;
      }
      toast.success(`${integration.name} ligada. A primeira sincronização já começou.`);
      onSuccess();
    } catch {
      setError('Sem ligação ao servidor. Tenta outra vez.');
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="flex items-center gap-3">
        <ExchangeLogo integration={integration} size={40} />
        <div className="min-w-0">
          <p className="font-medium">{integration.name}</p>
          <p className="text-xs text-muted-foreground">{integration.description}</p>
        </div>
      </div>

      <div className="flex gap-2.5 rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden />
        <div className="space-y-1.5">
          <p>
            Cria uma chave <strong className="font-medium text-foreground">só de leitura</strong>: sem trading nem levantamentos. Testamos a chave antes de a guardar, cifrada.
          </p>
          {integration.docsUrl && (
            <a href={integration.docsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-foreground hover:underline">
              Como criar a chave na {integration.name}
              <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
        </div>
      </div>

      <div className="space-y-3.5">
        <FormField id="name" label="Nome" hint="Opcional. Ajuda a distinguir várias contas.">
          <Input id="name" value={form.name} onChange={set('name')} placeholder={defaultName} autoComplete="off" />
        </FormField>
        <FormField id="apiKey" label="API Key">
          <Input id="apiKey" value={form.apiKey} onChange={set('apiKey')} autoComplete="off" spellCheck={false} className="font-mono text-sm" aria-invalid={!!error && !form.apiKey.trim()} />
        </FormField>
        <FormField id="apiSecret" label="API Secret">
          <Input id="apiSecret" type="password" value={form.apiSecret} onChange={set('apiSecret')} autoComplete="off" className="font-mono text-sm" aria-invalid={!!error && !form.apiSecret.trim()} />
        </FormField>
        {integration.requiresPassphrase && (
          <FormField id="apiPassphrase" label="Passphrase" hint={`A ${integration.name} pede a passphrase que escolheste ao criar a chave.`}>
            <Input id="apiPassphrase" type="password" value={form.apiPassphrase} onChange={set('apiPassphrase')} autoComplete="off" aria-invalid={!!error && !form.apiPassphrase.trim()} />
          </FormField>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <Button type="button" variant="outline" onClick={onCancel} className="flex-1">
          Cancelar
        </Button>
        <Button type="submit" disabled={sending} className="flex-1">
          {sending ? 'A testar a chave…' : 'Ligar'}
        </Button>
      </div>
    </form>
  );
}

function FormField({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
