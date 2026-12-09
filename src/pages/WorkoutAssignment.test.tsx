import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { message } from 'antd'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import type { UserRole } from '../app/auth/types'
import { fetchActiveSubscribers } from '../features/subscriptions/subscriptionsApi'
import { CreateWorkoutError } from '../features/workouts/createWorkoutTypes'
import { buildOwnWorkoutRequest } from '../features/workouts/buildOwnWorkoutRequest'
import { getWorkoutDraft, patchWorkoutDraft, patchWorkoutStage, resetWorkoutDraft } from '../features/workouts/workoutDraft'
import { ExerciseCatalog } from '../features/exercises/ExerciseCatalog'
import { mockCatalogApi } from '../features/exercises/mockCatalogApi'
import { RoundRoute } from '../features/exercises/RoundRoute'
import { resetSelection } from '../features/exercises/selection'
import { WorkoutCreatePage } from './WorkoutCreatePage'

const { auth } = vi.hoisted(() => ({ auth: { user: { id: 'trainer' }, activeRole: 'TRAINER' as UserRole, signOut: vi.fn() } }))
vi.mock('../app/auth/useAuth', () => ({ useAuth: () => auth }))
vi.mock('../features/subscriptions/subscriptionsApi', () => ({ fetchActiveSubscribers: vi.fn() }))
vi.mock('antd', async importOriginal => ({ ...await importOriginal<typeof import('antd')>(), message: { success: vi.fn(), error: vi.fn() } }))
const createOwnWorkout = vi.fn()
const athletes = [
  { id: '883d7e98-ea5f-45a1-b3aa-555134764321', name: 'Атлет Первый' },
  { id: '883d7e98-ea5f-45a1-b3aa-555134764322', name: 'Атлет Второй' },
]
const exerciseId = '60fdbba6-0f4a-4dda-9332-f10a5e35ea55'

beforeEach(() => {
  resetWorkoutDraft(); resetSelection(); vi.clearAllMocks(); auth.activeRole = 'TRAINER'
  vi.mocked(fetchActiveSubscribers).mockReset().mockResolvedValue(athletes)
  createOwnWorkout.mockReset().mockResolvedValue({ id: 'created' })
  patchWorkoutDraft({ name: 'Моя тренировка', description: 'Не потерять', datetime: '2026-12-10T10:00:00+07:00' })
  patchWorkoutStage(2, { format: 'AMRAP', params: { duration: 12 }, round: [
    { key: '1', exerciseId, parameters: { repetitions: 8 } },
    { key: '2', exerciseId, parameters: { repetitions: 12 } },
  ] })
})
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['workouts', 'trainer', 'TRAINER'], [])
  const element = <QueryClientProvider client={client}><MemoryRouter initialEntries={['/workouts/new']}><Routes>
    <Route path="/workouts/new" element={<WorkoutCreatePage createApi={{ createOwnWorkout }} />} />
    <Route path="/exercises" element={<ExerciseCatalog api={mockCatalogApi} />} />
    <Route path="/round" element={<RoundRoute />} />
    <Route path="/workouts/:id" element={<h1>Карточка</h1>} />
  </Routes></MemoryRouter></QueryClientProvider>
  return { ...render(element), element, client, user: userEvent.setup() }
}

it('назначает двум атлетам по их ID, сохраняя порядок и повторы упражнений', async () => {
  const { user, client } = setup()
  await user.click(await screen.findByRole('checkbox', { name: athletes[0].name }))
  await user.click(screen.getByRole('checkbox', { name: athletes[1].name }))
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByRole('heading', { name: 'Карточка' })
  expect(createOwnWorkout.mock.calls[0][0]).toMatchObject({ athleteIds: athletes.map(athlete => athlete.id), name: 'Моя тренировка',
    stages: [{ rounds: [{ exercises: [{ exerciseId, repetitions: 8 }, { exerciseId, repetitions: 12 }] }] }],
  })
  expect(message.success).toHaveBeenCalledWith('Тренировка назначена')
  expect(client.getQueryState(['workouts', 'trainer', 'TRAINER'])?.isInvalidated).toBe(true)
  expect(getWorkoutDraft().assignees).toEqual([])
})

it('сохраняет собственную тренировку тренера с пустым выбором и пустым списком подписчиков', async () => {
  vi.mocked(fetchActiveSubscribers).mockResolvedValue([])
  const { user } = setup()
  await screen.findByText('Активных подписчиков пока нет. Можно сохранить тренировку для себя.')
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByRole('heading', { name: 'Карточка' })
  expect(createOwnWorkout.mock.calls[0][0].athleteIds).toEqual([])
  expect(message.success).toHaveBeenCalledWith('Тренировка создана')
})

it('после отказа подписки сохраняет форму и выбор, обновляет список и повторяет запрос после исправления', async () => {
  createOwnWorkout.mockRejectedValueOnce(new CreateWorkoutError(409, 'server text', 'SUBSCRIPTION_NOT_ACTIVE'))
  const { user } = setup()
  await user.click(await screen.findByRole('checkbox', { name: athletes[0].name }))
  await user.click(screen.getByRole('checkbox', { name: athletes[1].name }))
  vi.mocked(fetchActiveSubscribers).mockResolvedValue([athletes[1]])
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  const inactive = await screen.findByRole('checkbox', { name: 'Атлет Первый (подписка неактивна)' })
  expect(inactive).toBeChecked()
  expect(screen.getByDisplayValue('Моя тренировка')).toBeInTheDocument()
  expect(getWorkoutDraft().stages[2].round.map(item => item.parameters.repetitions)).toEqual([8, 12])
  expect(getWorkoutDraft().assignees.map(athlete => athlete.id)).toEqual(athletes.map(athlete => athlete.id))
  expect(screen.getByText('Не удалось назначить тренировку')).toBeInTheDocument()
  expect(screen.queryByText('server text')).not.toBeInTheDocument()
  expect(message.success).not.toHaveBeenCalled()
  await user.click(inactive)
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByRole('heading', { name: 'Карточка' })
  expect(createOwnWorkout.mock.calls[1][0]).toMatchObject({ athleteIds: [athletes[1].id], name: 'Моя тренировка' })
})

it('ошибка загрузки не удаляет выбранного атлета, повторная загрузка работает', async () => {
  patchWorkoutDraft({ assignees: [athletes[0]] })
  vi.mocked(fetchActiveSubscribers).mockRejectedValueOnce(new Error('network'))
  const { user } = setup()
  await screen.findByText('Не удалось загрузить подписчиков. Ваш выбор сохранён.')
  expect(screen.getByRole('checkbox', { name: athletes[0].name })).toBeChecked()
  expect(screen.queryByText(athletes[0].id)).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Повторить загрузку подписчиков' }))
  expect(await screen.findByRole('checkbox', { name: athletes[1].name })).not.toBeChecked()
  expect(screen.getByRole('checkbox', { name: athletes[0].name })).toBeChecked()
})

it('на время сохранения блокирует выбор и повторную отправку', async () => {
  let finish!: (value: { id: string }) => void
  createOwnWorkout.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const { user } = setup()
  await user.click(await screen.findByRole('checkbox', { name: athletes[0].name }))
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(screen.getByRole('checkbox', { name: athletes[0].name })).toBeDisabled()
  expect(screen.getByLabelText('Название')).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Изменить раунд' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(createOwnWorkout).toHaveBeenCalledTimes(1)
  await act(async () => finish({ id: 'created' }))
  await screen.findByRole('heading', { name: 'Карточка' })
})

it('после смены роли не переносит назначение в запрос атлета', async () => {
  const view = setup()
  await view.user.click(await screen.findByRole('checkbox', { name: athletes[0].name }))
  auth.activeRole = 'ATHLETE'
  view.rerender(<QueryClientProvider client={view.client}><MemoryRouter><WorkoutCreatePage createApi={{ createOwnWorkout }} /></MemoryRouter></QueryClientProvider>)
  await waitFor(() => expect(getWorkoutDraft().assignees).toEqual([]))
  expect(screen.queryByText('Назначить атлетам')).not.toBeInTheDocument()
  expect(buildOwnWorkoutRequest(getWorkoutDraft(), 'ATHLETE')).not.toHaveProperty('athleteIds')
  expect(getWorkoutDraft().name).toBe('Моя тренировка')
})

it('переход в каталог и раунд сохраняет выбор атлетов и остальные поля', async () => {
  patchWorkoutStage(2, { round: getWorkoutDraft().stages[2].round.map(item => ({ ...item, exercise: {
    id: exerciseId, name: 'Приседания', category: 'Силовые', equipment: '', description: '',
    parameters: [{ id: 'repetitions', metricCode: 'repetitions', name: 'Повторения', valueType: 'INTEGER', unit: 'раз' }],
  } })) })
  const { user } = setup()
  await user.click(await screen.findByRole('checkbox', { name: athletes[0].name }))
  await user.click(screen.getByRole('button', { name: 'Изменить раунд' }))
  await user.click(await screen.findByRole('button', { name: 'Готово' }))
  await user.click(await screen.findByRole('button', { name: 'Готово' }))
  expect(await screen.findByRole('checkbox', { name: athletes[0].name })).toBeChecked()
  expect(screen.getByDisplayValue('Моя тренировка')).toBeInTheDocument()
  expect(getWorkoutDraft().stages[2].params).toEqual({ duration: 12 })
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByRole('heading', { name: 'Карточка' })
  expect(createOwnWorkout.mock.calls[0][0]).toMatchObject({ athleteIds: [athletes[0].id], description: 'Не потерять' })
})

it('истёкшая сессия при загрузке подписчиков вызывает существующий выход', async () => {
  vi.mocked(fetchActiveSubscribers).mockRejectedValue({ isAxiosError: true, response: { status: 401 } })
  setup()
  await waitFor(() => expect(auth.signOut).toHaveBeenCalledOnce())
})
