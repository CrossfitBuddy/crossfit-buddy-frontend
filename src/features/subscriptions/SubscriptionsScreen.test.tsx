import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { User } from '../../app/auth/types'
import { SubscriptionsScreen } from './SubscriptionsScreen'
import { createSubscriptionsPreview } from './subscriptionsPreview'
import type { SubscriptionRole, SubscriptionsApi } from './types'

function account(id: string): User {
  return { id, displayName: 'Алексей Тестов', email: 'test@example.org', roles: ['ATHLETE', 'TRAINER'], activeRole: 'ATHLETE' }
}

function showSubscriptions(user: User, role: SubscriptionRole, api = createSubscriptionsPreview(user, role)) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SubscriptionsScreen role={role} api={api} sessionKey={`${user.id}:${role}`} preview />
    </QueryClientProvider>,
  )
}

function section(name: string) {
  return within(screen.getByRole('region', { name }))
}

it('ищет по описанию, отправляет запрос и показывает его статус', async () => {
  const user = userEvent.setup()
  showSubscriptions(account('search'), 'ATHLETE')

  await user.type(await screen.findByRole('searchbox', { name: 'Поиск тренера' }), 'атлетика')
  const results = within(await screen.findByRole('region', { name: 'Доступные тренеры' }))
  expect(await results.findByText('Максим Орлов')).toBeInTheDocument()
  expect(results.queryByText('Анна Волкова')).toBeNull()
  await user.click(results.getByRole('button', { name: 'Отправить запрос' }))

  expect(await results.findByText('Запрос отправлен')).toBeInTheDocument()
  expect(results.queryByRole('button', { name: 'Отправить запрос' })).toBeNull()
  await user.click(screen.getByRole('tab', { name: 'Мои подписки' }))
  expect(await section('Мои подписки').findByText('Максим Орлов')).toBeInTheDocument()
})

it('позволяет тренеру принять и отклонить разные запросы и завершить активную подписку', async () => {
  const user = userEvent.setup()
  showSubscriptions(account('manage'), 'TRAINER')
  const incoming = within(await screen.findByRole('region', { name: 'Входящие запросы' }))
  const [ivan, julia] = incoming.getAllByRole('listitem')
  await user.click(within(ivan).getByRole('button', { name: 'Принять' }))

  const active = section('Активные подписчики')
  expect(await active.findByText('Иван Мельников')).toBeInTheDocument()
  expect(incoming.queryByText('Иван Мельников')).toBeNull()
  await user.click(within(julia).getByRole('button', { name: 'Отклонить' }))
  expect(await incoming.findByText('Новых запросов пока нет.')).toBeInTheDocument()

  const subscriber = active.getAllByRole('listitem').find(row => row.textContent?.includes('Иван Мельников'))!
  await user.click(within(subscriber).getByRole('button', { name: 'Завершить подписку' }))
  await user.click(await screen.findByRole('button', { name: 'Завершить' }))
  expect(await active.findByText('Егор Кузнецов')).toBeInTheDocument()
  await waitFor(() => expect(active.queryByText('Иван Мельников')).toBeNull())
})

it('показывает результат запроса после смены роли и разрешает повтор после завершения', async () => {
  const user = userEvent.setup()
  const dualRole = account('dual-role')
  const athlete = createSubscriptionsPreview(dualRole, 'ATHLETE')
  const trainer = createSubscriptionsPreview(dualRole, 'TRAINER')
  await athlete.request(dualRole.id)
  const incoming = (await trainer.list()).find(item => item.athlete.id === dualRole.id)!
  await trainer.respond(incoming.id, 'accept')

  showSubscriptions(dualRole, 'ATHLETE', athlete)
  await user.click(screen.getByRole('tab', { name: 'Мои подписки' }))
  const list = within(await screen.findByRole('region', { name: 'Мои подписки' }))
  const self = list.getAllByRole('listitem').find(row => row.textContent?.includes(dualRole.displayName))!
  expect(within(self).getByText('Активна', { exact: true })).toBeInTheDocument()
  await user.click(within(self).getByRole('button', { name: 'Завершить подписку' }))
  await user.click(await screen.findByRole('button', { name: 'Завершить' }))
  await user.click(await within(self).findByRole('button', { name: 'Отправить повторно' }))
  expect(await within(self).findByText('Запрос отправлен')).toBeInTheDocument()
  expect((await trainer.list()).find(item => item.id === incoming.id)?.status).toBe('PENDING')
})

it('показывает ошибку загрузки и повторяет запрос', async () => {
  const user = userEvent.setup()
  const signedIn = account('retry')
  const preview = createSubscriptionsPreview(signedIn, 'TRAINER')
  const api: SubscriptionsApi = {
    ...preview,
    list: vi.fn(preview.list).mockRejectedValueOnce(new Error('Network unavailable')),
  }
  showSubscriptions(signedIn, 'TRAINER', api)

  expect(await screen.findByText('Не удалось загрузить подписки.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Повторить' }))
  expect(await screen.findByText('Входящие запросы')).toBeInTheDocument()
})
