import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from '../../App'
import { AuthProvider } from '../../app/auth/AuthProvider'
import { readSession, writeSession } from '../../app/auth/sessionStorage'
import type { AuthSession, User, UserRole } from '../../app/auth/types'
import { initialProfile } from './mockProfileApi'

const transport = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), profile: vi.fn() }))
vi.mock('../../api/http', () => ({ api: transport }))
vi.mock('./profileApi', async (importOriginal) => ({
  ...await importOriginal<typeof import('./profileApi')>(),
  createProfileApi: () => ({ getProfile: transport.profile, updateProfile: vi.fn() }),
}))
vi.mock('./avatarApi', () => ({
  createAvatarApi: () => ({ getAvatar: async () => null, replaceAvatar: vi.fn(), deleteAvatar: vi.fn() }),
}))

const session: AuthSession = {
  accessToken: 'athlete-token', tokenType: 'Bearer', expiresAt: '2099-01-01T00:00:00Z',
  user: { id: initialProfile.id, email: initialProfile.email, displayName: 'Иван Петров', roles: ['ATHLETE'], activeRole: 'ATHLETE' },
}
const withBothRoles = (activeRole: UserRole = 'ATHLETE'): User => ({ ...session.user, roles: ['ATHLETE', 'TRAINER'], activeRole })

function setup(roles: UserRole[] = ['ATHLETE']) {
  writeSession({ ...session, user: { ...session.user, roles, activeRole: roles[0] } })
  const view = render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <AuthProvider><MemoryRouter initialEntries={['/profile']}><App /></MemoryRouter></AuthProvider>
  </QueryClientProvider>)
  return { ...view, user: userEvent.setup() }
}

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  transport.get.mockImplementation(async () => ({ data: readSession()!.user }))
  transport.profile.mockImplementation(async () => {
    const user = readSession()!.user
    return { ...initialProfile, ...user, trainerProfile: user.roles.includes('TRAINER') ? initialProfile.trainerProfile : null }
  })
  transport.post.mockResolvedValue({ data: withBothRoles() })
})

it.each<{ initial: UserRole; added: UserRole; button: string; label: string; menu: string }>([
  { initial: 'ATHLETE', added: 'TRAINER', button: 'Добавить роль тренера', label: 'Тренер', menu: 'Атлеты' },
  { initial: 'TRAINER', added: 'ATHLETE', button: 'Добавить роль атлета', label: 'Атлет', menu: 'История' },
])('добавляет вторую роль к $initial и позволяет переключиться без входа', async ({ initial, added, button, label, menu }) => {
  transport.post.mockResolvedValue({ data: withBothRoles(initial) })
  transport.patch.mockResolvedValue({ data: { ...session, accessToken: 'switched-token', user: withBothRoles(added) } })
  const { user } = setup([initial])
  await user.click(await screen.findByRole('button', { name: button }))

  const switcher = await screen.findByRole('combobox', { name: 'Активная роль' })
  expect(readSession()).toEqual({ ...session, user: withBothRoles(initial) })
  expect(screen.queryByRole('button', { name: button })).not.toBeInTheDocument()
  expect(transport.post).toHaveBeenCalledExactlyOnceWith('/v1/auth/me/roles', undefined, { headers: { Authorization: 'Bearer athlete-token' } })
  expect(transport.profile.mock.calls.length).toBeGreaterThan(1)
  expect(transport.patch).not.toHaveBeenCalled()

  await user.click(switcher)
  await user.click(await screen.findByTitle(label))
  expect(await screen.findByRole('link', { name: menu })).toBeInTheDocument()
  expect(transport.patch).toHaveBeenCalledExactlyOnceWith('/v1/auth/active-role', { role: added }, { headers: { Authorization: 'Bearer athlete-token' } })
  expect(readSession()?.accessToken).toBe('switched-token')
  expect(readSession()?.user.activeRole).toBe(added)
})

it.each<UserRole[][]>([['ATHLETE', 'TRAINER'], ['ADMIN'], ['ADMIN', 'ATHLETE']].map(roles => [roles as UserRole[]]))('скрывает добавление для ролей %j', async (roles) => {
  setup(roles)
  await screen.findByRole('button', { name: 'Редактировать профиль' })
  expect(screen.queryByRole('button', { name: /Добавить роль/ })).not.toBeInTheDocument()
  expect(transport.post).not.toHaveBeenCalled()
})

it('после ошибки оставляет прежнюю роль и позволяет повторить запрос', async () => {
  transport.post.mockRejectedValueOnce({ isAxiosError: true, response: { status: 503, data: { code: 'SERVER_ERROR' } } })
  const { user } = setup()
  await user.click(await screen.findByRole('button', { name: 'Добавить роль тренера' }))
  expect(await screen.findByText('Не удалось добавить роль')).toBeInTheDocument()
  expect(readSession()).toEqual(session)
  expect(screen.queryByRole('combobox', { name: 'Активная роль' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Добавить роль тренера' }))
  await screen.findByRole('combobox', { name: 'Активная роль' })
  expect(screen.queryByText('Не удалось добавить роль')).not.toBeInTheDocument()
  expect(transport.post).toHaveBeenCalledTimes(2)
})

it('блокирует повторное добавление и редактирование на время запроса', async () => {
  let finish!: (value: { data: User }) => void
  transport.post.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const { user } = setup()
  const button = await screen.findByRole('button', { name: 'Добавить роль тренера' })
  await user.click(button)
  expect(button).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Редактировать профиль' })).toBeDisabled()
  fireEvent.click(button)
  expect(transport.post).toHaveBeenCalledTimes(1)
  await act(async () => finish({ data: withBothRoles() }))
  await screen.findByRole('combobox', { name: 'Активная роль' })
})

it.each([
  { ...withBothRoles(), id: 'another-account' },
  withBothRoles('TRAINER'),
])('не заменяет аккаунт или активную роль некорректным ответом', async (response) => {
  transport.post.mockResolvedValue({ data: response })
  const { user } = setup()
  await user.click(await screen.findByRole('button', { name: 'Добавить роль тренера' }))
  expect(await screen.findByText('Сервер вернул некорректные данные. Попробуйте позже')).toBeInTheDocument()
  expect(readSession()).toEqual(session)
  expect(screen.queryByRole('combobox', { name: 'Активная роль' })).not.toBeInTheDocument()
})

it('обрабатывает истёкшую сессию средствами общей авторизации', async () => {
  transport.post.mockRejectedValueOnce({ isAxiosError: true, response: { status: 401, data: { code: 'UNAUTHORIZED' } } })
  const { user } = setup()
  await user.click(await screen.findByRole('button', { name: 'Добавить роль тренера' }))
  await screen.findByRole('heading', { name: 'Войти' })
  expect(readSession()).toBeNull()
})

it('не восстанавливает сессию поздним ответом после выхода', async () => {
  let finish!: (value: { data: User }) => void
  transport.post.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const { user } = setup()
  await user.click(await screen.findByRole('button', { name: 'Добавить роль тренера' }))
  await user.click(screen.getByRole('button', { name: 'Выйти' }))
  await screen.findByRole('heading', { name: 'Войти' })
  await act(async () => finish({ data: withBothRoles() }))
  await waitFor(() => expect(readSession()).toBeNull())
  expect(screen.getByRole('heading', { name: 'Войти' })).toBeInTheDocument()
})
