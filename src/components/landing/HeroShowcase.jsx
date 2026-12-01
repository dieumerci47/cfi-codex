import { useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import {
  BadgeCheck,
  FileText,
  FolderTree,
  Heart,
  Search,
  StickyNote,
  UserPlus,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import { YouTubeMark } from '@/components/YouTubePlayer'

gsap.registerPlugin(useGSAP, ScrollTrigger)

const SCENES = ['Recherche', 'Partage', 'Vidéo TP', 'Notifs']

/**
 * Fenêtre d'app animée du hero : 4 scènes en boucle qui montrent ce qu'on fait
 * dans Cirasphère. Animée en code (net à toute taille, suit le thème), mise en
 * pause hors écran ; sous reduced-motion, la première scène reste fixe.
 */
export function HeroShowcase({ className }) {
  const root = useRef(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const q = gsap.utils.selector(root)
        const scenes = q('.js-scene')
        const dots = q('.js-dot')
        const tl = gsap.timeline({ repeat: -1, paused: true })

        const show = (i) => {
          tl.set(dots, { width: 6, opacity: 0.35 })
            .set(dots[i], { width: 18, opacity: 1 })
            .fromTo(
              scenes[i],
              { autoAlpha: 0, y: 14 },
              { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power3.out' },
            )
        }
        const hide = (i) =>
          tl.to(
            scenes[i],
            { autoAlpha: 0, y: -10, duration: 0.35, ease: 'power2.in' },
            '+=0.9',
          )

        // 1 — recherche par mot-clé
        show(0)
        tl.fromTo(
          q('.js-typed'),
          { width: 0 },
          { width: '7ch', duration: 0.8, ease: 'steps(7)' },
        )
          .from(
            q('.js-result'),
            { x: -12, autoAlpha: 0, stagger: 0.12, duration: 0.35 },
            '+=0.1',
          )
          .to(
            q('.js-result-hit'),
            { backgroundColor: 'var(--primary-soft)', duration: 0.3 },
            '+=0.3',
          )
        hide(0)

        // 2 — un cours partagé dans le feed, puis un like
        show(1)
        tl.from(q('.js-post-course'), {
          scale: 0.94,
          autoAlpha: 0,
          duration: 0.4,
          ease: 'back.out(1.6)',
        })
          .to(
            q('.js-like'),
            {
              scale: 1.35,
              color: 'var(--ember)',
              duration: 0.18,
              ease: 'power2.out',
            },
            '+=0.5',
          )
          .to(q('.js-like'), { scale: 1, duration: 0.25 })
          .to(
            q('.js-like-count'),
            { textContent: 24, snap: { textContent: 1 }, duration: 0.01 },
            '<',
          )
        hide(1)

        // 3 — vidéo de TP lue depuis le cours (les vues comptent sur YouTube)
        show(2)
        tl.to(q('.js-play'), { scale: 0.86, duration: 0.12 }, '+=0.3')
          .to(q('.js-play'), { scale: 0, autoAlpha: 0, duration: 0.25 })
          .fromTo(
            q('.js-progress'),
            { width: '0%' },
            { width: '62%', duration: 1.6, ease: 'none' },
          )
          .from(q('.js-views'), { y: 6, autoAlpha: 0, duration: 0.3 }, '-=0.6')
        hide(2)
        tl.set(q('.js-play'), { scale: 1, autoAlpha: 1 })

        // 4 — les notifications arrivent
        show(3)
        tl.from(q('.js-notif'), {
          y: -18,
          autoAlpha: 0,
          stagger: 0.35,
          duration: 0.4,
          ease: 'back.out(1.4)',
        })
        hide(3)
        tl.set(q('.js-like-count'), { textContent: 23 })
        tl.set(q('.js-result-hit'), { backgroundColor: 'transparent' })

        // Ne tourne que si la fenêtre est visible à l'écran.
        ScrollTrigger.create({
          trigger: root.current,
          start: 'top bottom',
          end: 'bottom top',
          onToggle: (self) => (self.isActive ? tl.play() : tl.pause()),
        })
      })
    },
    { scope: root },
  )

  return (
    <div
      ref={root}
      aria-hidden="true"
      className={cn(
        'relative w-full max-w-[420px] overflow-hidden rounded-[22px] border border-border bg-card shadow-[0_30px_70px_-30px_rgba(0,0,0,.35)]',
        className,
      )}
    >
      {/* barre de fenêtre */}
      <div className="flex items-center gap-1.5 border-b border-border px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-border-strong" />
        <span className="size-2.5 rounded-full bg-border-strong" />
        <span className="size-2.5 rounded-full bg-border-strong" />
        <span className="ml-2 font-meta text-[11px] text-muted-foreground">
          cirasphere.app
        </span>
      </div>

      <div className="relative h-[300px]">
        <SceneSearch />
        <ScenePost />
        <SceneVideo />
        <SceneNotifs />
      </div>

      {/* repères de scène */}
      <div className="flex items-center justify-between border-t border-border px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          {SCENES.map((s, i) => (
            <span
              key={s}
              className={cn(
                'js-dot h-1.5 rounded-full bg-primary',
                i === 0 ? 'w-[18px]' : 'w-1.5 opacity-35',
              )}
            />
          ))}
        </div>
        <span className="hidden font-meta text-[11px] text-muted-foreground sm:inline">
          {SCENES.join(' · ')}
        </span>
      </div>
    </div>
  )
}

/** Scène : position commune (empilées, une seule visible à la fois). */
function Scene({ first = false, children }) {
  return (
    <div className={cn('js-scene absolute inset-0 p-4', !first && 'invisible opacity-0')}>
      {children}
    </div>
  )
}

function SceneSearch() {
  const rows = [
    { icon: FileText, name: 'td-03-graphes.pdf', hit: true },
    { icon: StickyNote, name: 'parcours-de-graphes.md' },
    { icon: FileText, name: 'graphes-orientes.pdf' },
  ]
  return (
    <Scene first>
      <div className="flex items-center gap-2 rounded-xl border border-border-strong bg-background px-3 py-2.5">
        <Search className="size-4 text-muted-foreground" />
        <span className="js-typed inline-block w-[7ch] overflow-hidden whitespace-nowrap font-meta text-sm">
          graphes
        </span>
        <span className="h-4 w-px animate-pulse bg-primary" />
      </div>
      <p className="mt-3 font-meta text-[11px] text-muted-foreground">
        3 résultats · 0,04 s
      </p>
      <ul className="mt-1.5 space-y-1">
        {rows.map(({ icon: Icon, name, hit }) => (
          <li
            key={name}
            className={cn(
              'js-result flex items-center gap-2.5 rounded-lg px-2.5 py-2',
              hit && 'js-result-hit',
            )}
          >
            <Icon className="size-4 shrink-0 text-primary" />
            <span className="truncate font-meta text-[13px]">{name}</span>
            <span className="ml-auto shrink-0 font-meta text-[11px] text-muted-foreground">
              Algo
            </span>
          </li>
        ))}
      </ul>
    </Scene>
  )
}

function ScenePost() {
  return (
    <Scene>
      <div className="flex items-center gap-2.5">
        <span className="inline-flex size-9 items-center justify-center rounded-full bg-ember/20 font-semibold text-ember">
          A
        </span>
        <div className="leading-tight">
          <p className="text-sm font-medium">Awa · L2 Réseaux</p>
          <p className="font-meta text-[11px] text-muted-foreground">il y a 2 min</p>
        </div>
      </div>
      <p className="mt-3 text-[14px] leading-snug">
        Mes notes du chapitre OSI sont en ligne, servez-vous 👇
      </p>
      <div className="js-post-course mt-3 flex items-center gap-3 rounded-xl border border-border bg-background p-3">
        <span className="inline-flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <FolderTree className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">Réseaux — modèle OSI</p>
          <p className="font-meta text-[11px] text-muted-foreground">
            12 fichiers · 3 notes
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-muted-foreground">
        <Heart className="js-like size-4.5" />
        <span className="js-like-count font-meta text-xs">23</span>
      </div>
    </Scene>
  )
}

function SceneVideo() {
  return (
    <Scene>
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#0d1b2a]">
        {/* écran de TP stylisé (pas de vraie miniature sur la landing) */}
        <div className="absolute inset-0 p-3 font-meta text-[10px] leading-relaxed text-emerald-300/80">
          <p>Router&gt; enable</p>
          <p>Router# configure terminal</p>
          <p>Router(config)# interface g0/0</p>
          <p>Router(config-if)# ip address 192.168.1.1 …</p>
        </div>
        <span className="js-play absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
          <YouTubeMark className="size-14 drop-shadow-lg" />
        </span>
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
          <div className="js-progress h-full w-0 bg-[#ff0033]" />
        </div>
      </div>
      <p className="mt-3 text-sm font-semibold">
        TP 4 — Configuration d’un routeur Cisco
      </p>
      <div className="mt-1 flex items-center justify-between font-meta text-[11px] text-muted-foreground">
        <span>Cours · Réseaux 2</span>
        <span className="js-views text-primary">▶ +1 vue sur YouTube</span>
      </div>
    </Scene>
  )
}

function SceneNotifs() {
  const items = [
    {
      icon: Heart,
      color: 'text-ember',
      who: 'Yanis',
      text: 'a aimé ta publication',
    },
    {
      icon: UserPlus,
      color: 'text-primary',
      who: 'Inès',
      text: 'a commencé à te suivre',
    },
    {
      icon: BadgeCheck,
      color: 'text-primary',
      who: 'Toi',
      text: 'compte maintenant certifié ✔',
    },
  ]
  return (
    <Scene>
      <p className="font-meta text-[11px] text-muted-foreground">Notifications</p>
      <ul className="mt-2 space-y-2">
        {items.map(({ icon: Icon, color, who, text }) => (
          <li
            key={who}
            className="js-notif flex items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5"
          >
            <span
              className={cn(
                'inline-flex size-8 items-center justify-center rounded-full bg-card-2',
                color,
              )}
            >
              <Icon className="size-4" />
            </span>
            <p className="text-[13px] leading-snug">
              <span className="font-medium">{who}</span>{' '}
              <span className="text-muted-foreground">{text}</span>
            </p>
          </li>
        ))}
      </ul>
    </Scene>
  )
}
