import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Button, ConfigProvider } from 'antd'
import ruRU from 'antd/locale/ru_RU'
import { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { User } from '../../app/auth/types'
import { crossfitBuddyTheme } from '../../app/designSystem'
import { SubscriptionsScreen } from './SubscriptionsScreen'
import { createSubscriptionsPreview } from './subscriptionsPreview'
import type { SubscriptionRole } from './types'
import '../../styles.css'

const account: User = {
  id: 'subscriptions-preview',
  email: 'preview@example.test',
  displayName: 'Алексей Тестов',
  roles: ['ATHLETE', 'TRAINER'],
  activeRole: 'ATHLETE',
}

export function SubscriptionsPreview() {
  const [role, setRole] = useState<SubscriptionRole>('ATHLETE')
  const api = useMemo(() => createSubscriptionsPreview({ ...account, activeRole: role }, role), [role])
  const sessionKey = `${account.id}:${role}`

  return (
    <div className="mx-auto min-h-dvh max-w-md bg-[#f7f7f5] shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-white px-4 py-2" role="group" aria-label="Роль для проверки">
        <span className="text-sm font-bold">Роль для проверки</span>
        <div className="flex gap-2">
          <Button size="small" type={role === 'ATHLETE' ? 'primary' : 'default'} aria-pressed={role === 'ATHLETE'} onClick={() => setRole('ATHLETE')}>Атлет</Button>
          <Button size="small" type={role === 'TRAINER' ? 'primary' : 'default'} aria-pressed={role === 'TRAINER'} onClick={() => setRole('TRAINER')}>Тренер</Button>
        </div>
      </div>
      <main>
        <SubscriptionsScreen key={sessionKey} role={role} sessionKey={sessionKey} api={api} preview />
      </main>
    </div>
  )
}

if (import.meta.env.DEV) {
  const queryClient = new QueryClient()
  createRoot(document.getElementById('root')!).render(
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={crossfitBuddyTheme} locale={ruRU}><SubscriptionsPreview /></ConfigProvider>
    </QueryClientProvider>,
  )
}
