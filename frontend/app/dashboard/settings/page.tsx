'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormSkeleton } from '@/components/skeletons';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { useSession, signOut, updateUser } from '@/lib/auth-client';
import { useCurrency } from '@/app/providers';
import { useTheme } from 'next-themes';
import { TwoFactorSetup } from '@/components/TwoFactorSetup';
import { toast } from 'sonner';
import { FadeIn } from '@/components/animations';
import { Camera, Loader2 } from 'lucide-react';
import { initialsOf } from '@/lib/use-hydrated';

export default function SettingsPage() {
  const { data: session, isPending, refetch } = useSession();
  const router = useRouter();
  const { currency, setCurrency } = useCurrency();
  const { theme, setTheme } = useTheme();
  const [loading, setLoading] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Profile
  const [profileName, setProfileName] = useState('');
  const [profileImageUrl, setProfileImageUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  
  // Password change
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  
  useEffect(() => {
    if (isPending) return;
    if (!session) {
      router.push('/sign-in');
      return;
    }
    setProfileName(session.user?.name ?? '');
    setProfileImageUrl(session.user?.image ?? '');
    setLoading(false);
  }, [session, isPending, router]);

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const { error } = await updateUser({
        name: profileName.trim() || undefined,
        image: profileImageUrl.trim() || undefined,
      });
      if (error) {
        toast.error(error.message ?? 'Erro ao guardar perfil');
        return;
      }
      await refetch?.();
      toast.success('Perfil atualizado');
    } catch {
      toast.error('Erro ao guardar perfil');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setProfileImageUrl(dataUrl);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      router.push('/sign-in');
    } finally {
      setSigningOut(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast.error('Passwords não coincidem');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('Password deve ter pelo menos 8 caracteres');
      return;
    }

    setChangingPassword(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      if (response.ok) {
        toast.success('Password alterada com sucesso');
        setPasswordDialogOpen(false);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        const data = await response.json();
        toast.error(data.error || 'Erro ao alterar password');
      }
    } catch {
      toast.error('Erro ao alterar password');
    } finally {
      setChangingPassword(false);
    }
  };

  if (isPending || loading) {
    return <FormSkeleton />;
  }

  return (
    <div className="w-full max-w-3xl space-y-8">
      {/* Profile card - photo left, info right */}
      <FadeIn>
        <section className="border border-border bg-card">
          <div className="flex flex-col sm:flex-row gap-6 p-6">
            {/* Left: avatar + image controls */}
            <div className="flex flex-col items-center sm:items-start shrink-0">
              <div className="relative group size-24 shrink-0">
                <Avatar className="size-full rounded-sm [&>img]:object-cover">
                  <AvatarImage src={profileImageUrl || undefined} alt="" referrerPolicy="no-referrer" />
                  <AvatarFallback className="rounded-sm text-lg font-medium bg-muted">
                    {initialsOf(profileName || session?.user?.email || '?')}
                  </AvatarFallback>
                </Avatar>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageFile}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-sm"
                  aria-label="Alterar foto"
                >
                  <Camera className="h-6 w-6 text-white" />
                </button>
              </div>
            </div>

            {/* Right: name, email, save */}
            <div className="flex-1 min-w-0 space-y-4">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Nome</Label>
                <Input
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="O teu nome"
                  className="text-sm"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Email</Label>
                <p className="text-sm text-muted-foreground">{session?.user?.email}</p>
              </div>
              <Button
                size="sm"
                onClick={handleSaveProfile}
                disabled={savingProfile}
              >
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Guardar perfil'
                )}
              </Button>
            </div>
          </div>
        </section>
      </FadeIn>

      {/* Security */}
      <section className="space-y-4">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Segurança</h2>
        
        <div className="p-4 border border-border bg-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Password</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setPasswordDialogOpen(true)}>
              Alterar
            </Button>
          </div>
        </div>

        <TwoFactorSetup 
          isEnabled={!!session?.user?.twoFactorEnabled}
          onStatusChange={() => window.location.reload()}
        />
      </section>

      {/* Preferences */}
      <section className="space-y-4">
        <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Preferências</h2>
        
        <div className="p-4 border border-border bg-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Moeda</p>
            </div>
            <Select value={currency} onValueChange={(v) => setCurrency(v as 'USD' | 'EUR' | 'BTC')}>
              <SelectTrigger className="w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="EUR">EUR</SelectItem>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="BTC">BTC</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="h-px bg-border" />
          
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Tema</p>
            </div>
            <Select value={theme ?? 'dark'} onValueChange={setTheme}>
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dark">Escuro</SelectItem>
                <SelectItem value="light">Claro</SelectItem>
                <SelectItem value="system">Sistema</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      {/* Actions */}
      <section className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
        <Button variant="outline" onClick={handleSignOut} disabled={signingOut}>
          {signingOut ? 'A terminar sessão…' : 'Terminar sessão'}
        </Button>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
              Eliminar conta
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Eliminar conta?</AlertDialogTitle>
              <AlertDialogDescription>
                Apaga a conta, as exchanges ligadas, os saldos e as trades. Não dá para desfazer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={async () => {
                try {
                  const res = await fetch('/api/auth/delete-account', { method: 'DELETE' });
                  if (res.ok) {
                    toast.success('Conta eliminada');
                    router.push('/');
                  } else {
                    const data = await res.json();
                    toast.error(data.message || data.error || 'Não foi possível eliminar a conta');
                  }
                } catch {
                  toast.error('Erro ao eliminar conta');
                }
              }}>
                Eliminar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </section>

      {/* Password Dialog */}
      <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar Password</DialogTitle>
            <DialogDescription>
              Introduz a password atual e a nova password.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Password atual</Label>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Nova password</Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Confirmar password</Label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPasswordDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleChangePassword} disabled={changingPassword}>
              {changingPassword ? 'A alterar...' : 'Alterar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
