import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { message } from 'antd'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { findCatalogItem, defaultParamsForCatalogItem } from '../features/workouts/workoutFormatCatalog'
import { CreateWorkoutError } from '../features/workouts/createWorkoutTypes'
import { getWorkoutDraft, patchWorkoutDraft, patchWorkoutStage, resetWorkoutDraft } from '../features/workouts/workoutDraft'
import { WOD_STAGE_INDEX } from '../features/workouts/workoutStageParams'
import { WorkoutCreatePage } from './WorkoutCreatePage'

const createOwnWorkout = vi.fn()
const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }))

afterEach(async () => {
  await act(async () => message.destroy())
})

vi.mock('../app/auth/useAuth', () => ({
  useAuth: () => ({ signOut, user: { id: 'a' }, activeRole: 'ATHLETE' }),
}))

beforeEach(() => {
  resetWorkoutDraft()
  createOwnWorkout.mockReset()
  signOut.mockReset()
})

it('блокирует повторную отправку на время запроса', async () => {
  let finish: () => void = () => {}
  createOwnWorkout.mockImplementation(() => new Promise<{ id: string }>((resolve) => {
    finish = () => resolve({ id: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  }))
  const amrap = findCatalogItem('AMRAP')!
  patchWorkoutDraft({ datetime: new Date().toISOString() })
  patchWorkoutStage(WOD_STAGE_INDEX, {
    format: 'AMRAP',
    params: defaultParamsForCatalogItem(amrap),
    round: [{ key: '1', exerciseId: 'burpee', parameters: {} }],
  })

  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <WorkoutCreatePage createApi={{ createOwnWorkout }} />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  const save = screen.getByRole('button', { name: 'Сохранить' })
  await user.click(save)
  expect(save).toBeDisabled()
  expect(screen.getByLabelText('Название')).toBeDisabled()
  expect(screen.getByRole('combobox', { name: 'Формат: WOD' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Изменить раунд' })).toBeDisabled()
  expect(createOwnWorkout).toHaveBeenCalledTimes(1)
  await user.click(save)
  expect(createOwnWorkout).toHaveBeenCalledTimes(1)
  await act(async () => finish())
  expect(await screen.findByText('Тренировка создана')).toBeInTheDocument()
})

it('рисует ошибки полей и не очищает форму', async () => {
  createOwnWorkout.mockRejectedValue(new CreateWorkoutError(400, 'bad', 'VALIDATION_ERROR', [{
    field: 'datetime',
    code: 'INVALID_VALUE',
    message: 'Нужна дата',
  }]))
  const amrap = findCatalogItem('AMRAP')!
  patchWorkoutDraft({ datetime: new Date().toISOString(), name: 'Мой черновик' })
  patchWorkoutStage(WOD_STAGE_INDEX, {
    format: 'AMRAP',
    params: defaultParamsForCatalogItem(amrap),
    round: [{ key: '1', exerciseId: 'burpee', parameters: {} }],
  })

  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <WorkoutCreatePage createApi={{ createOwnWorkout }} />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(await screen.findByText(/Дата и время: Нужна дата/)).toBeInTheDocument()
  expect(screen.getByDisplayValue('Мой черновик')).toBeInTheDocument()
})

it.each(['success', 'unauthorized'])('поздний ответ %s не уводит с другой страницы и не завершает новую сессию', async (outcome) => {
  const user = userEvent.setup()
  let finish: (value: { id: string }) => void = () => {}
  let fail: (error: unknown) => void = () => {}
  createOwnWorkout.mockImplementationOnce(() => new Promise<{ id: string }>((resolve, reject) => {
    finish = resolve
    fail = reject
  }))
  patchWorkoutDraft({ datetime: '2026-12-04T10:00:00+07:00', name: 'Исходный черновик' })
  patchWorkoutStage(WOD_STAGE_INDEX, {
    format: 'AMRAP', params: { duration: 12 },
    round: [{ key: '1', exerciseId: '60fdbba6-0f4a-4dda-9332-f10a5e35ea55', parameters: {} }],
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/workouts/new']}>
        <Link to="/profile">Открыть профиль</Link>
        <Routes>
          <Route path="/workouts/new" element={<WorkoutCreatePage createApi={{ createOwnWorkout }} />} />
          <Route path="/profile" element={<h1>Профиль</h1>} />
          <Route path="/workouts/:id" element={<h1>Карточка созданной тренировки</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  expect(screen.getByRole('heading', { name: 'Профиль' })).toBeInTheDocument()
  resetWorkoutDraft()
  patchWorkoutDraft({ name: 'Новый черновик' })
  await act(async () => {
    if (outcome === 'success') finish({ id: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
    else fail(new CreateWorkoutError(401, 'Сессия истекла'))
  })
  expect(screen.getByRole('heading', { name: 'Профиль' })).toBeInTheDocument()
  expect(signOut).not.toHaveBeenCalled()
  expect(getWorkoutDraft().name).toBe('Новый черновик')
})

function BackButton() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>Назад</button>
}

it.each(['success', 'failure'])('возврат в форму во время POST сохраняет блокировку до ответа %s', async (outcome) => {
  let finish!: () => void
  createOwnWorkout.mockImplementationOnce(() => new Promise((resolve, reject) => {
    finish = () => outcome === 'success' ? resolve({ id: 'created' }) : reject(new Error('Ошибка сети'))
  }))
  patchWorkoutDraft({ datetime: new Date().toISOString(), name: 'Моя тренировка' })
  patchWorkoutStage(WOD_STAGE_INDEX, {
    format: 'AMRAP', params: { duration: 12 },
    round: [{ key: '1', exerciseId: '60fdbba6-0f4a-4dda-9332-f10a5e35ea55', parameters: {} }],
  })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/workouts/new']}>
        <Link to="/profile">Профиль</Link>
        <Routes>
          <Route path="/workouts/new" element={<WorkoutCreatePage createApi={{ createOwnWorkout }} />} />
          <Route path="/profile" element={<BackButton />} />
          <Route path="/workouts/:id" element={<h1>Карточка</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  await user.click(screen.getByRole('link', { name: 'Профиль' }))
  await user.click(screen.getByRole('button', { name: 'Назад' }))
  const save = screen.getByRole('button', { name: /Сохранить/ })
  expect(save).toBeDisabled()
  await user.click(save)
  expect(createOwnWorkout).toHaveBeenCalledTimes(1)
  await act(async () => finish())
  if (outcome === 'success') {
    expect(await screen.findByRole('heading', { name: 'Карточка' })).toBeInTheDocument()
  } else {
    expect(save).toBeEnabled()
    expect(screen.getByDisplayValue('Моя тренировка')).toBeInTheDocument()
  }
})
