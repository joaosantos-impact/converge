"use client";

import { useState, useMemo } from "react";
import { signUp } from "@/lib/auth-client";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AUTH_INPUT, AUTH_LABEL, AUTH_BUTTON } from "./styles";
import { Label } from "@/components/ui/label";
import { SocialSignInButtons } from "./SocialSignInButtons";

interface PasswordStrength {
  score: number; // 0-4
  label: string;
  color: string;
}

function getPasswordStrength(password: string): PasswordStrength {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) return { score: 1, label: 'Fraca', color: 'bg-red-500' };
  if (score === 2) return { score: 2, label: 'Razoável', color: 'bg-orange-500' };
  if (score === 3) return { score: 3, label: 'Boa', color: 'bg-yellow-500' };
  return { score: 4, label: 'Forte', color: 'bg-emerald-500' };
}

export function SignUpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/dashboard";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<string | null>(null);

  const strength = useMemo(() => 
    password.length > 0 ? getPasswordStrength(password) : null
  , [password]);

  const passwordsMatch = confirmPassword.length === 0 || password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Client-side validation
    if (!name.trim()) {
      setError("Nome é obrigatório");
      return;
    }

    if (!email.includes("@") || !email.includes(".")) {
      setError("Email inválido");
      return;
    }

    if (password.length < 8) {
      setError("A password deve ter pelo menos 8 caracteres");
      return;
    }

    if (strength && strength.score < 2) {
      setError("A password é demasiado fraca. Adiciona maiúsculas, números ou caracteres especiais.");
      return;
    }

    if (password !== confirmPassword) {
      setError("As passwords não coincidem");
      return;
    }

    setIsLoading(true);

    try {
      const result = await signUp.email({
        email,
        password,
        name,
      });

      if (result.error) {
        setError(result.error.message || "Erro ao criar conta");
      } else {
        router.push("/dashboard");
        router.refresh();
      }
    } catch {
      setError("Ocorreu um erro inesperado");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 w-full">
      <SocialSignInButtons
        callbackUrl={callbackUrl}
        disabled={isLoading}
        onError={setError}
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
        <Label htmlFor="name" className={AUTH_LABEL}>Nome</Label>
        <Input
          id="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          placeholder="O teu nome"
          disabled={isLoading}
          className={AUTH_INPUT}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="email" className={AUTH_LABEL}>Email</Label>
        <Input
          id="email"
          type="email"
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
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          placeholder="Mín. 8 caracteres"
          disabled={isLoading}
          className={AUTH_INPUT}
        />
        {/* Password strength indicator */}
        {strength && (
          <div className="space-y-1.5">
            <div className="flex gap-1">
              {[1, 2, 3, 4].map(i => (
                <div
                  key={i}
                  className={`h-1 flex-1 transition-colors ${
                    i <= strength.score ? strength.color : 'bg-white/10'
                  }`}
                />
              ))}
            </div>
            <p className={`text-[11px] ${strength.score <= 1 ? 'text-red-400' : 'text-white/45'}`}>
              {strength.label}
              {strength.score < 3 && ' — usa maiúsculas, números e símbolos'}
            </p>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirmPassword" className={AUTH_LABEL}>Confirmar Password</Label>
        <Input
          id="confirmPassword"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
          placeholder="Confirma a password"
          disabled={isLoading}
          className={`${AUTH_INPUT} ${
            !passwordsMatch ? 'border-red-500 focus:border-red-500' : ''
          }`}
        />
        {!passwordsMatch && (
          <p className="text-[11px] text-red-500">As passwords não coincidem</p>
        )}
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
        {isLoading ? <div className="w-4 h-4 border-2 border-black/30 border-t-black animate-spin" /> : 'Criar Conta'}
      </Button>
    </form>
  );
}
