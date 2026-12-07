import { useMemo } from 'react'
import { useAuth } from '../../app/auth/useAuth'
import { createSubscriptionsApi } from './subscriptionsApi'
import { createSubscriptionsPreview, subscriptionsPreviewEnabled } from './subscriptionsPreview'
import { SubscriptionsScreen } from './SubscriptionsScreen'

export function SubscriptionsPage() {
  const { user, activeRole } = useAuth()
  const role = activeRole === 'ATHLETE' || activeRole === 'TRAINER' ? activeRole : null
  const api = useMemo(() => {
    if (!user || !role) return null
    if (subscriptionsPreviewEnabled) return createSubscriptionsPreview(user, role)
    return createSubscriptionsApi({ id: user.id, name: user.displayName }, role)
  }, [user, role])

  if (!user || !role || !api) return null
  const sessionKey = `${user.id}:${role}`

  return <SubscriptionsScreen key={sessionKey} role={role} sessionKey={sessionKey} api={api} preview={subscriptionsPreviewEnabled} />
}
