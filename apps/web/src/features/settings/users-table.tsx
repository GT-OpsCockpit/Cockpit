import { KeyRound, Pencil, UserCog, X } from 'lucide-react'
import type { PublicUserEntity } from '@cockpit/shared/api'
import { formatPhoneDisplay } from '@cockpit/shared'
import { cn, formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TableCard } from '@/components/table-card'
import { EmptyState } from '@/components/empty-state'
import { MobileViewCell, MobileViewHead, RefButton } from '@/components/mobile-view'

interface UsersTableProps {
  users: PublicUserEntity[]
  onEdit: (user: PublicUserEntity) => void
  onSetPassword: (user: PublicUserEntity) => void
  onDeactivate: (user: PublicUserEntity) => void
  /** UX-layer mirror of user:manage (see docs/agents/permissions.md) — the whole table is read-only without it. */
  canManage: boolean
}

export function UsersTable({ users, onEdit, onSetPassword, onDeactivate, canManage }: UsersTableProps) {
  return (
    <TableCard>
      <Table className="min-w-0 md:table-fixed max-md:[&_:is(th,td):not(:nth-child(1),:nth-child(2),:nth-child(3),:last-child)]:hidden">
        <colgroup>
          <col className="max-md:hidden w-[10%]" />
          <col className="max-md:hidden w-[14%]" />
          <col className="max-md:hidden w-[14%]" />
          <col className="max-md:hidden w-[14%]" />
          <col className="max-md:hidden w-[22%]" />
          <col className="max-md:hidden w-[10%]" />
          <col className="max-md:hidden w-[8%]" />
          <col className="max-md:hidden w-[8%]" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>Ref</TableHead>
            <TableHead>Surname</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Mobile</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Activated</TableHead>
            <TableHead>Action</TableHead>
          <MobileViewHead />
</TableRow>
        </TableHeader>
        <TableBody>
          {users.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="p-0 whitespace-normal">
                <EmptyState icon={UserCog} title="No records to display" description="Users added to Cockpit will appear here." />
              </TableCell>
            </TableRow>
          ) : (
            users.map((user) => (
              <TableRow key={user.id} className={cn(!user.active && 'opacity-50')}>
                <TableCell className="text-xs font-medium"><RefButton onClick={() => onEdit(user)}>{user.ref}</RefButton></TableCell>
                <TableCell className="text-xs">{user.firstName}</TableCell>
                <TableCell className="text-xs">{user.lastName}</TableCell>
                <TableCell className="text-muted-foreground text-xs">{formatPhoneDisplay(user.phone) || '—'}</TableCell>
                <TableCell className="text-muted-foreground text-xs">{user.email}</TableCell>
                <TableCell className="text-xs">{user.role}</TableCell>
                <TableCell className="text-xs">
                  <div>{formatDate(user.createdAt)}</div>
                  {user.deactivatedAt && (
                    <div className="text-destructive text-[10px]">Deactivated {formatDate(user.deactivatedAt)}</div>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Edit"
                      disabled={!user.active || !canManage}
                      onClick={() => onEdit(user)}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Set a new password"
                      disabled={!user.active || !canManage}
                      onClick={() => onSetPassword(user)}
                    >
                      <KeyRound className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Deactivate"
                      disabled={!user.active || !canManage}
                      onClick={() => onDeactivate(user)}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                </TableCell>
              <MobileViewCell onClick={() => onEdit(user)} />
</TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableCard>
  )
}
