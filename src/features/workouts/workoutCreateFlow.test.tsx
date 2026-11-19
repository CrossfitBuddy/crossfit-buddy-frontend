import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ExerciseCatalog } from '../exercises/ExerciseCatalog'
import { mockCatalogApi } from '../exercises/mockCatalogApi'
import type { CatalogApi } from '../exercises/catalogApi'
import type { Exercise } from '../exercises/catalog'
import { resetCatalogSearch } from '../exercises/catalogSearch'
import { RoundRoute } from '../exercises/RoundRoute'
import { resetSelection } from '../exercises/selection'
import { WorkoutCreatePage } from '../../pages/WorkoutCreatePage'
import { findCatalogItem, defaultParamsForCatalogItem } from './workoutFormatCatalog'
import { getWorkoutDraft, patchWorkoutDraft, patchWorkoutStage, resetWorkoutDraft } from './workoutDraft'
import { buildOwnWorkoutRequest } from './buildOwnWorkoutRequest'

beforeEach(() => {
  resetWorkoutDraft()
  resetSelection()
  resetCatalogSearch()
})

function renderCreateFlow(path = '/workouts/new', api: CatalogApi = mockCatalogApi) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/workouts/new" element={<WorkoutCreatePage />} />
          <Route path="/exercises" element={<ExerciseCatalog api={api} />} />
          <Route path="/round" element={<RoundRoute />} />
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
  renderCreateFlow()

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
  expect(await screen.findByText(/готовы к отправке/i)).toBeInTheDocument()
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

  renderCreateFlow()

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
  renderCreateFlow('/workouts/new', { ...mockCatalogApi, search: async () => [exercise] })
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
    { exerciseId: exercise.id, repetitions: 8, weightKg: 20 },
    { exerciseId: exercise.id, repetitions: 12, weightKg: 30 },
  ])
})
