import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowRight, Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  useMyProfile,
  useUpdateProfile,
  isUsernameAvailable,
} from '@/lib/queries/profile'
import { useAccent } from '@/components/accent-provider'
import { friendlyError } from '@/lib/errors'
import { Logo } from '@/components/brand/Logo'
import { FullScreenLoader } from '@/components/FullScreenLoader'

const schema = z.object({
  username: z
    .string()
    .min(3, '3 caractères minimum')
    .max(20, '20 caractères maximum')
    .regex(/^[a-z0-9_]+$/, 'Lettres minuscules, chiffres et _ uniquement'),
  full_name: z.string().min(1, 'Indique ton nom').max(60),
  promo: z.string().max(40).optional().or(z.literal('')),
  bio: z.string().max(160).optional().or(z.literal('')),
})

const PROMO_CHIPS = [
  'L1 Informatique',
  'L2 Informatique',
  'L3 Gestion',
  'M1 Réseaux',
]

function initialsOf(name, username) {
  const base = name || username || '?'
  return base
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
}

export default function OnboardingPage() {
  const { loading: authLoading } = useAuth()
  const { data: profile, isLoading } = useMyProfile()
  const updateProfile = useUpdateProfile()
  const { accent, setAccent, accents } = useAccent()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const reserved = (params.get('u') || '').replace(/[^a-z0-9_]/gi, '').toLowerCase()
  const [submitting, setSubmitting] = useState(false)
  const [status, setStatus] = useState('idle')

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { username: reserved, full_name: '', promo: '', bio: '' },
  })

  const usernameVal = watch('username') || ''
  const nameVal = watch('full_name') || ''
  const promoVal = watch('promo') || ''
  const bioVal = watch('bio') || ''

  // Disponibilité du pseudo en direct (debounce 300ms).
  useEffect(() => {
    const v = usernameVal.trim().toLowerCase()
    if (!v) return setStatus('idle')
    if (v.length < 3) return setStatus('short')
    if (!/^[a-z0-9_]+$/.test(v)) return setStatus('invalid')
    setStatus('checking')
    const t = setTimeout(async () => {
      try {
        setStatus((await isUsernameAvailable(v)) ? 'available' : 'taken')
      } catch {
        setStatus('idle')
      }
    }, 300)
    return () => clearTimeout(t)
  }, [usernameVal])

  if (authLoading || isLoading) return <FullScreenLoader />
  if (profile?.username) return <Navigate to="/app" replace />

  const onSubmit = async (values) => {
    setSubmitting(true)
    try {
      const available = await isUsernameAvailable(values.username)
      if (!available) {
        toast.error('Ce pseudo est déjà pris.')
        setSubmitting(false)
        return
      }
      await updateProfile.mutateAsync({
        username: values.username,
        full_name: values.full_name,
        promo: values.promo || null,
        bio: values.bio || null,
        accent_color: accent,
      })
      toast.success('Bienvenue sur Cirasphère ✦')
      navigate('/app')
    } catch (err) {
      toast.error(friendlyError(err, 'Une erreur est survenue.'))
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-dvh">
      {/* Barre haute + indicateur d'étapes */}
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <div className="flex items-center gap-1.5">
          <span className="h-1.5 w-7 rounded-full bg-primary/40" />
          <span className="h-1.5 w-14 rounded-full bg-primary" />
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl items-start gap-10 px-5 py-6 sm:px-8 lg:grid-cols-[1fr_400px] lg:py-10">
        {/* Formulaire */}
        <div>
          <p className="font-meta text-xs text-primary">étape finale</p>
          <h1 className="mt-2 text-4xl font-semibold">Crée ton profil</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            C’est ainsi que ta promo te reconnaîtra sur Cirasphère.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-4">
            <Field
              label="Pseudo"
              error={errors.username?.message}
              hint={<UsernameStatus status={status} />}
            >
              <div className="flex items-center gap-1.5">
                <span className="font-meta text-[15px] text-muted-foreground-2">@</span>
                <input
                  autoCapitalize="none"
                  autoComplete="off"
                  placeholder="ada_lovelace"
                  className="w-full bg-transparent font-meta text-[15px] text-foreground outline-none placeholder:text-muted-foreground-2"
                  {...register('username')}
                />
              </div>
            </Field>

            <Field label="Nom complet" error={errors.full_name?.message}>
              <input
                placeholder="Ada Lovelace"
                className="w-full bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground-2"
                {...register('full_name')}
              />
            </Field>

            <div>
              <Field label="Promo / filière">
                <input
                  placeholder="L2 Informatique · 2025"
                  className="w-full bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground-2"
                  {...register('promo')}
                />
              </Field>
              <div className="mt-2 flex flex-wrap gap-2">
                {PROMO_CHIPS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      setValue('promo', c, { shouldValidate: true, shouldDirty: true })
                    }
                    className={cn(
                      'rounded-full border px-3 py-1 font-meta text-xs transition-colors',
                      promoVal === c
                        ? 'border-primary-line bg-primary-soft text-primary'
                        : 'border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <Field
              label="Bio"
              hint={
                <span className="font-meta text-[11px] text-muted-foreground-2">
                  {bioVal.length} / 160
                </span>
              }
            >
              <textarea
                rows={2}
                maxLength={160}
                placeholder="Ce que tu étudies, ce que tu partages…"
                className="w-full resize-none bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground-2"
                {...register('bio')}
              />
            </Field>

            {/* Ta couleur */}
            <div>
              <p className="font-meta text-[11px] font-semibold uppercase tracking-wide text-muted-foreground-2">
                Ta couleur
              </p>
              <div className="mt-2 flex gap-2.5">
                {accents.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    aria-label={a.name}
                    title={a.name}
                    onClick={() => setAccent(a.id)}
                    className={cn(
                      'size-[34px] rounded-full transition-transform hover:scale-105',
                      accent === a.id &&
                        'ring-2 ring-offset-2 ring-offset-background',
                    )}
                    style={{
                      background: a.dark,
                      '--tw-ring-color': a.dark,
                    }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-primary font-semibold text-primary-foreground glow-primary transition-opacity hover:opacity-90 disabled:opacity-70"
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <>
                  Entrer sur Cirasphère <ArrowRight className="size-4" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Aperçu de ta sphère */}
        <div className="hidden lg:sticky lg:top-10 lg:block">
          <p className="mb-2 font-meta text-xs text-muted-foreground-2">
            aperçu de ta sphère
          </p>
          <div className="overflow-hidden rounded-3xl border border-border bg-card">
            <div
              className="h-24"
              style={{
                background:
                  'linear-gradient(120deg, var(--primary), var(--ember))',
              }}
            />
            <div className="px-5 pb-5">
              <span className="-mt-9 inline-flex size-20 items-center justify-center rounded-full border-4 border-card bg-primary font-display text-2xl font-semibold text-primary-foreground">
                {initialsOf(nameVal, usernameVal)}
              </span>
              <p className="mt-2 text-lg font-semibold">
                {nameVal || 'Ton nom'}
              </p>
              <p className="font-meta text-xs text-muted-foreground">
                @{usernameVal || 'pseudo'}
                {promoVal ? ` · ${promoVal}` : ''}
              </p>
              {bioVal && (
                <p className="mt-2 text-sm text-foreground-soft">{bioVal}</p>
              )}
              {/* heatmap vide */}
              <div
                className="mt-4 grid gap-[3px]"
                style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}
              >
                {Array.from({ length: 48 }).map((_, i) => (
                  <span
                    key={i}
                    className="aspect-square rounded-[2px] bg-card-2"
                  />
                ))}
              </div>
              <p className="mt-3 font-meta text-[11px] text-muted-foreground-2">
                ta première contribution t’attend
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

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

function UsernameStatus({ status }) {
  if (status === 'available')
    return (
      <span className="inline-flex items-center gap-0.5 font-meta text-[11px] text-primary">
        <Check className="size-3" /> disponible
      </span>
    )
  if (status === 'taken')
    return <span className="font-meta text-[11px] text-destructive">déjà pris</span>
  if (status === 'short')
    return (
      <span className="font-meta text-[11px] text-muted-foreground-2">
        3 caractères min.
      </span>
    )
  if (status === 'invalid')
    return <span className="font-meta text-[11px] text-destructive">invalide</span>
  if (status === 'checking')
    return <Loader2 className="size-3 animate-spin text-muted-foreground-2" />
  return null
}
