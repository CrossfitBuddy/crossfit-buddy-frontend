import { useMemo } from 'react'
import { useAuth } from '../../app/auth/useAuth'
import { createSubscriptionsPreview } from './subscriptionsPreview'
import { SubscriptionsScreen } from './SubscriptionsScreen'

export function SubscriptionsPage() {
  const { user, activeRole } = useAuth()
  const role = activeRole === 'ATHLETE' || activeRole === 'TRAINER' ? activeRole : null
  const api = useMemo(() => user && role ? createSubscriptionsPreview(user, role) : null, [user, role])

  if (!user || !role || !api) return null
  const sessionKey = `${user.id}:${role}`

  return <SubscriptionsScreen key={sessionKey} role={role} sessionKey={sessionKey} api={api} preview />
}
