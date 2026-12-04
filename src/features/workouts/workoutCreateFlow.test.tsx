import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { WorkoutsPage } from './WorkoutsPage'
import type { CatalogApi } from '../exercises/catalogApi'
import type { Exercise } from '../exercises/catalog'
import { buildOwnWorkoutRequest } from './buildOwnWorkoutRequest'
import { ExerciseCatalog } from '../exercises/ExerciseCatalog'
import { mockCatalogApi } from '../exercises/mockCatalogApi'
import { resetCatalogSearch } from '../exercises/catalogSearch'
import { RoundRoute } from '../exercises/RoundRoute'
import { resetSelection } from '../exercises/selection'
import { WorkoutCreatePage } from '../../pages/WorkoutCreatePage'
import { findCatalogItem, defaultParamsForCatalogItem } from './workoutFormatCatalog'
import { getWorkoutDraft, patchWorkoutDraft, patchWorkoutStage, resetWorkoutDraft } from './workoutDraft'
import type { CreateOwnWorkoutApi } from './createOwnWorkoutApi'

const createOwnWorkout = vi.fn<CreateOwnWorkoutApi['createOwnWorkout']>()
const workoutId = '3fa85f64-5717-4562-b3fc-2c963f66afa6'

vi.mock('../../app/auth/useAuth', () => ({
  useAuth: () => ({ signOut: vi.fn(), user: { id: 'athlete' }, activeRole: 'ATHLETE' }),
}))
vi.mock('../../api/http', () => ({ api: { get: vi.fn() } }))

beforeEach(() => {
  resetWorkoutDraft()
  resetSelection()
  resetCatalogSearch()
  createOwnWorkout.mockReset()
  createOwnWorkout.mockResolvedValue({ id: workoutId })
})

async function renderCreateFlow(path = '/workouts/new', catalogApi: CatalogApi = mockCatalogApi) {
  const { api } = await import('../../api/http')
  vi.mocked(api.get).mockResolvedValue({ data: { id: workoutId, title: 'Тест плана', complexes: [] } })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/workouts/new" element={<WorkoutCreatePage createApi={{ createOwnWorkout }} />} />
          <Route path="/exercises" element={<ExerciseCatalog api={catalogApi} />} />
          <Route path="/round" element={<RoundRoute />} />
          <Route path="/workouts/:workoutId" element={<WorkoutsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function selectFormat(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }))
  const items = await screen.findAllByTitle(option)
  await user.click(items[items.length - 1])
}

it('сквозной: WOD AMRAP → раунд → возврат → Сохранить активна', async () => {
  const user = userEvent.setup()
  await renderCreateFlow()

  await user.type(screen.getByLabelText('Название'), 'Тест плана')
  await selectFormat(user, 'Формат: WOD', 'AMRAP')

  const wod = screen.getByRole('region', { name: /WOD/i })
  await user.click(within(wod).getByRole('button', { name: 'Собрать раунд' }))

  await user.click(screen.getByRole('button', { name: 'Выбрать Берпи' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))

  expect(screen.getByRole('heading', { name: 'Раунд' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Готово' }))

  expect(screen.getByRole('heading', { name: 'Новая тренировка' })).toBeInTheDocument()
  expect(screen.getByDisplayValue('Тест плана')).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: /WOD/i })).getByText('Берпи')).toBeInTheDocument()

  const save = screen.getByRole('button', { name: 'Сохранить' })
  expect(save).toBeEnabled()
  await user.click(save)
  expect(await screen.findByText(/тренировка создана/i)).toBeInTheDocument()
  expect(createOwnWorkout).toHaveBeenCalledTimes(1)
  expect(await screen.findByRole('heading', { name: 'Тест плана' })).toBeInTheDocument()
})

it('показывает ошибки полей с бэка без сброса черновика', async () => {
  const user = userEvent.setup()
  const { CreateWorkoutError } = await import('./createWorkoutTypes')
  createOwnWorkout.mockRejectedValueOnce(new CreateWorkoutError(400, 'Некорректные данные', 'VALIDATION_ERROR', [{
    field: 'stages[0].timeLimitSeconds',
    code: 'REQUIRED_PARAMETER',
    message: 'Нужна длительность',
  }]))
  await renderCreateFlow()

  await selectFormat(user, 'Формат: WOD', 'AMRAP')
  const wod = screen.getByRole('region', { name: /WOD/i })
  await user.click(within(wod).getByRole('button', { name: 'Собрать раунд' }))
  await user.click(screen.getByRole('button', { name: 'Выбрать Берпи' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))

  await user.type(screen.getByLabelText('Название'), 'Сохранить после ошибки')
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(await screen.findByText(/WOD: длительность/i)).toBeInTheDocument()
  expect(screen.getByDisplayValue('Сохранить после ошибки')).toBeInTheDocument()
})

it('не добавляет пустой раунд при возврате из каталога без подтверждения', async () => {
  const user = userEvent.setup()
  patchWorkoutStage(2, {
    format: 'AMRAP', params: { duration: 12 },
    round: [{ key: '1', exerciseId: 'burpee', parameters: {} }], roundRepeatCount: 3,
  })
  await renderCreateFlow()
  await user.click(screen.getByRole('button', { name: 'Добавить раунд' }))
  await user.click(await screen.findByRole('button', { name: 'К форме' }))
  expect(screen.queryByText('Раунд 2')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Сохранить' })).toBeEnabled()
  expect(buildOwnWorkoutRequest(getWorkoutDraft())?.stages[0].rounds).toEqual([
    { repeatCount: 3, exercises: [{ exerciseId: 'burpee', metricValues: [], equipmentValues: [] }] },
  ])
})

it('возврат из раунда не сбрасывает другой этап', async () => {
  const user = userEvent.setup()
  const amrap = findCatalogItem('AMRAP')!
  patchWorkoutDraft({ datetime: new Date().toISOString(), name: 'Сохранить разминку' })
  patchWorkoutStage(0, {
    format: 'AMRAP',
    params: defaultParamsForCatalogItem(amrap),
    round: [{ key: 'w', exerciseId: 'plank', parameters: {} }],
  })

  await renderCreateFlow()

  expect(screen.getByText('Планка')).toBeInTheDocument()

  await selectFormat(user, 'Формат: WOD', 'AMRAP')
  await user.click(within(screen.getByRole('region', { name: /WOD/i })).getByRole('button', { name: 'Собрать раунд' }))
  await user.click(screen.getByRole('button', { name: 'Выбрать Берпи' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))

  expect(within(screen.getByRole('region', { name: 'Разминка' })).getByText('Планка')).toBeInTheDocument()
  expect(getWorkoutDraft().stages[0].round[0].exerciseId).toBe('plank')
})
it('возвращает в форму два вхождения упражнения API с названиями и разными параметрами в DTO', async () => {
  const user = userEvent.setup()
  const exercise: Exercise = {
    id: '60fdbba6-0f4a-4dda-9332-f10a5e35ea55', name: 'Упражнение из API',
    category: 'Силовые', equipment: '', description: '',
    parameters: [
      { id: '919022a0-ff7c-4136-b881-fa08706df7b5', name: 'Повторения', metricCode: 'repetitions', valueType: 'INTEGER', unit: 'раз' },
      { id: 'f856aa4f-7b4f-4c81-886e-e825a301a3ad', name: 'Вес', metricCode: 'weightKg', valueType: 'DECIMAL', unit: 'кг' },
    ],
  }
  await renderCreateFlow('/workouts/new', { ...mockCatalogApi, search: async () => [exercise] })
  await selectFormat(user, 'Формат: WOD', 'AMRAP')
  await user.click(within(screen.getByRole('region', { name: /WOD/i })).getByRole('button', { name: 'Собрать раунд' }))
  await user.click(await screen.findByRole('button', { name: 'Выбрать Упражнение из API' }))
  await user.click(screen.getByRole('button', { name: 'Выбрать Упражнение из API' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))

  for (const [position, repetitions, weight] of [[1, '8', '20'], [2, '12', '30']] as const) {
    await user.click(screen.getByRole('button', { name: `Настроить ${position} Упражнение из API` }))
    const settings = within(screen.getByRole('dialog', { name: exercise.name }))
    await user.type(settings.getByRole('spinbutton', { name: 'Повторения, раз' }), repetitions)
    await user.type(settings.getByRole('spinbutton', { name: 'Вес, кг' }), weight)
    await user.click(settings.getByRole('button', { name: 'Закрыть' }))
  }
  await user.click(screen.getByRole('button', { name: 'Готово' }))

  const wod = within(screen.getByRole('region', { name: /WOD/i }))
  expect(wod.getAllByText(exercise.name)).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Сохранить' })).toBeEnabled()
  expect(buildOwnWorkoutRequest(getWorkoutDraft())?.stages[0].rounds[0].exercises).toEqual([
    { exerciseId: exercise.id, repetitions: 8, equipmentValues: [], metricValues: [{ metricId: 'f856aa4f-7b4f-4c81-886e-e825a301a3ad', value: 20 }] },
    { exerciseId: exercise.id, repetitions: 12, equipmentValues: [], metricValues: [{ metricId: 'f856aa4f-7b4f-4c81-886e-e825a301a3ad', value: 30 }] },
  ])
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(createOwnWorkout).toHaveBeenCalledWith(expect.objectContaining({
    stages: [expect.objectContaining({ rounds: [{ repeatCount: 1, exercises: [
      { exerciseId: exercise.id, repetitions: 8, equipmentValues: [], metricValues: [{ metricId: 'f856aa4f-7b4f-4c81-886e-e825a301a3ad', value: 20 }] },
      { exerciseId: exercise.id, repetitions: 12, equipmentValues: [], metricValues: [{ metricId: 'f856aa4f-7b4f-4c81-886e-e825a301a3ad', value: 30 }] },
    ] }] })],
  }))
  expect(await screen.findByRole('heading', { name: 'Тест плана' })).toBeInTheDocument()
})


it('добавляет второй раунд через общий редактор и отправляет оба раунда раздельно', async () => {
  const user = userEvent.setup()
  await renderCreateFlow()
  await selectFormat(user, 'Формат: WOD', 'AMRAP')
  await user.click(within(screen.getByRole('region', { name: /WOD/ })).getByRole('button', { name: 'Собрать раунд' }))
  await user.click(await screen.findByRole('button', { name: 'Выбрать Берпи' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await user.click(within(screen.getByRole('region', { name: /WOD/ })).getByRole('button', { name: 'Добавить раунд' }))
  await user.click(await screen.findByRole('button', { name: 'Выбрать Приседания' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  const wod = within(screen.getByRole('region', { name: /WOD/ }))
  expect(wod.getByText('Берпи')).toBeInTheDocument()
  expect(wod.getByText('Приседания')).toBeInTheDocument()
  const repeats = wod.getByRole('spinbutton', { name: 'Повторений раунда 2' })
  await user.clear(repeats)
  await user.type(repeats, '3')
  await user.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByRole('heading', { name: 'Тест плана' })
  expect(createOwnWorkout.mock.calls[0][0].stages[0].rounds).toEqual([
    { repeatCount: 1, exercises: [{ exerciseId: 'burpee', equipmentValues: [], metricValues: [] }] },
    { repeatCount: 3, exercises: [{ exerciseId: 'squat', equipmentValues: [], metricValues: [] }] },
  ])
})
