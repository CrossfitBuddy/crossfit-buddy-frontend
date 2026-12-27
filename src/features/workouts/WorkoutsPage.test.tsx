import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ownWorkoutFixture } from '../../test/ownWorkoutFixture'
import type { UserRole } from '../../app/auth/types'
import { WorkoutsPage } from './WorkoutsPage'

const { get, remove, auth } = vi.hoisted(() => ({
  get: vi.fn(), remove: vi.fn(),
  auth: { user: { id: 'athlete' }, activeRole: 'ATHLETE' as UserRole, signOut: vi.fn() },
}))
vi.mock('../../api/http', () => ({ api: { get, delete: remove } }))
vi.mock('../../app/auth/useAuth', () => ({
  useAuth: () => auth,
}))

const workout = {
  id: '2dd94fa9-1763-4986-82a5-6752d0a3da96',
  title: 'Fran',
  date: '2026-11-15T13:30:00Z',
  status: 'READY',
  source: 'OWN',
}

function renderWorkouts(path = '/workouts') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/workouts" element={<WorkoutsPage />} />
          <Route path="/workouts/:workoutId" element={<WorkoutsPage />} />
          <Route path="/workouts/:workoutId/edit" element={<h1>Форма редактирования</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  get.mockReset()
  remove.mockReset()
  auth.activeRole = 'ATHLETE'
})

it('фильтрует по статусу тренировки и отдельно показывает выполнение атлета', async () => {
  get.mockImplementation(async (_path, { params }) => ({
    data: { items: params.status === 'READY' ? [{ ...workout, instanceStatus: 'DONE' }] : [], page: 0, totalPages: 1 },
  }))
  const user = userEvent.setup()
  renderWorkouts()
  const filter = screen.getByLabelText('Статус тренировки')
  await user.selectOptions(filter, 'READY')
  const row = await screen.findByRole('link', { name: /Fran/ })
  expect(within(row).getByText('Тренировка · Готова')).toBeInTheDocument()
  expect(within(row).getByText('Моё выполнение · Завершена')).toBeInTheDocument()
  await user.selectOptions(filter, 'COMPLETED')
  await screen.findByText('По заданным условиям ничего не найдено')
  expect(get).toHaveBeenLastCalledWith('/v1/workouts', expect.objectContaining({
    params: expect.objectContaining({ status: 'COMPLETED' }),
  }))
})

it('отправляет поиск и фильтры вместе и сбрасывает страницу при смене условий', async () => {
  get.mockImplementation(async (_path, { params }) => ({
    data: { items: params.q ? [] : [workout], page: params.page, totalPages: params.q ? 0 : 2 },
  }))
  const user = userEvent.setup()
  renderWorkouts()
  await screen.findByRole('heading', { name: 'Fran' })
  await user.click(screen.getByRole('button', { name: 'Дальше' }))
  await screen.findByText('Страница 2')
  await user.selectOptions(screen.getByLabelText('Источник'), 'ASSIGNED')
  await user.selectOptions(screen.getByLabelText('Статус тренировки'), 'READY')
  fireEvent.change(screen.getByLabelText('С даты'), { target: { value: '2026-11-15' } })
  fireEvent.change(screen.getByLabelText('По дату'), { target: { value: '2026-11-17' } })
  await user.type(screen.getByRole('searchbox'), '  Cindy  ')

  await screen.findByText('По заданным условиям ничего не найдено')
  expect(get).toHaveBeenLastCalledWith('/v1/workouts', {
    params: {
      q: 'Cindy', source: 'ASSIGNED', status: 'READY',
      dateFrom: '2026-11-15', dateTo: '2026-11-17', page: 0,
    },
    signal: expect.any(AbortSignal),
  })

  await user.click(screen.getByRole('button', { name: 'Сбросить фильтры' }))
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('/v1/workouts', {
    params: { q: undefined, source: undefined, status: undefined, dateFrom: undefined, dateTo: undefined, page: 0 },
    signal: expect.any(AbortSignal),
  }))
  expect(screen.getByLabelText('С даты')).toHaveValue('')
  expect(screen.getByLabelText('По дату')).toHaveValue('')
  expect(screen.getByRole('searchbox')).toHaveValue('')
})

it('показывает дату проведения в UTC и не скрывает тренировки без даты', async () => {
  get.mockResolvedValue({ data: {
    items: [
      { ...workout, date: '2026-11-16T00:30:00+07:00', createdAt: '2026-11-10T09:00:00Z' },
      { ...workout, id: '729874eb-08b0-4b9d-8fe1-68abb2536558', title: 'Без даты', date: null },
    ],
    page: 0, totalPages: 1,
  } })
  renderWorkouts()
  expect(await screen.findByText(/Дата проведения:/)).toHaveTextContent(/15 нояб\. 2026 г\., 17:30 UTC/)
  expect(screen.getByRole('heading', { name: 'Без даты' })).toBeInTheDocument()
  expect(screen.getByText('Дата проведения не указана')).toBeInTheDocument()
})

it('не отправляет перевёрнутый диапазон, но поддерживает одну границу', async () => {
  get.mockResolvedValue({ data: { items: [workout], page: 0, totalPages: 1 } })
  renderWorkouts()
  await screen.findByRole('heading', { name: 'Fran' })
  fireEvent.change(screen.getByLabelText('По дату'), { target: { value: '2026-11-15' } })
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('/v1/workouts', {
    params: { q: undefined, source: undefined, status: undefined, dateFrom: undefined, dateTo: '2026-11-15', page: 0 },
    signal: expect.any(AbortSignal),
  }))
  const before = get.mock.calls.length
  fireEvent.change(screen.getByLabelText('С даты'), { target: { value: '2026-11-16' } })
  expect(await screen.findByRole('alert')).toHaveTextContent('Начальная дата позже конечной.')
  expect(get).toHaveBeenCalledTimes(before)
})

it('убирает карточки при отказе в доступе к списку', async () => {
  get.mockResolvedValueOnce({ data: { items: [workout], page: 0, totalPages: 1 } })
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 403 } })
  const user = userEvent.setup()
  renderWorkouts()
  await screen.findByRole('heading', { name: 'Fran' })
  await user.selectOptions(screen.getByLabelText('Статус тренировки'), 'CANCELLED')
  expect(await screen.findByRole('alert')).toHaveTextContent('У вас нет доступа к списку тренировок.')
  expect(screen.queryByRole('heading', { name: 'Fran' })).not.toBeInTheDocument()
})

it('передаёт UUID из списка в запрос подробной карточки', async () => {
  get.mockResolvedValueOnce({ data: { items: [workout], page: 0, totalPages: 1 } })
    .mockResolvedValueOnce({ data: {
      id: workout.id, title: workout.title, durationSec: 900,
      complexes: [{ id: 'stage', workoutStage: 'Основной блок', complexFormat: 'For Time', rounds: [] }],
    } })

  const user = userEvent.setup()
  renderWorkouts()
  await user.click(await screen.findByRole('link', { name: /Fran/ }))

  expect(await screen.findByRole('heading', { name: 'Основной блок' })).toBeInTheDocument()
  expect(screen.getByText('15 мин')).toBeInTheDocument()
  expect(get).toHaveBeenLastCalledWith(`/v1/workouts/${workout.id}`, { signal: expect.any(AbortSignal) })
})

it('позволяет открыть карточку напрямую после отказа в доступе к списку', async () => {
  get.mockRejectedValueOnce({ isAxiosError: true, response: { status: 403 } })
    .mockResolvedValueOnce({ data: {
      id: workout.id, title: workout.title, durationSec: 900,
      complexes: [{ id: 'stage', workoutStage: 'WOD', complexFormat: 'FOR_TIME', rounds: [] }],
    } })

  const list = renderWorkouts()
  expect(await screen.findByRole('alert')).toHaveTextContent('У вас нет доступа к списку тренировок.')
  list.unmount()
  renderWorkouts(`/workouts/${workout.id}`)

  expect(await screen.findByRole('heading', { name: 'WOD' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Fran' })).toBeInTheDocument()
  expect(get).toHaveBeenCalledTimes(2)
  expect(get).toHaveBeenLastCalledWith(`/v1/workouts/${workout.id}`, { signal: expect.any(AbortSignal) })
})

it('после удаления возвращает свежий список; повторное открытие удалённой карточки показывает 404', async () => {
  let deleted = false
  get.mockImplementation(async (path) => {
    if (path === '/v1/workouts') return { data: { items: deleted ? [] : [workout], page: 0, totalPages: 1 } }
    if (deleted) throw { isAxiosError: true, response: { status: 404 } }
    return { data: { id: workout.id, title: 'Fran', type: 'OWN', status: 'READY', instanceStatus: 'NEW', complexes: [] } }
  })
  remove.mockImplementation(async () => { deleted = true; return { status: 204 } })
  const user = userEvent.setup()
  const view = renderWorkouts()
  await user.click(await screen.findByRole('link', { name: /Fran/ }))
  await user.click(await screen.findByRole('button', { name: 'Удалить' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Удалить тренировку' }))
  expect(await screen.findByText('Тренировка удалена')).toBeInTheDocument()
  expect(await screen.findByText('Доступные тренировки отсутствуют')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Fran' })).not.toBeInTheDocument()
  expect(remove).toHaveBeenCalledExactlyOnceWith(`/v1/workouts/${workout.id}`, { params: undefined })
  view.unmount()
  renderWorkouts(`/workouts/${workout.id}`)
  expect(await screen.findByText('Тренировка не найдена или недоступна')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Удалить' })).not.toBeInTheDocument()
})


it.each([
  { type: 'OWN', status: 'READY' },
  { type: 'SHARED', status: 'DRAFT' },
  { type: 'SHARED', status: 'READY', actions: { canEdit: true, canDelete: false } },
])('из доступной для правки карточки открывает форму: %j', async (access) => {
  get.mockResolvedValue({ data: { id: workout.id, title: 'Fran', complexes: [], ...access } })
  const user = userEvent.setup()
  renderWorkouts(`/workouts/${workout.id}`)
  await user.click(await screen.findByRole('button', { name: 'Редактировать' }))
  expect(get).toHaveBeenCalledTimes(1)
  expect(await screen.findByRole('heading', { name: 'Форма редактирования' })).toBeInTheDocument()
  expect(remove).not.toHaveBeenCalled()
})

it('тренер открывает редактирование собственной готовой тренировки из карточки', async () => {
  auth.activeRole = 'TRAINER'
  get.mockResolvedValue({ data: { id: workout.id, title: 'Fran', type: 'OWN', status: 'READY', complexes: [] } })
  renderWorkouts(`/workouts/${workout.id}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Редактировать' }))
  expect(await screen.findByRole('heading', { name: 'Форма редактирования' })).toBeInTheDocument()
})

it.each([
  { type: 'OWN', status: 'READY', actions: { canEdit: false } },
  { type: 'OWN', status: 'IN_PROGRESS', actions: { canEdit: true } },
  { type: 'OWN', status: 'COMPLETED', actions: { canEdit: true } },
  { type: 'OWN', status: 'READY', instanceStatus: 'IN_PROGRESS' },
  { type: 'OWN', status: 'READY', instanceStatus: 'DONE' },
  { type: 'ASSIGNED', status: 'READY', actions: { canEdit: true } },
  { type: 'SHARED', status: 'READY', actions: { canEdit: false } },
])('сохраняет ограничения редактирования в роли TRAINER: %j', async access => {
  auth.activeRole = 'TRAINER'
  get.mockResolvedValue({ data: { id: workout.id, title: 'Fran', complexes: [], ...access } })
  renderWorkouts(`/workouts/${workout.id}`)
  await screen.findByRole('heading', { name: 'Fran' })
  expect(screen.queryByRole('button', { name: 'Редактировать' })).not.toBeInTheDocument()
})

it('тренер не видит редактирование чужой общей тренировки после отказа сервера', async () => {
  auth.activeRole = 'TRAINER'
  get.mockResolvedValueOnce({ data: { id: workout.id, title: 'Общая', type: 'SHARED', status: 'READY', complexes: [] } })
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 403 } })
  renderWorkouts(`/workouts/${workout.id}`)
  await screen.findByRole('heading', { name: 'Общая' })
  await waitFor(() => expect(get).toHaveBeenCalledWith(
    `/v1/workouts/${workout.id}/edit`, { signal: expect.any(AbortSignal) },
  ))
  expect(screen.queryByRole('button', { name: 'Редактировать' })).not.toBeInTheDocument()
})

it.each([
  { type: 'OWN', status: 'READY', actions: { canEdit: false } },
  { type: 'OWN', status: 'COMPLETED' },
  { type: 'OWN', status: 'READY', instanceStatus: 'IN_PROGRESS' },
  { type: 'SHARED', status: 'READY', instanceStatus: 'DONE' },
  { type: 'OWN', status: 'READY', instanceStatus: 'DONE', actions: { canEdit: true, canDelete: true } },
  { type: 'SHARED', status: 'READY', actions: { canEdit: false } },
  { type: 'ASSIGNED', actions: { canEdit: true } },
])('скрывает редактирование без разрешения на эту тренировку: %j', async (access) => {
  get.mockResolvedValue({ data: { id: workout.id, title: 'Fran', complexes: [], ...access } })
  renderWorkouts(`/workouts/${workout.id}`)
  await screen.findByRole('heading', { name: 'Fran' })
  expect(screen.queryByRole('button', { name: 'Редактировать' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Удалить' })).not.toBeInTheDocument()
  expect(get).toHaveBeenCalledTimes(1)
})

const sharedCard = { id: workout.id, title: 'Общая', type: 'SHARED', status: 'READY', instanceStatus: 'NEW', complexes: [] }

it('показывает правку владельцу общей тренировки после проверки авторства на сервере', async () => {
  get.mockResolvedValueOnce({ data: sharedCard }).mockResolvedValueOnce({ data: ownWorkoutFixture() })
  renderWorkouts(`/workouts/${workout.id}`)
  expect(await screen.findByRole('button', { name: 'Удалить' })).toBeEnabled()
  await userEvent.click(await screen.findByRole('button', { name: 'Редактировать' }))
  expect(get).toHaveBeenLastCalledWith(`/v1/workouts/${workout.id}/edit`, { signal: expect.any(AbortSignal) })
  expect(get).toHaveBeenCalledTimes(2)
  expect(await screen.findByRole('heading', { name: 'Форма редактирования' })).toBeInTheDocument()
})

it.each([403, 404, 409])('оставляет карточку без кнопки правки после ответа %i от GET /edit', async (status) => {
  get.mockResolvedValueOnce({ data: sharedCard })
    .mockRejectedValueOnce({ isAxiosError: true, response: { status } })
  renderWorkouts(`/workouts/${workout.id}`)
  await screen.findByRole('heading', { name: sharedCard.title })
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('button', { name: 'Редактировать' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Удалить' })).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('не даёт прав при сбое проверки и позволяет повторить запрос', async () => {
  get.mockResolvedValueOnce({ data: sharedCard })
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 503 } })
    .mockResolvedValueOnce({ data: ownWorkoutFixture() })
  renderWorkouts(`/workouts/${workout.id}`)
  const retry = await screen.findByRole('button', { name: /Повторить проверку доступа/ })
  expect(screen.queryByRole('button', { name: 'Редактировать' })).not.toBeInTheDocument()
  await userEvent.click(retry)
  expect(await screen.findByRole('button', { name: 'Редактировать' })).toBeEnabled()
})

it('не отправляет DELETE, если тренировка началась во время подтверждения', async () => {
  const data = { ...sharedCard, type: 'OWN' }
  get.mockResolvedValueOnce({ data }).mockResolvedValueOnce({ data: { ...data, instanceStatus: 'IN_PROGRESS' } })
  const user = userEvent.setup()
  renderWorkouts(`/workouts/${workout.id}`)
  await user.click(await screen.findByRole('button', { name: 'Удалить' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Удалить тренировку' }))
  expect(await screen.findByText('Состояние тренировки изменилось. Удаление недоступно.')).toBeInTheDocument()
  expect(remove).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: 'Редактировать' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Удалить' })).not.toBeInTheDocument()
})

it.each(['до проверки', 'после проверки'])('при смене OWN на SHARED %s проверяет автора и ждёт согласия на удаление для всех', async (when) => {
  const own = { ...sharedCard, type: 'OWN' }
  get.mockResolvedValueOnce({ data: own })
  if (when === 'после проверки') {
    get.mockResolvedValueOnce({ data: own })
    remove.mockRejectedValueOnce({
      isAxiosError: true, response: { status: 409, data: { code: 'SHARED_DELETE_CONFIRM_REQUIRED' } },
    })
  }
  get.mockResolvedValueOnce({ data: sharedCard })
    .mockResolvedValueOnce({ data: ownWorkoutFixture() })
    .mockResolvedValueOnce({ data: sharedCard })
    .mockResolvedValue({ data: { items: [], page: 0, totalPages: 0 } })
  remove.mockResolvedValue({ status: 204 })
  const user = userEvent.setup()
  renderWorkouts(`/workouts/${workout.id}`)
  await user.click(await screen.findByRole('button', { name: 'Удалить' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: 'Удалить тренировку' }))
  const confirm = await dialog.findByRole('button', { name: 'Удалить для всех' })
  await waitFor(() => expect(confirm).toBeEnabled())
  const attempts = when === 'после проверки' ? 1 : 0
  expect(remove).toHaveBeenCalledTimes(attempts)
  if (attempts) expect(remove).toHaveBeenCalledWith(`/v1/workouts/${workout.id}`, { params: undefined })
  await user.click(confirm)
  expect(await screen.findByText('Тренировка удалена')).toBeInTheDocument()
  expect(remove).toHaveBeenCalledTimes(attempts + 1)
  expect(remove).toHaveBeenLastCalledWith(`/v1/workouts/${workout.id}`, { params: { confirmSharedDeletion: true } })
})
