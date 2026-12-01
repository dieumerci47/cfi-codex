import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { cn } from '@/lib/utils'
import { friendlyError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthProvider'
import { useSignupDomain } from '@/lib/queries/settings'
import { LogoMark } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/theme-toggle'


const loginSchema = z.object({
  email: z.string().email('Adresse email invalide'),
  password: z.string().min(1, 'Mot de passe requis'),
})

const signupSchema = z
  .object({
    email: z.string().email('Adresse email invalide'),
    password: z.string().min(8, 'Au moins 8 caractères'),
    confirm: z.string().min(1, 'Confirme ton mot de passe'),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'Les mots de passe ne correspondent pas',
  })

/** Traduit les erreurs Supabase Auth en messages clairs. */
function authErrorMessage(err) {
  const m = (err?.message || '').toLowerCase()
  if (err?.status === 429 || m.includes('rate limit') || m.includes('too many'))
    return 'Trop de tentatives ou d’emails envoyés. Patiente quelques minutes avant de réessayer.'
  if (m.includes('banned'))
    return 'Ce compte est suspendu. Contacte l’administration de l’école.'
  if (m.includes('invalid login credentials'))
    return 'Email ou mot de passe incorrect.'
  if (m.includes('email not confirmed'))
    return 'Ton email n’est pas encore confirmé — vérifie ta boîte mail (et tes spams).'
  if (m.includes('already registered') || m.includes('already exists'))
    return 'Cette adresse a déjà un compte. Connecte-toi plutôt.'
  return friendlyError(err, 'Une erreur est survenue.')
}

/** Force du mot de passe : 0 (vide) → 4. */
function passwordScore(pw = '') {
  if (!pw) return 0
  let s = 0
  if (pw.length >= 8) s++
  if (pw.length >= 12) s++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++
  if (/\d/.test(pw) || /[^\w]/.test(pw)) s++
  return Math.min(4, s || 1)
}

export default function AuthPage({ mode = 'login' }) {
  const isSignup = mode === 'signup'
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const reserved = (params.get('u') || '').replace(/[^a-z0-9_]/gi, '').toLowerCase()
  const { session, loading } = useAuth()
  const SCHOOL_DOMAIN = useSignupDomain()
  const [submitting, setSubmitting] = useState(false)
  const [oauthLoading, setOauthLoading] = useState(null)
  const [showPwd, setShowPwd] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({ resolver: zodResolver(isSignup ? signupSchema : loginSchema) })

  if (!loading && session) return <Navigate to="/app" replace />

  const emailVal = watch('email') || ''
  const pwScore = passwordScore(watch('password'))

  const displayName = isSignup
    ? reserved
      ? `@${reserved}`
      : emailVal
        ? emailVal.split('@')[0]
        : 'ton nom'
    : emailVal || 'Membre'

  const onSubmit = async (values) => {
    if (SCHOOL_DOMAIN && !values.email.toLowerCase().endsWith(`@${SCHOOL_DOMAIN}`)) {
      toast.error(`Seules les adresses @${SCHOOL_DOMAIN} sont autorisées.`)
      return
    }
    setSubmitting(true)
    try {
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email: values.email,
          password: values.password,
        })
        if (error) throw error

        if (data?.user && data.user.identities?.length === 0) {
          toast.error('Cette adresse a déjà un compte. Connecte-toi plutôt.')
          navigate('/login')
          return
        }
        if (data?.session) {
          toast.success('Bienvenue sur Cirasphère ✦')
          navigate(reserved ? `/onboarding?u=${reserved}` : '/onboarding')
          return
        }
        toast.success('Compte créé ! Tu peux te connecter.')
        navigate('/login')
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: values.email,
          password: values.password,
        })
        if (error) throw error
        navigate('/app')
      }
    } catch (err) {
      toast.error(authErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const signInWith = async (provider) => {
    setOauthLoading(provider)
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/app` },
      })
      if (error) throw error
    } catch (err) {
      toast.error(
        err.message?.includes('not enabled')
          ? `Connexion ${provider} pas encore activée côté serveur.`
          : friendlyError(err, 'Connexion impossible.'),
      )
      setOauthLoading(null)
    }
  }

  return (
    <div className="relative min-h-dvh overflow-hidden">
      {/* Halo radial accent en haut à gauche */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(42rem 32rem at 12% 8%, var(--primary-soft), transparent 60%)',
        }}
      />

      {/* Barre haute */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Accueil
        </Link>
        <div className="flex items-center gap-3">
          <span className="hidden font-meta text-xs text-muted-foreground-2 sm:inline">
            archive · partage · progresse
          </span>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-8 sm:px-8 lg:grid-cols-2 lg:py-16">
        {/* Colonne carte de membre */}
        <div className="order-2 flex flex-col items-center lg:order-1 lg:items-start">
          <MemberCard isSignup={isSignup} displayName={displayName} />
          <p className="mt-6 hidden max-w-sm font-display text-lg italic leading-snug text-muted-foreground lg:block">
            {isSignup
              ? '« Rejoins la Cirasphère de ton école. »'
              : '« Le cours que tu sauves aujourd’hui, tu le retrouveras dans deux ans. »'}
          </p>
        </div>

        {/* Colonne formulaire */}
        <div className="order-1 mx-auto w-full max-w-[400px] lg:order-2">
          {/* Sélecteur segmenté */}
          <div className="inline-flex rounded-full border border-border bg-card p-1">
            <SegTab to="/login" active={!isSignup}>
              Connexion
            </SegTab>
            <SegTab to="/signup" active={isSignup}>
              Inscription
            </SegTab>
          </div>

          <h1 className="mt-6 text-[34px] font-semibold leading-tight">
            {isSignup ? 'Crée ton compte' : 'Content de te revoir'}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {isSignup
              ? 'Quelques secondes, et ta promo te retrouve sur Cirasphère.'
              : 'Connecte-toi pour retrouver tes cours et ta promo.'}
          </p>

          {/* Google */}
          <button
            type="button"
            disabled={!!oauthLoading}
            onClick={() => signInWith('google')}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2.5 rounded-[14px] border border-border-strong bg-card text-sm font-medium transition-colors hover:bg-card-2 disabled:opacity-60"
          >
            {oauthLoading === 'google' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <GoogleIcon className="size-4" />
            )}
            {isSignup ? 'S’inscrire' : 'Continuer'} avec Google
          </button>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="font-meta text-xs text-muted-foreground-2">
              ou avec ton email
            </span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
            <Field label="Email" error={errors.email?.message}>
              <input
                type="email"
                autoComplete="email"
                placeholder={SCHOOL_DOMAIN ? `prenom@${SCHOOL_DOMAIN}` : 'ton adresse email'}
                className="w-full bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground-2"
                {...register('email')}
              />
            </Field>

            <Field label="Mot de passe" error={errors.password?.message}>
              <div className="flex items-center gap-2">
                <input
                  type={showPwd ? 'text' : 'password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  placeholder="••••••••"
                  className="w-full bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground-2"
                  {...register('password')}
                />
                <EyeToggle shown={showPwd} onClick={() => setShowPwd((v) => !v)} />
              </div>
            </Field>

            {isSignup && (
              <>
                <StrengthGauge score={pwScore} />
                <Field label="Confirmer" error={errors.confirm?.message}>
                  <div className="flex items-center gap-2">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="••••••••"
                      className="w-full bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground-2"
                      {...register('confirm')}
                    />
                    <EyeToggle
                      shown={showConfirm}
                      onClick={() => setShowConfirm((v) => !v)}
                    />
                  </div>
                </Field>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-primary font-semibold text-primary-foreground glow-primary transition-opacity hover:opacity-90 disabled:opacity-70"
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <>
                  {isSignup ? 'Créer mon compte' : 'Se connecter'}
                  <ArrowRight className="size-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-5 text-center font-meta text-xs text-muted-foreground-2">
            réservé aux membres de l’école · tes cours t’appartiennent
          </p>
        </div>
      </main>
    </div>
  )
}

/** Carte de membre (ratio carte bancaire), nom qui se remplit en direct. */
function MemberCard({ isSignup, displayName }) {
  return (
    <div
      className="animate-float relative flex aspect-[1.586] w-full max-w-[420px] flex-col justify-between overflow-hidden rounded-[20px] border border-border p-5"
      style={{
        background: 'linear-gradient(145deg, #24211a, #151410)',
        boxShadow: '0 30px 60px -20px rgba(0,0,0,.55)',
        '--float-rot': '-1deg',
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full"
        style={{ background: 'radial-gradient(circle, var(--primary-mid), transparent 70%)' }}
      />
      <div className="relative flex items-center justify-between text-[#ece6d8]">
        <span className="flex items-center gap-2">
          <LogoMark className="size-7" />
          <span className="font-display text-lg font-semibold">Cirasphère</span>
        </span>
        <span className="font-meta text-[10px] uppercase tracking-[0.2em] text-[#857c67]">
          Carte de membre
        </span>
      </div>

      <div className="relative">
        <p className="font-meta text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
          {isSignup ? 'Nouveau membre' : 'Bon retour'}
        </p>
        <p className="mt-1 truncate font-display text-[30px] font-semibold leading-none text-[#ece6d8]">
          {displayName}
        </p>
        <p className="mt-2 font-meta text-xs text-[#857c67]">
          N° 2026 · 0147 · CFI-CIRAS
        </p>
      </div>
    </div>
  )
}

function SegTab({ to, active, children }) {
  return (
    <Link
      to={to}
      className={cn(
        'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
        active
          ? 'bg-primary text-primary-foreground'
          : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </Link>
  )
}

/** Champ à label flottant intégré. */
function Field({ label, error, hint, children }) {
  return (
    <div>
      <div
        className={cn(
          'rounded-[14px] border bg-card px-3.5 py-2 transition-colors focus-within:border-primary-line focus-within:shadow-[0_0_0_4px_var(--primary-soft)]',
          error ? 'border-destructive' : 'border-input',
        )}
      >
        <div className="flex items-center justify-between">
          <span className="font-meta text-[11px] font-semibold uppercase tracking-wide text-muted-foreground-2">
            {label}
          </span>
          {hint}
        </div>
        {children}
      </div>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  )
}

function EyeToggle({ shown, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
      aria-pressed={shown}
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
    >
      {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  )
}

function StrengthGauge({ score }) {
  return (
    <div className="flex gap-1.5" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className={cn(
            'h-1 flex-1 rounded-full transition-colors',
            i < score ? 'bg-primary' : 'bg-input',
          )}
        />
      ))}
    </div>
  )
}

function GoogleIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.05l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38Z"
      />
    </svg>
  )
}
