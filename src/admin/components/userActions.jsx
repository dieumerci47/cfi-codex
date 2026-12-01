/* eslint-disable react-refresh/only-export-components -- hook et composants liés, volontairement ensemble */
import { useState } from 'react'
import { toast } from 'sonner'
import {
  BadgeCheck,
  Ban,
  LogOut,
  MoreHorizontal,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserRound,
  Undo2,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { friendlyError } from '@/lib/errors'
import { useConfirm } from '@/components/ConfirmProvider'
import { useMyProfile } from '@/lib/queries/profile'
import {
  useBanUser,
  useDeleteUser,
  useRevokeSessions,
  useSetRole,
  useSetVerified,
  useUnbanUser,
} from '@/lib/queries/admin'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

const BAN_REASONS = [
  'Spam ou publicité',
  'Harcèlement',
  'Contenu inapproprié',
  'Usurpation d’identité',
  'Compte hors école',
]

/** Saisie du motif de bannissement. */
export function BanDialog({ open, onOpenChange, user, onConfirm, pending }) {
  const [reason, setReason] = useState('')
  const name = user?.full_name || (user?.username ? `@${user.username}` : 'ce membre')
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) setReason('')
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Bannir {name} ?</DialogTitle>
          <DialogDescription>
            Le compte est déconnecté de tous ses appareils et ne pourra plus se connecter. Son
            contenu reste en ligne tant que tu ne le supprimes pas.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-1.5">
          {BAN_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              className={
                reason === r
                  ? 'h-8 rounded-full border border-primary-line bg-primary-soft px-3 text-[13px] text-primary'
                  : 'h-8 rounded-full border border-border px-3 text-[13px] text-muted-foreground hover:text-foreground'
              }
            >
              {r}
            </button>
          ))}
        </div>
        <label className="text-sm font-medium" htmlFor="ban-reason">
          Motif
        </label>
        <textarea
          id="ban-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={300}
          placeholder="Ce motif est visible dans le journal et sur la fiche du membre."
          className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        />
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            variant="destructive"
            disabled={!reason.trim() || pending}
            onClick={() => onConfirm(reason.trim())}
          >
            Bannir le compte
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Logique des actions de modération d'un compte, partagée par la liste et
 * la fiche détail. Renvoie les handlers + le dialogue de bannissement.
 */
export function useUserActions({ afterDelete } = {}) {
  const confirm = useConfirm()
  const { data: me } = useMyProfile()
  const setVerified = useSetVerified()
  const setRole = useSetRole()
  const ban = useBanUser()
  const unban = useUnbanUser()
  const revoke = useRevokeSessions()
  const del = useDeleteUser()
  const [banTarget, setBanTarget] = useState(null)

  const isSuper = me?.role === 'superadmin'
  const canModerate = (u) =>
    u && u.id !== me?.id && u.role !== 'superadmin' && (u.role !== 'admin' || isSuper)

  const name = (u) => u.full_name || `@${u.username ?? 'membre'}`

  const run = async (p, ok, fail) => {
    try {
      await p
      toast.success(ok)
    } catch (err) {
      toast.error(friendlyError(err, fail))
    }
  }

  const actions = {
    isSuper,
    canModerate,
    toggleVerified: (u) =>
      run(
        setVerified.mutateAsync({ id: u.id, value: !u.is_verified }),
        u.is_verified ? `${name(u)} n’est plus certifié.` : `${name(u)} est certifié.`,
        'Certification impossible.',
      ),
    toggleAdmin: async (u) => {
      const promote = u.role !== 'admin'
      const ok = await confirm({
        title: promote ? `Nommer ${name(u)} administrateur ?` : `Retirer le rôle admin à ${name(u)} ?`,
        description: promote
          ? 'Il pourra modérer tous les contenus et comptes (sauf les autres administrateurs).'
          : 'Il perdra immédiatement l’accès à l’administration.',
        confirmLabel: promote ? 'Nommer admin' : 'Retirer le rôle',
        destructive: !promote,
      })
      if (!ok) return
      run(
        setRole.mutateAsync({ id: u.id, role: promote ? 'admin' : 'user' }),
        promote ? `${name(u)} est administrateur.` : `${name(u)} n’est plus administrateur.`,
        'Changement de rôle impossible.',
      )
    },
    openBan: (u) => setBanTarget(u),
    unban: async (u) => {
      const ok = await confirm({
        title: `Réactiver le compte de ${name(u)} ?`,
        description: 'Le membre pourra de nouveau se connecter et publier.',
        confirmLabel: 'Réactiver',
        destructive: false,
      })
      if (ok) run(unban.mutateAsync({ id: u.id }), 'Compte réactivé.', 'Réactivation impossible.')
    },
    revoke: async (u) => {
      const ok = await confirm({
        title: `Déconnecter ${name(u)} partout ?`,
        description: 'Toutes ses sessions ouvertes seront fermées. Il pourra se reconnecter.',
        confirmLabel: 'Déconnecter',
        destructive: false,
      })
      if (ok)
        run(revoke.mutateAsync({ id: u.id }), 'Sessions fermées.', 'Déconnexion impossible.')
    },
    remove: async (u) => {
      const ok = await confirm({
        title: `Supprimer définitivement le compte de ${name(u)} ?`,
        description:
          'Ses cours, fichiers, publications, statuts et messages seront effacés. Cette action est irréversible.',
        confirmLabel: 'Supprimer le compte',
      })
      if (!ok) return
      try {
        await del.mutateAsync({ id: u.id })
        toast.success('Compte supprimé.')
        afterDelete?.()
      } catch (err) {
        toast.error(friendlyError(err, 'Suppression impossible.'))
      }
    },
  }

  const banDialog = (
    <BanDialog
      open={!!banTarget}
      onOpenChange={(o) => !o && setBanTarget(null)}
      user={banTarget}
      pending={ban.isPending}
      onConfirm={async (reason) => {
        try {
          await ban.mutateAsync({ id: banTarget.id, reason })
          toast.success('Compte banni.')
          setBanTarget(null)
        } catch (err) {
          toast.error(friendlyError(err, 'Bannissement impossible.'))
        }
      }}
    />
  )

  return { actions, banDialog }
}

/** Menu « ⋯ » d'une ligne membre. */
export function UserRowMenu({ user, actions }) {
  const navigate = useNavigate()
  const mod = actions.canModerate(user)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions pour ${user.username ?? 'ce membre'}`}
        className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-card-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-[14px] p-1.5">
        <DropdownMenuItem onClick={() => navigate(`/admin/users/${user.id}`)}>
          <UserRound /> Ouvrir la fiche
        </DropdownMenuItem>
        {user.username && (
          <DropdownMenuItem asChild>
            <Link to={`/app/u/${user.username}`}>
              <UserRound /> Voir le profil public
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => actions.toggleVerified(user)}>
          <BadgeCheck /> {user.is_verified ? 'Retirer la certification' : 'Certifier le compte'}
        </DropdownMenuItem>
        {actions.isSuper && user.role !== 'superadmin' && mod && (
          <DropdownMenuItem onClick={() => actions.toggleAdmin(user)}>
            {user.role === 'admin' ? <ShieldOff /> : <ShieldCheck />}
            {user.role === 'admin' ? 'Retirer le rôle admin' : 'Nommer administrateur'}
          </DropdownMenuItem>
        )}
        {mod && (
          <>
            <DropdownMenuItem onClick={() => actions.revoke(user)}>
              <LogOut /> Déconnecter partout
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {user.is_banned ? (
              <DropdownMenuItem onClick={() => actions.unban(user)}>
                <Undo2 /> Réactiver le compte
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem variant="destructive" onClick={() => actions.openBan(user)}>
                <Ban /> Bannir…
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" onClick={() => actions.remove(user)}>
              <Trash2 /> Supprimer le compte
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
