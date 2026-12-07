"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { signIn, twoFactor } from "@/lib/auth-client";
import { OtpInput } from "@/components/ui/otp-input";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AUTH_INPUT, AUTH_LABEL, AUTH_BUTTON } from "./styles";
import { Label } from "@/components/ui/label";
import { SocialSignInButtons } from "./SocialSignInButtons";

export function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/dashboard";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [socialError, setSocialError] = useState<string | null>(null);
  const [socialLoading, setSocialLoading] = useState<string | null>(null);

  // With 2FA on, the password step answers "twoFactorRedirect" and a code step follows.
  const [needsCode, setNeedsCode] = useState(false);

  const done = () => {
    router.push(callbackUrl);
    router.refresh();
  };

  const signInMutation = useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      const result = await signIn.email(credentials);
      if (result.error) throw new Error(result.error.message ?? "Falha ao entrar");
      return result;
    },
    onSuccess: (result) => {
      if (result.data && "twoFactorRedirect" in result.data && result.data.twoFactorRedirect) setNeedsCode(true);
      else done();
    },
  });

  const error = signInMutation.error?.message ?? socialError;
  const isLoading = signInMutation.isPending;

  if (needsCode) return <TwoFactorStep onDone={done} onBack={() => setNeedsCode(false)} />;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSocialError(null);
    signInMutation.reset();
    signInMutation.mutate({ email, password });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 w-full">
      <SocialSignInButtons
        callbackUrl={callbackUrl}
        disabled={isLoading}
        onError={setSocialError}
        socialLoading={socialLoading}
        onSocialLoadingChange={setSocialLoading}
      />

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-white/10" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-[#050505] px-2 text-white/35">ou</span>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="email" className={AUTH_LABEL}>Email</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email username"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder="tu@exemplo.com"
          disabled={isLoading}
          className={AUTH_INPUT}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password" className={AUTH_LABEL}>Password</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          placeholder="A tua password"
          disabled={isLoading}
          className={AUTH_INPUT}
        />
      </div>

      {error && (
        <div className="p-3 text-sm text-destructive bg-destructive/10">
          {error}
        </div>
      )}

      <Button 
        type="submit" 
        className={AUTH_BUTTON} 
        disabled={isLoading}
      >
        {isLoading ? <div className="w-4 h-4 border-2 border-black/30 border-t-black animate-spin" /> : 'Entrar'}
      </Button>
    </form>
  );
}

/** Second step of a 2FA sign-in: the 6-digit code from the authenticator app, or a backup code. */
function TwoFactorStep({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState(false);
  const verify = useMutation({
    mutationFn: async (c: string) => {
      const result = backup ? await twoFactor.verifyBackupCode({ code: c.trim(), trustDevice: true }) : await twoFactor.verifyTotp({ code: c, trustDevice: true });
      if (result.error) throw new Error(backup ? "Código de recuperação inválido" : "Código inválido. Confirma a hora do telemóvel e tenta de novo.");
    },
    onSuccess: onDone,
    onError: () => setCode(""),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code) verify.mutate(code);
  };
  return (
    <form onSubmit={submit} className="w-full space-y-5">
      <div className="space-y-1">
        <h2 className="text-lg font-medium text-white">Verificação em dois passos</h2>
        <p className="text-sm text-white/60">{backup ? "Escreve um dos códigos de recuperação que guardaste." : "Escreve o código de 6 dígitos da tua app de autenticação."}</p>
      </div>
      {backup ? (
        <Input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" autoFocus aria-label="Código de recuperação" className={AUTH_INPUT} disabled={verify.isPending} />
      ) : (
        <OtpInput value={code} onChange={setCode} onComplete={(c) => verify.mutate(c)} autoFocus disabled={verify.isPending} boxClassName="border-white/15 bg-white/[0.04] text-white" />
      )}
      {verify.error && <div className="bg-destructive/10 p-3 text-sm text-destructive" role="alert">{verify.error.message}</div>}
      <Button type="submit" className={AUTH_BUTTON} disabled={verify.isPending || !code}>
        {verify.isPending ? "A verificar…" : "Entrar"}
      </Button>
      <div className="flex justify-between text-sm">
        <button type="button" onClick={onBack} className="hit-slop text-white/60 hover:text-white">← Voltar</button>
        <button type="button" onClick={() => { setBackup((b) => !b); setCode(""); }} className="hit-slop text-white/60 hover:text-white">
          {backup ? "Usar a app" : "Usar código de recuperação"}
        </button>
      </div>
    </form>
  );
}
