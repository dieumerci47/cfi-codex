import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import {
  ArrowRight,
  FileText,
  Image as ImageIcon,
  Search,
  StickyNote,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { HeroShowcase } from '@/components/landing/HeroShowcase'

gsap.registerPlugin(useGSAP, ScrollTrigger)

export default function LandingPage() {
  const scope = useRef(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()

      // Sous reduced-motion, rien ne tourne et le contenu reste à son état naturel.
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // — Entrée du hero en cascade —
        gsap.from('.js-hero-item', {
          y: 24,
          opacity: 0,
          duration: 0.7,
          stagger: 0.09,
          ease: 'power3.out',
        })

        // — Révélation au scroll des sections (titres, démo, CTA) —
        gsap.utils.toArray('.js-reveal').forEach((el) => {
          gsap.from(el, {
            scrollTrigger: { trigger: el, start: 'top 88%' },
            y: 26,
            opacity: 0,
            duration: 0.6,
            ease: 'power3.out',
          })
        })

        // — Rangées de fonctionnalités en cascade au scroll —
        ScrollTrigger.batch('.js-feature', {
          start: 'top 90%',
          onEnter: (els) =>
            gsap.from(els, {
              x: -16,
              opacity: 0,
              duration: 0.5,
              stagger: 0.07,
              ease: 'power3.out',
              overwrite: true,
            }),
        })

        // — Flottement continu de la carte de membre du bloc « Réserve ton nom » —
        gsap.to('.js-claim-card', {
          y: -8,
          duration: 3.4,
          ease: 'sine.inOut',
          repeat: -1,
          yoyo: true,
        })
      })
    },
    { scope },
  )

  return (
    <div ref={scope} className="relative min-h-dvh overflow-x-hidden">
      {/* Halo d'ambiance émeraude + braise, façon lueur de page */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(60rem 40rem at 80% -10%, color-mix(in srgb, var(--primary) 14%, transparent), transparent 60%), radial-gradient(40rem 30rem at 0% 10%, color-mix(in srgb, var(--ember) 10%, transparent), transparent 55%)',
        }}
      />

      <SiteHeader />

      <main className="mx-auto w-full max-w-[1200px] px-5 sm:px-10">
        <Hero />
        <SearchDemo />
        <FeatureList />
        <ClaimName />
      </main>

      <SiteFooter />
    </div>
  )
}

function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between px-5 py-5 sm:px-10">
      <Logo />
      <div className="flex items-center gap-1.5">
        <ThemeToggle />
        <Button asChild variant="ghost" className="hidden rounded-full sm:inline-flex">
          <Link to="/login">Se connecter</Link>
        </Button>
        <Button
          asChild
          className="rounded-full bg-foreground text-background hover:bg-foreground/90"
        >
          <Link to="/signup">Rejoindre</Link>
        </Button>
      </div>
    </header>
  )
}

function Hero() {
  return (
    <section className="grid gap-x-10 pt-10 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="lg:col-start-1 lg:row-start-1">
        <div className="js-hero-item inline-flex items-center gap-2.5 font-meta text-xs text-muted-foreground">
          <span className="size-2 rounded-full bg-primary" />
          la communauté du savoir · CFI-CIRAS
        </div>

        <h1 className="js-hero-item mt-5 font-display text-6xl font-semibold leading-[0.92] tracking-[-0.045em] sm:text-7xl lg:text-[104px]">
          Ton savoir,
          <br />
          <span className="font-medium italic text-primary">gardé à vie.</span>
        </h1>
      </div>

      {/* Fenêtre d'app animée : à droite du titre (desktop), sous les boutons (mobile) */}
      <div className="js-hero-item order-last mt-10 flex justify-center lg:order-none lg:col-start-2 lg:row-start-1 lg:mt-0 lg:items-center lg:justify-end">
        <HeroShowcase />
      </div>

      <div className="mt-9 grid items-end gap-7 lg:col-span-2 lg:row-start-2 lg:grid-cols-[1fr_auto]">
        <p className="js-hero-item max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground">
          Cirasphère, c’est le{' '}
          <span className="font-medium text-foreground">GitHub de tes cours</span>{' '}
          mêlé au meilleur du réseau social. Archive tes notes et tes PDF,{' '}
          <span className="font-medium text-foreground">retrouve-les en un mot-clé</span>
          , suis ta promo et partage ce que tu apprends.
        </p>

        <div className="js-hero-item flex flex-wrap gap-3 lg:justify-end">
          <Button
            asChild
            size="lg"
            className="glow-primary h-13 rounded-full px-6 text-base"
          >
            <Link to="/signup">
              Créer mon compte <ArrowRight className="size-4.5" />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="h-13 rounded-full border-border-strong px-6 text-base font-medium"
          >
            <Link to="/login">J’ai déjà un compte</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}

/* ----------------------------- Démo de recherche ----------------------------- */

const DEMO_FILES = [
  { name: 'td-03-graphes.pdf', icon: FileText, col: 'Algo & structures' },
  { name: 'parcours-de-graphes.md', icon: StickyNote, col: 'Algo & structures' },
  { name: 'tri-fusion.md', icon: StickyNote, col: 'Algo & structures' },
  { name: 'tri-rapide.pdf', icon: FileText, col: 'Algo & structures' },
  { name: 'complexite-algos.pdf', icon: FileText, col: 'Algo & structures' },
  { name: 'modele-osi.png', icon: ImageIcon, col: 'Réseaux' },
  { name: 'osi-vs-tcp-ip.md', icon: StickyNote, col: 'Réseaux' },
  { name: 'requetes-sql.pdf', icon: FileText, col: 'Bases de données' },
  { name: 'jointures-sql.md', icon: StickyNote, col: 'Bases de données' },
]

const DEMO_CHIPS = ['graphes', 'osi', 'sql', 'tri']

/** Découpe un nom autour du terme recherché (pour surligner la correspondance). */
function splitMatch(name, q) {
  if (!q) return { pre: name, mid: '', post: '' }
  const i = name.toLowerCase().indexOf(q.toLowerCase())
  if (i === -1) return null
  return {
    pre: name.slice(0, i),
    mid: name.slice(i, i + q.length),
    post: name.slice(i + q.length),
  }
}

function SearchDemo() {
  const [query, setQuery] = useState('graphes')
  const q = query.trim()

  const results = useMemo(() => {
    if (!q) return DEMO_FILES.map((f) => ({ ...f, split: splitMatch(f.name, '') }))
    return DEMO_FILES.map((f) => ({ ...f, split: splitMatch(f.name, q) })).filter(
      (f) => f.split,
    )
  }, [q])

  return (
    <section className="js-reveal pt-16 sm:pt-24">
      <div className="grid overflow-hidden rounded-[24px] border border-border bg-card md:grid-cols-[380px_1fr]">
        {/* Volet gauche : recherche */}
        <div className="border-b border-border p-7 md:border-b-0 md:border-r">
          <p className="font-meta text-xs uppercase tracking-[0.08em] text-primary">
            Essaie maintenant
          </p>
          <h2 className="mt-2.5 font-display text-3xl font-semibold leading-[1.1] tracking-[-0.025em]">
            Un mot-clé,
            <br />
            et tout remonte.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Tape un sujet : la recherche fouille les titres, fichiers et notes de toute
            ta promo.
          </p>

          <div className="relative mt-6">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-primary" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="graphes, osi, sql…"
              aria-label="Rechercher dans la démo"
              className="h-12 w-full rounded-[14px] border border-primary-line bg-background pl-11 pr-4 text-base shadow-[0_0_0_4px_var(--primary-soft)] outline-none placeholder:text-muted-foreground-2"
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {DEMO_CHIPS.map((c) => (
              <button
                key={c}
                onClick={() => setQuery(c)}
                className="rounded-full border border-input px-2.5 py-1 font-meta text-xs text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Volet droit : résultats filtrés en direct */}
        <div className="p-5 font-meta text-[13px]">
          <div className="flex justify-between px-2 pb-3 text-[11px] text-muted-foreground-2">
            <span>
              {results.length} résultat{results.length > 1 ? 's' : ''} · 0,04 s
            </span>
            <span className="hidden sm:inline">toute l’école · L1 → M2</span>
          </div>

          {results.length === 0 ? (
            <div className="border-t border-border px-2 py-7 text-muted-foreground-2">
              Rien pour l’instant. Ce sera peut-être ton premier cours.
            </div>
          ) : (
            results.map((r) => (
              <div
                key={r.name}
                className="grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-border px-2 py-2.5"
              >
                <r.icon className="size-4 text-muted-foreground-2" />
                <span className="truncate">
                  {r.split.pre}
                  {r.split.mid && (
                    <span className="rounded-[3px] bg-primary-mid px-0.5 text-primary">
                      {r.split.mid}
                    </span>
                  )}
                  {r.split.post}
                </span>
                <span className="whitespace-nowrap text-[11px] text-muted-foreground-2">
                  {r.col}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  )
}

/* ----------------------------- Fonctionnalités ----------------------------- */

const FEATURES = [
  {
    title: 'Tes cours, versionnés',
    desc: 'Range tes PDF, images et notes markdown en collections. Accessibles partout, pour toujours.',
    tag: 'depuis GitHub',
  },
  {
    title: 'Étoiles & cours populaires',
    desc: 'Étoile les meilleures ressources. Les cours les plus utiles remontent pour toute la promo.',
    tag: 'depuis GitHub',
  },
  {
    title: 'Feed & abonnements',
    desc: 'Suis tes amis, publie tes photos, vois ce que ta promo partage en temps réel.',
    tag: 'depuis Instagram',
  },
  {
    title: 'Chats & groupes',
    desc: 'Messages privés entre amis et groupes de classe, en temps réel, sans quitter l’app.',
    tag: 'depuis WhatsApp',
  },
  {
    title: 'Statuts éphémères',
    desc: 'Partage un moment de campus qui disparaît après 24 h — et vois qui l’a vu.',
    tag: 'depuis WhatsApp',
  },
  {
    title: 'Comptes certifiés',
    desc: 'Profs et délégués reconnaissables d’une coche : tu sais à qui te fier.',
    tag: 'confiance',
  },
]

function FeatureList() {
  return (
    <section className="pt-24 sm:pt-32">
      <div className="js-reveal flex items-end justify-between gap-4 border-b border-foreground pb-5">
        <h2 className="font-display text-3xl font-semibold leading-[1.05] tracking-[-0.03em] sm:text-5xl">
          Le meilleur de chaque appli,
          <br />
          <span className="font-medium italic text-muted-foreground">
            au service de ton école.
          </span>
        </h2>
        <span className="hidden font-meta text-xs text-muted-foreground-2 sm:block">
          // mvp → v3
        </span>
      </div>

      <div>
        {FEATURES.map((f, i) => (
          <div
            key={f.title}
            className="js-feature grid items-baseline gap-x-7 gap-y-2 border-b border-border py-6 transition-colors hover:bg-card/60 sm:grid-cols-[60px_300px_1fr_140px]"
          >
            <span className="font-meta text-sm text-primary">
              {String(i + 1).padStart(2, '0')}
            </span>
            <h3 className="font-display text-2xl font-semibold tracking-[-0.02em]">
              {f.title}
            </h3>
            <p className="text-[15px] leading-relaxed text-muted-foreground">
              {f.desc}
            </p>
            <span className="hidden justify-self-end font-meta text-xs text-muted-foreground-2 sm:block">
              {f.tag}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ----------------------------- Réserve ton nom ----------------------------- */

function ClaimName() {
  const navigate = useNavigate()
  const [claim, setClaim] = useState('')

  const sanitize = (v) => v.toLowerCase().replace(/[^a-z0-9_]/g, '')
  const handle = claim || 'ton-pseudo'
  const initials = (claim || 'CS').slice(0, 2).toUpperCase()

  const reserve = () => {
    navigate(claim ? `/signup?u=${encodeURIComponent(claim)}` : '/signup')
  }

  return (
    <section className="js-reveal py-24 sm:py-32">
      <div className="relative grid items-center gap-10 overflow-hidden rounded-[28px] bg-primary px-6 py-12 text-[color:var(--primary-foreground)] sm:px-12 lg:grid-cols-[1fr_auto]">
        {/* Hachures légères */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{
            background:
              'repeating-linear-gradient(135deg, #000 0 1px, transparent 1px 14px)',
          }}
        />

        <div className="relative">
          <p className="font-meta text-xs font-semibold uppercase tracking-[0.06em]">
            Rejoins Cirasphère aujourd’hui
          </p>
          <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.02] tracking-[-0.035em] sm:text-5xl">
            Réserve ton nom
            <br />
            avant ta promo.
          </h2>
          <p className="mt-3.5 max-w-md text-[15px] font-medium leading-relaxed opacity-85">
            La communauté du savoir, l’avenir ensemble : dépose ton premier cours et ne
            perds plus jamais une note.
          </p>

          <div className="mt-7 flex flex-wrap gap-2.5">
            <div className="flex h-13 min-w-[220px] flex-1 items-center rounded-full bg-background pl-5 pr-2 font-meta text-[15px] text-foreground">
              <span className="text-muted-foreground-2">cirasphere.app/@</span>
              <input
                value={claim}
                onChange={(e) => setClaim(sanitize(e.target.value))}
                onKeyDown={(e) => e.key === 'Enter' && reserve()}
                placeholder="ton-pseudo"
                aria-label="Réserver ton pseudo"
                className="min-w-0 flex-1 border-0 bg-transparent font-meta text-[15px] outline-none placeholder:text-muted-foreground-2"
              />
            </div>
            <button
              onClick={reserve}
              className="h-13 whitespace-nowrap rounded-full bg-background px-6 text-[15px] font-bold text-foreground transition-colors hover:bg-card-2"
            >
              Réserver
            </button>
          </div>
        </div>

        {/* Mini carte de membre inclinée */}
        <div className="relative hidden justify-self-center lg:block">
          <div className="js-claim-card w-[300px] rotate-3 overflow-hidden rounded-[22px] bg-background text-foreground shadow-[0_30px_60px_-20px_rgba(0,0,0,0.55)]">
            <div className="h-20 bg-linear-to-br from-primary to-ember opacity-90" />
            <div className="px-5 pb-5">
              <div className="-mt-9 flex size-17 items-center justify-center rounded-full border-4 border-background bg-secondary font-display text-2xl font-semibold">
                {initials}
              </div>
              <div className="mt-2.5 font-display text-xl font-semibold">@{handle}</div>
              <div className="font-meta text-[11px] text-muted-foreground-2">
                membre depuis 2026 · CFI-CIRAS
              </div>
              <div
                className="mt-3.5 grid gap-[3px]"
                style={{ gridTemplateColumns: 'repeat(14, minmax(0,1fr))' }}
              >
                {MINI_HEAT.map((lvl, i) => (
                  <span
                    key={i}
                    className="aspect-square rounded-[2px]"
                    style={{
                      background:
                        lvl === 0
                          ? 'var(--secondary)'
                          : `color-mix(in srgb, var(--primary) ${lvl * 28}%, transparent)`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

// Niveaux pseudo-aléatoires mais stables pour la mini-heatmap (28 cases, 14×2).
const MINI_HEAT = [
  0, 1, 0, 2, 3, 0, 1, 2, 0, 3, 1, 0, 2, 1, 1, 0, 3, 2, 0, 1, 0, 2, 3, 1, 0, 2, 1, 0,
]

/* --------------------------------- Footer --------------------------------- */

function GithubIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 .5C5.73.5.5 5.74.5 12.02c0 5.1 3.29 9.42 7.86 10.95.58.1.79-.25.79-.56 0-.27-.01-1-.02-1.96-3.2.7-3.88-1.54-3.88-1.54-.52-1.34-1.28-1.7-1.28-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.2-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.75.81 1.2 1.83 1.2 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.67.8.56A11.53 11.53 0 0 0 23.5 12.02C23.5 5.74 18.27.5 12 .5Z" />
    </svg>
  )
}

function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-10">
      <div className="flex flex-col items-center justify-between gap-4 border-t border-border pt-7 sm:flex-row">
        <span className="font-display text-lg font-semibold">Cirasphère</span>
        <div className="flex flex-col items-center gap-3 font-meta text-xs text-muted-foreground-2 sm:flex-row sm:gap-5">
          <a
            href="https://github.com/dieumerci47/cfi-codex"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
          >
            <GithubIcon className="size-4" />
            Code source sur GitHub
          </a>
          <p>© {new Date().getFullYear()} Cirasphère · CFI-CIRAS · Dieumerci-TSIMBA</p>
        </div>
      </div>
    </footer>
  )
}
