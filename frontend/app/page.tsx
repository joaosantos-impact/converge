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
  { id: 'risco', label: 'Risco', src: '/landing/risco.webp', alt: 'Dashboard de risco crypto: risco agregado ao longo do tempo e indicadores por categoria' },
  { id: 'portfolio', label: 'Portfolio', src: '/landing/portfolio.webp', alt: 'Página do portfolio: valor total e cada ativo com as suas exchanges, preço e alocação' },
  { id: 'metricas', label: 'Métricas', src: '/landing/metricas.webp', alt: 'Página de métricas on-chain: tabela de métricas e o gráfico da selecionada' },
] as const;

/** 3D renders made for this page (black and chrome); width and height are the files' own. */
const ART = {
  coin: { src: '/landing/3d-hero.webp', width: 889, height: 994 },
  coins: { src: '/landing/3d-portfolio.webp', width: 891, height: 1022 },
  gauge: { src: '/landing/3d-risk.webp', width: 1108, height: 587 },
  bars: { src: '/landing/3d-metrics.webp', width: 1136, height: 785 },
  shield: { src: '/landing/3d-shield.webp', width: 812, height: 1051 },
};

type Art = (typeof ART)[keyof typeof ART];

const PILLARS: { title: string; text: string; art: Art; wide: boolean; imgClass: string }[] = [
  { title: 'Um só portfolio', text: 'Liga as tuas exchanges e vê tudo somado por ativo: valor, alocação, P&L e o histórico do teu portfolio.', art: ART.coins, wide: false, imgClass: 'right-[-3%] bottom-[-22%] w-[56%]' },
  { title: 'O risco do mercado, de 0 a 1', text: 'Um número simples para cada moeda e para o mercado, a partir de indicadores de preço, on-chain e sociais.', art: ART.gauge, wide: true, imgClass: 'right-[3%] bottom-[-2%] w-[56%]' },
  { title: 'Mais de 300 métricas', text: 'On-chain, derivados, macro, inflação, emprego e fundamentais do S&P 500. Atualizadas todos os dias.', art: ART.bars, wide: true, imgClass: 'right-[-3%] bottom-[-10%] w-[62%]' },
  { title: 'Só leitura, sempre', text: 'Usamos API keys sem permissão de trading nem levantamentos. Nunca tocamos nos teus fundos.', art: ART.shield, wide: false, imgClass: 'right-[-4%] bottom-[-16%] w-[52%]' },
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
  const cta = loggedIn ? { href: '/dashboard/portfolio', label: 'Ir para o dashboard' } : { href: '/sign-up', label: 'Começar grátis' };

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
          <PrimaryButton cta={loggedIn ? { href: '/dashboard/portfolio', label: 'Dashboard' } : { href: '/sign-up', label: 'Começar' }} />
        </div>
      </nav>
    </header>
  );
}

function Heading({ className = '', children }: { className?: string; children: ReactNode }) {
  return <h2 className={`font-display text-balance font-medium tracking-[-0.03em] ${className}`}>{children}</h2>;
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
  const rise = (delay: number) => ({ initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.8, ease: EASE, delay } });
  return (
    <section className="relative overflow-hidden px-5 pb-14 pt-24 text-center sm:px-6 md:pb-16 md:pt-28">
      <Beams />
      <motion.div {...rise(0)} className="relative mx-auto w-44 sm:w-56 md:w-64">
        <div className="pointer-events-none absolute inset-[18%] rounded-full bg-white/[0.14] blur-[70px]" aria-hidden />
        <motion.div animate={{ y: [0, -10, 0], rotate: [0, 1.5, 0] }} transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}>
          <Image {...ART.coin} alt="" priority unoptimized className="relative h-auto w-full drop-shadow-[0_30px_60px_rgba(0,0,0,0.9)]" />
        </motion.div>
      </motion.div>
      <motion.h1 {...rise(0.1)} className="font-display relative mx-auto mt-6 max-w-4xl bg-gradient-to-b from-white to-white/55 bg-clip-text text-[2.5rem] font-medium leading-[1.04] tracking-[-0.03em] text-transparent sm:text-5xl lg:text-[4rem]">
        O teu portfolio e o mercado, num só lugar.
      </motion.h1>
      <motion.p {...rise(0.18)} className="relative mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-white/55">
        Junta as tuas exchanges num só portfolio e lê o mercado com o risco de cada moeda e mais de 300 métricas, atualizadas todos os dias.
      </motion.p>
      <motion.div {...rise(0.26)} className="relative mt-8 flex flex-col items-center gap-3">
        <PrimaryButton cta={cta} size="lg" />
        <span className="text-xs text-white/40">Grátis · Só leitura</span>
      </motion.div>
    </section>
  );
}

/** Soft light falling from above the hero, like a stage light on the coin. */
function Beams() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div className="absolute left-1/2 top-[-12rem] h-[44rem] w-[64rem] max-w-[160vw] -translate-x-1/2 bg-[conic-gradient(from_180deg_at_50%_0%,transparent_150deg,rgba(255,255,255,0.10)_170deg,rgba(255,255,255,0.16)_180deg,rgba(255,255,255,0.10)_190deg,transparent_210deg)] blur-2xl" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,transparent_40%,#000_75%)]" />
      <div className="absolute inset-0 opacity-[0.25] [background-image:linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:radial-gradient(ellipse_at_50%_30%,black,transparent_70%)]" />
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
          <div className="relative aspect-[1280/760] overflow-hidden rounded-xl border border-white/[0.06] bg-[#0a0a0a]" role="tabpanel" id="showcase-panel" aria-label={shot.label}>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div key={shot.id} className="absolute inset-0" initial={{ opacity: 0, scale: 1.01 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, ease: EASE }}>
                <Image src={shot.src} alt={shot.alt} fill unoptimized className="object-cover object-top" priority={active === 0} />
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
      <Reveal className="mx-auto max-w-2xl text-center">
        <Eyebrow>Porquê o Converge</Eyebrow>
        <Heading className="text-3xl leading-[1.08] md:text-5xl">Menos separadores. <span className="text-white/40">Mais clareza.</span></Heading>
        <p className="mx-auto mt-5 max-w-md text-[15px] leading-relaxed text-white/50">Deixa de saltar entre exchanges, folhas de cálculo e sites de gráficos.</p>
      </Reveal>
      <div className="mx-auto mt-14 grid max-w-6xl gap-4 md:mt-16 md:grid-cols-5">
        {PILLARS.map((p, i) => (
          <Reveal key={p.title} delay={(i % 2) * 0.08} className={p.wide ? 'md:col-span-3' : 'md:col-span-2'}>
            <PillarCard pillar={p} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function PillarCard({ pillar }: { pillar: (typeof PILLARS)[number] }) {
  return (
    <article className="group relative h-[22rem] overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.07] via-white/[0.02] to-transparent p-7 md:h-[24rem] md:p-8">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" aria-hidden />
      <div className="pointer-events-none absolute -bottom-24 -right-16 size-80 rounded-full bg-white/[0.08] blur-[70px]" aria-hidden />
      <Image {...pillar.art} alt="" unoptimized className={`pointer-events-none absolute h-auto transition-transform duration-700 ease-out group-hover:-translate-y-2 group-hover:scale-[1.03] ${pillar.imgClass}`} />
      <div className="relative max-w-[15rem]">
        <h3 className="font-display text-2xl font-medium leading-tight tracking-tight md:text-[1.75rem]">{pillar.title}</h3>
        <p className="mt-3 text-sm leading-relaxed text-white/55">{pillar.text}</p>
      </div>
    </article>
  );
}

function Features() {
  const left = FEATURES.slice(0, 3);
  const right = FEATURES.slice(3);
  return (
    <section id="funcionalidades" className="scroll-mt-20 px-5 py-24 sm:px-6 md:py-32">
      <Reveal className="mx-auto max-w-2xl text-center">
        <Eyebrow>Funcionalidades</Eyebrow>
        <Heading className="text-3xl leading-[1.08] md:text-5xl">Tudo o que precisas <span className="text-white/40">para decidir.</span></Heading>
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
      <motion.div className="relative w-[38%]" animate={{ y: [0, -8, 0] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}>
        <Image {...ART.coin} alt="" unoptimized className="h-auto w-full" />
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
        <Heading className="text-3xl leading-[1.08] md:text-5xl">Grátis. <span className="text-white/40">Sem truques.</span></Heading>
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
      <FloatingArt art={ART.coins} className="left-[max(1rem,calc(50%-38rem))] top-16 w-44 -rotate-12" delay={0} />
      <FloatingArt art={ART.coin} className="right-[max(1rem,calc(50%-38rem))] bottom-14 w-36 rotate-12" delay={1.5} />
      <Reveal className="relative mx-auto max-w-3xl text-center">
        <Heading className="text-3xl leading-[1.05] sm:text-4xl md:text-6xl">Começa hoje. <span className="text-white/40">Demora dois minutos.</span></Heading>
        <p className="mx-auto mt-6 max-w-md text-[15px] leading-relaxed text-white/50">Cria a conta, liga uma exchange com uma chave só de leitura e o teu portfolio aparece.</p>
        <div className="mt-10 flex justify-center">
          <PrimaryButton cta={cta} size="lg" />
        </div>
      </Reveal>
    </section>
  );
}

/** A 3D piece drifting at the side of a section (hidden on small screens, where it would crowd the text). */
function FloatingArt({ art, className, delay }: { art: Art; className: string; delay: number }) {
  return (
    <motion.div className={`pointer-events-none absolute hidden opacity-70 lg:block ${className}`} animate={{ y: [0, -12, 0] }} transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut', delay }} aria-hidden>
      <Image {...art} alt="" unoptimized className="h-auto w-full" />
    </motion.div>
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
