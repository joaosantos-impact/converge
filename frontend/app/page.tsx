'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'framer-motion';
import { useSession } from '@/lib/auth-client';
import { ConvergeLogo } from '@/components/ConvergeLogo';

/* ─────────────────────────  DATA  ───────────────────────── */

const EXCHANGES = ['Binance', 'Coinbase', 'Kraken', 'Bybit', 'OKX', 'KuCoin', 'MEXC'];

const SHOWCASE = [
  { id: 'portfolio', label: 'Portfolio', src: '/landing/portfolio.webp', alt: 'Página do portfolio: valor total, alocação por ativo e histórico do valor' },
  { id: 'risco', label: 'Risco', src: '/landing/risco.webp', alt: 'Dashboard de risco crypto: risco agregado ao longo do tempo e indicadores por categoria' },
  { id: 'metricas', label: 'Métricas', src: '/landing/metricas.webp', alt: 'Página de métricas: cartões com um gráfico miniatura de cada métrica' },
] as const;

const PILLARS = [
  { title: 'Um só portfolio', text: 'Liga as tuas exchanges e vê tudo somado por ativo: valor, alocação, P&L e o histórico do teu portfolio.' },
  { title: 'O risco do mercado, de 0 a 1', text: 'Um número simples para cada moeda e para o mercado, a partir de indicadores de preço, on-chain e sociais.' },
  { title: 'Mais de 300 métricas', text: 'On-chain, derivados, macro, inflação, emprego e fundamentais do S&P 500. Atualizadas todos os dias.' },
  { title: 'Só leitura, sempre', text: 'Usamos API keys sem permissão de trading nem levantamentos. Nunca tocamos nos teus fundos.' },
];

const FEATURES: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <IconLink />, title: 'Multi-exchange', text: `${EXCHANGES.slice(0, -1).join(', ')} e ${EXCHANGES.at(-1)}.` },
  { icon: <IconSync />, title: 'Sync automático', text: 'Saldos e trades atualizados sozinhos, sem exportar ficheiros.' },
  { icon: <IconChart />, title: 'P&L por ativo', text: 'Custo médio, ganho realizado e por realizar em cada moeda.' },
  { icon: <IconGauge />, title: 'Risco por moeda', text: 'Onde está cada moeda no seu ciclo, com o histórico ao lado.' },
  { icon: <IconGlobe />, title: 'Macro', text: 'Risco de recessão e de liquidez, juros e curva de rendimentos.' },
  { icon: <IconShield />, title: 'Segurança', text: 'Chaves encriptadas com AES-256-GCM e 2FA na tua conta.' },
];

const PLAN = ['Exchanges ilimitadas', 'Portfolio em tempo real', 'P&L e trades por ativo', 'Sync automático', 'Risco e métricas de mercado'];

const EASE = [0.16, 1, 0.3, 1] as const;

/* ─────────────────────────  PAGE  ───────────────────────── */

export default function LandingPage() {
  const { data: session, isPending } = useSession();
  const loggedIn = !isPending && !!session;
  const cta = loggedIn ? { href: '/dashboard', label: 'Ir para o dashboard' } : { href: '/sign-up', label: 'Começar grátis' };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen overflow-x-clip bg-black text-white selection:bg-white/20">
        <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-black">
          Saltar para o conteúdo
        </a>
        <Nav loggedIn={loggedIn} />
        <main id="main-content">
          <Hero cta={cta} />
          <Showcase />
          <Pillars />
          <Features />
          <Exchanges />
          <Pricing cta={cta} />
          <FinalCta cta={cta} />
        </main>
        <Footer />
        <CookieConsent />
      </div>
    </MotionConfig>
  );
}

/* ─────────────────────────  PIECES  ───────────────────────── */

type Cta = { href: string; label: string };

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="Converge, página inicial">
      <span className="flex size-8 items-center justify-center overflow-hidden rounded-lg bg-white">
        <ConvergeLogo size={28} forceBlack />
      </span>
      <span className="font-brand text-[15px] font-semibold tracking-tight">Converge</span>
    </Link>
  );
}

function PrimaryButton({ cta, size = 'md' }: { cta: Cta; size?: 'md' | 'lg' }) {
  const pad = size === 'lg' ? 'px-7 py-3.5 text-[15px]' : 'px-5 py-2 text-[13px]';
  return (
    <Link href={cta.href} className={`group inline-flex items-center gap-2 rounded-full bg-white font-medium text-black transition-all hover:bg-white/90 hover:shadow-[0_0_40px_-6px_rgba(255,255,255,0.55)] ${pad}`}>
      {cta.label}
      <IconArrow className="size-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function Nav({ loggedIn }: { loggedIn: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${scrolled ? 'border-b border-white/[0.06] bg-black/70 backdrop-blur-xl' : 'border-b border-transparent'}`}>
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-6" aria-label="Principal">
        <Brand />
        <div className="hidden items-center gap-8 text-[13px] text-white/55 md:flex">
          <a href="#produto" className="transition-colors hover:text-white">Produto</a>
          <a href="#funcionalidades" className="transition-colors hover:text-white">Funcionalidades</a>
          <a href="#precos" className="transition-colors hover:text-white">Preço</a>
        </div>
        <div className="flex items-center gap-4">
          {!loggedIn && (
            <Link href="/sign-in" className="hidden text-[13px] text-white/60 transition-colors hover:text-white sm:block">
              Entrar
            </Link>
          )}
          <PrimaryButton cta={loggedIn ? { href: '/dashboard', label: 'Dashboard' } : { href: '/sign-up', label: 'Começar' }} />
        </div>
      </nav>
    </header>
  );
}

/** Big headline with the white → grey fade used across the page. */
function GradientHeading({ as: Tag = 'h2', className = '', children }: { as?: 'h1' | 'h2'; className?: string; children: ReactNode }) {
  return <Tag className={`font-display text-balance bg-gradient-to-b from-white via-white to-white/45 bg-clip-text font-medium tracking-[-0.035em] text-transparent ${className}`}>{children}</Tag>;
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="mb-4 text-[11px] font-medium uppercase tracking-[0.22em] text-white/45">{children}</p>;
}

function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.8, ease: EASE, delay }}>
      {children}
    </motion.div>
  );
}

function Hero({ cta }: { cta: Cta }) {
  const rise = (delay: number) => ({ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.9, ease: EASE, delay } });
  return (
    <section className="relative px-5 pb-14 pt-32 sm:px-6 md:pb-16 md:pt-36">
      <HeroBackdrop />
      <div className="relative mx-auto max-w-4xl text-center">
        <motion.a {...rise(0)} href="#produto" className="mb-8 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs text-white/65 transition-colors hover:border-white/20 hover:text-white">
          <span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" aria-hidden />
          Portfolio, risco e métricas de mercado
        </motion.a>
        <motion.div {...rise(0.08)}>
          <GradientHeading as="h1" className="text-[2.75rem] leading-[1.02] sm:text-6xl md:text-7xl lg:text-[5rem]">
            O teu portfolio <br className="hidden md:block" />
            e o mercado, <br className="hidden md:block" />
            num só lugar.
          </GradientHeading>
        </motion.div>
        <motion.p {...rise(0.18)} className="mx-auto mt-7 max-w-xl text-base leading-relaxed text-white/55 md:text-lg">
          Junta todas as tuas exchanges num só portfolio e lê o mercado com o risco de cada moeda e mais de 300 métricas, atualizadas todos os dias.
        </motion.p>
        <motion.div {...rise(0.28)} className="mt-10 flex flex-col items-center gap-4">
          <PrimaryButton cta={cta} size="lg" />
          <p className="text-xs text-white/40">Gratuito · Sem cartão de crédito · Só leitura</p>
        </motion.div>
      </div>
    </section>
  );
}

function HeroBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-0 overflow-hidden" aria-hidden>
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 60% 55% at 50% 0%, black 30%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse 60% 55% at 50% 0%, black 30%, transparent 75%)',
        }}
      />
      <div className="absolute left-1/2 top-[-18rem] h-[36rem] w-[60rem] max-w-[140vw] -translate-x-1/2 rounded-full bg-white/[0.09] blur-[120px]" />
    </div>
  );
}

function Showcase() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setActive((i) => (i + 1) % SHOWCASE.length), 6000);
    return () => clearInterval(t);
  }, [paused]);
  const shot = SHOWCASE[active];

  return (
    <section id="produto" className="relative scroll-mt-20 px-4 pb-8 sm:px-6 md:pb-12">
      <Reveal className="relative mx-auto max-w-6xl">
        <div className="pointer-events-none absolute inset-x-[8%] -bottom-10 top-1/3 rounded-full bg-white/[0.07] blur-[90px]" aria-hidden />
        <div className="relative rounded-2xl border border-white/10 bg-white/[0.03] p-1.5 shadow-[0_40px_120px_-40px_rgba(0,0,0,1)] backdrop-blur-sm sm:p-2" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
          <div className="flex items-center gap-3 px-2.5 pb-2 pt-1 sm:px-3 sm:pb-2.5">
            <span className="hidden gap-1.5 sm:flex" aria-hidden>
              {[0, 1, 2].map((i) => <span key={i} className="size-2.5 rounded-full bg-white/15" />)}
            </span>
            <ShowcaseTabs active={active} onSelect={(i) => { setActive(i); setPaused(true); }} />
          </div>
          <div className="relative aspect-[2880/1592] overflow-hidden rounded-xl border border-white/[0.06] bg-[#0a0a0a]" role="tabpanel" id="showcase-panel" aria-label={shot.label}>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div key={shot.id} className="absolute inset-0" initial={{ opacity: 0, scale: 1.01 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, ease: EASE }}>
                <Image src={shot.src} alt={shot.alt} fill sizes="(min-width: 1152px) 1152px, 100vw" className="object-cover object-top" priority={active === 0} />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function ShowcaseTabs({ active, onSelect }: { active: number; onSelect: (i: number) => void }) {
  return (
    <LayoutGroup id="showcase">
      <div className="mx-auto flex gap-1 rounded-full border border-white/[0.08] bg-black/40 p-1 sm:mx-0" role="tablist" aria-label="Partes do Converge">
        {SHOWCASE.map((s, i) => (
          <button key={s.id} type="button" role="tab" aria-selected={i === active} aria-controls="showcase-panel" onClick={() => onSelect(i)} className={`relative rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${i === active ? 'text-black' : 'text-white/55 hover:text-white'}`}>
            {i === active && <motion.span layoutId="showcase-pill" className="absolute inset-0 rounded-full bg-white" transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }} />}
            <span className="relative">{s.label}</span>
          </button>
        ))}
      </div>
    </LayoutGroup>
  );
}

function Pillars() {
  return (
    <section className="px-5 py-24 sm:px-6 md:py-32">
      <div className="mx-auto grid max-w-6xl gap-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16">
        <Reveal className="md:sticky md:top-28 md:self-start">
          <Eyebrow>Porquê o Converge</Eyebrow>
          <GradientHeading className="text-4xl leading-[1.05] md:text-5xl">Menos separadores. Mais clareza.</GradientHeading>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-white/50">Deixa de saltar entre exchanges, folhas de cálculo e sites de gráficos.</p>
        </Reveal>
        <ol className="border-t border-white/10">
          {PILLARS.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.06}>
              <li className="group grid grid-cols-[3rem_minmax(0,1fr)] gap-4 border-b border-white/10 py-7 sm:grid-cols-[4.5rem_minmax(0,1fr)] md:py-9">
                <span className="font-display text-sm tabular-nums text-white/30 transition-colors group-hover:text-white sm:text-base">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3 className="text-lg font-medium tracking-tight md:text-xl">{p.title}</h3>
                  <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-white/50">{p.text}</p>
                </div>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Features() {
  const left = FEATURES.slice(0, 3);
  const right = FEATURES.slice(3);
  return (
    <section id="funcionalidades" className="scroll-mt-20 px-5 py-24 sm:px-6 md:py-32">
      <Reveal className="mx-auto max-w-2xl text-center">
        <Eyebrow>Funcionalidades</Eyebrow>
        <GradientHeading className="text-4xl leading-[1.05] md:text-6xl">Tudo o que precisas para decidir.</GradientHeading>
      </Reveal>
      <div className="mx-auto mt-16 grid max-w-6xl items-center gap-10 md:mt-20 lg:grid-cols-[minmax(0,1fr)_20rem_minmax(0,1fr)] lg:gap-12">
        <FeatureColumn items={left} align="right" />
        <Orb />
        <FeatureColumn items={right} align="left" offset={0.18} />
      </div>
    </section>
  );
}

function FeatureColumn({ items, align, offset = 0 }: { items: typeof FEATURES; align: 'left' | 'right'; offset?: number }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1 lg:gap-10">
      {items.map((f, i) => (
        <Reveal key={f.title} delay={offset + i * 0.06}>
          <li className={`rounded-xl border border-white/[0.07] bg-white/[0.02] p-5 lg:border-0 lg:bg-transparent lg:p-0 ${align === 'right' ? 'lg:text-right' : ''}`}>
            <span className={`mb-3 flex size-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/80 ${align === 'right' ? 'lg:ml-auto' : ''}`}>{f.icon}</span>
            <h3 className="text-[15px] font-medium">{f.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-white/50">{f.text}</p>
          </li>
        </Reveal>
      ))}
    </ul>
  );
}

/** The centrepiece of the features: the logo floating in rings of light. */
function Orb() {
  return (
    <div className="relative mx-auto order-first flex aspect-square w-56 items-center justify-center sm:w-64 lg:order-none lg:w-full" aria-hidden>
      <div className="absolute inset-[12%] rounded-full bg-white/[0.08] blur-[60px]" />
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="absolute rounded-full border border-white/[0.09]"
          style={{ inset: `${i * 14}%` }}
          animate={{ rotate: i % 2 ? -360 : 360 }}
          transition={{ duration: 40 + i * 15, repeat: Infinity, ease: 'linear' }}
        >
          <span className="absolute left-1/2 top-0 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70 shadow-[0_0_12px_rgba(255,255,255,0.9)]" />
        </motion.div>
      ))}
      <motion.div
        className="relative flex size-24 items-center justify-center rounded-3xl border border-white/20 bg-gradient-to-b from-white to-white/80 shadow-[0_0_80px_-10px_rgba(255,255,255,0.6)] sm:size-28"
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <ConvergeLogo size={64} forceBlack />
      </motion.div>
    </div>
  );
}

function Exchanges() {
  const row = [...EXCHANGES, ...EXCHANGES];
  return (
    <section className="border-y border-white/[0.06] py-10" aria-label="Exchanges suportadas">
      <p className="mb-6 text-center text-[11px] font-medium uppercase tracking-[0.22em] text-white/40">Funciona com</p>
      <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_15%,black_85%,transparent)]">
        <div className="flex w-max animate-[marquee_30s_linear_infinite] gap-14 pr-14 motion-reduce:animate-none">
          {row.map((name, i) => (
            <span key={`${name}-${i}`} className="font-display text-xl font-medium tracking-tight text-white/45 md:text-2xl" aria-hidden={i >= EXCHANGES.length}>
              {name}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function Pricing({ cta }: { cta: Cta }) {
  return (
    <section id="precos" className="scroll-mt-20 px-5 py-24 sm:px-6 md:py-32">
      <Reveal className="mx-auto max-w-2xl text-center">
        <Eyebrow>Preço</Eyebrow>
        <GradientHeading className="text-4xl leading-[1.05] md:text-6xl">Grátis. Sem truques.</GradientHeading>
        <p className="mx-auto mt-5 max-w-md text-[15px] leading-relaxed text-white/50">O Converge é gratuito para uso pessoal, sem limites escondidos.</p>
      </Reveal>
      <Reveal delay={0.1} className="relative mx-auto mt-14 max-w-md">
        <div className="pointer-events-none absolute inset-x-10 -top-6 h-24 rounded-full bg-white/[0.1] blur-[60px]" aria-hidden />
        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.06] to-white/[0.01] p-8 sm:p-10">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" aria-hidden />
          <p className="text-sm font-medium text-white/60">Pessoal</p>
          <p className="font-display mt-3 flex items-baseline gap-2">
            <span className="text-6xl font-medium tracking-tight">0€</span>
            <span className="text-sm text-white/45">para sempre</span>
          </p>
          <ul className="mt-8 space-y-3">
            {PLAN.map((f) => (
              <li key={f} className="flex items-center gap-3 text-sm text-white/70">
                <IconCheck />
                {f}
              </li>
            ))}
          </ul>
          <Link href={cta.href} className="mt-10 block rounded-full bg-white px-6 py-3 text-center text-sm font-medium text-black transition-all hover:bg-white/90 hover:shadow-[0_0_40px_-6px_rgba(255,255,255,0.55)]">
            {cta.label}
          </Link>
        </div>
      </Reveal>
    </section>
  );
}

function FinalCta({ cta }: { cta: Cta }) {
  return (
    <section className="relative overflow-hidden px-5 py-28 sm:px-6 md:py-40">
      <div className="pointer-events-none absolute bottom-[-20rem] left-1/2 h-[32rem] w-[56rem] max-w-[140vw] -translate-x-1/2 rounded-full bg-white/[0.08] blur-[120px]" aria-hidden />
      <Reveal className="relative mx-auto max-w-3xl text-center">
        <GradientHeading className="text-4xl leading-[1.02] sm:text-5xl md:text-7xl">Começa hoje. Demora dois minutos.</GradientHeading>
        <p className="mx-auto mt-6 max-w-md text-[15px] leading-relaxed text-white/50">Cria a conta, liga uma exchange com uma chave só de leitura e o teu portfolio aparece.</p>
        <div className="mt-10 flex justify-center">
          <PrimaryButton cta={cta} size="lg" />
        </div>
      </Reveal>
    </section>
  );
}

const SOCIAL = [
  { href: 'https://instagram.com/converge.pt', label: 'Instagram', icon: <IconInstagram /> },
  { href: 'https://tiktok.com/@converge.pt', label: 'TikTok', icon: <IconTikTok /> },
  { href: 'https://youtube.com/@converge.pt', label: 'YouTube', icon: <IconYouTube /> },
];

function Footer() {
  return (
    <footer className="border-t border-white/[0.06] px-5 py-10 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 md:flex-row md:justify-between">
        <Brand />
        <div className="flex flex-wrap justify-center gap-6 text-xs text-white/45">
          <Link href="/terms" className="transition-colors hover:text-white">Termos de Serviço</Link>
          <Link href="/privacy" className="transition-colors hover:text-white">Política de Privacidade</Link>
          <span>© 2026 Converge</span>
        </div>
        <div className="flex items-center gap-4">
          {SOCIAL.map((s) => (
            <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label} className="text-white/45 transition-colors hover:text-white">
              {s.icon}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}

function CookieConsent() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem('cookie-consent')) return;
    } catch {
      return;
    }
    const t = setTimeout(() => setVisible(true), 1500);
    return () => clearTimeout(t);
  }, []);
  const choose = (value: 'accepted' | 'declined') => {
    try {
      localStorage.setItem('cookie-consent', value);
    } catch {
      /* storage unavailable: just hide the banner */
    }
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div className="fixed inset-x-0 bottom-0 z-[100] px-4 pb-4" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} transition={{ duration: 0.4 }}>
          <div className="mx-auto flex max-w-3xl flex-col items-start gap-4 rounded-2xl border border-white/10 bg-[#0a0a0a]/95 px-5 py-4 backdrop-blur-xl sm:flex-row sm:items-center sm:gap-6">
            <p className="flex-1 text-xs leading-relaxed text-white/55">
              Usamos cookies para melhorar a tua experiência e perceber como o Converge é usado.{' '}
              <Link href="/privacy" className="text-white/75 underline underline-offset-2 transition-colors hover:text-white">Política de Privacidade</Link>
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => choose('declined')} className="rounded-full px-4 py-2 text-xs text-white/55 transition-colors hover:text-white">Recusar</button>
              <button type="button" onClick={() => choose('accepted')} className="rounded-full bg-white px-5 py-2 text-xs font-medium text-black transition-colors hover:bg-white/90">Aceitar</button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ─────────────────────────  ICONS  ───────────────────────── */

function Stroke({ children, className = 'size-[18px]' }: { children: ReactNode; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

function IconArrow({ className }: { className?: string }) {
  return <Stroke className={className}><path d="M5 12h14M13 6l6 6-6 6" /></Stroke>;
}
function IconCheck() {
  return <Stroke className="size-4 shrink-0 text-white/80"><path d="M20 6 9 17l-5-5" /></Stroke>;
}
function IconLink() {
  return <Stroke><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></Stroke>;
}
function IconSync() {
  return <Stroke><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5M3 21v-5h5" /></Stroke>;
}
function IconChart() {
  return <Stroke><path d="M3 3v18h18" /><path d="m7 14 4-4 3 3 5-6" /></Stroke>;
}
function IconGauge() {
  return <Stroke><path d="M12 14l4-4" /><path d="M3.34 19a10 10 0 1 1 17.32 0" /></Stroke>;
}
function IconGlobe() {
  return <Stroke><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></Stroke>;
}
function IconShield() {
  return <Stroke><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></Stroke>;
}
function IconInstagram() {
  return <Stroke className="size-[18px]"><rect x="2" y="2" width="20" height="20" rx="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><path d="M17.5 6.5h.01" /></Stroke>;
}
function IconTikTok() {
  return (
    <svg className="size-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.88-2.88 2.89 2.89 0 0 1 2.88-2.88c.28 0 .56.04.81.13V9.01a6.28 6.28 0 0 0-.81-.05A6.34 6.34 0 0 0 3.15 15.3 6.34 6.34 0 0 0 9.49 21.63a6.34 6.34 0 0 0 6.34-6.34V8.4a8.18 8.18 0 0 0 4.76 1.52V6.69h-1z" />
    </svg>
  );
}
function IconYouTube() {
  return (
    <svg className="size-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}
