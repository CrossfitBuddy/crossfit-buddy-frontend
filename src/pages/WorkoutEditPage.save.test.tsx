import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { message } from 'antd'
import { beforeEach, expect, it, vi } from 'vitest'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { ownWorkoutFixture, ownWorkoutId, workoutExerciseId, workoutOwnerId, workoutMetricIds } from '../test/ownWorkoutFixture'
import { equipmentDefinitions, kettlebellId, kettlebellSelection } from '../test/equipmentFixture'
import { restoreEquipmentValues } from '../features/exercises/equipmentValues'
import { RoundRoute } from '../features/exercises/RoundRoute'
import { ExerciseCatalog } from '../features/exercises/ExerciseCatalog'
import { mockCatalogApi } from '../features/exercises/mockCatalogApi'
import { resetSelection } from '../features/exercises/selection'
import { CreateWorkoutError } from '../features/workouts/createWorkoutTypes'
import { mapWorkoutEditResponseToDraft } from '../features/workouts/ownWorkoutResponse'
import { activateWorkoutDraft, getWorkoutDraft, getWorkoutDraftSource, hasWorkoutDraft, patchWorkoutDraft, replaceWorkoutDraft, resetWorkoutDraft, type WorkoutDraft } from '../features/workouts/workoutDraft'
import { WorkoutCreatePage } from './WorkoutCreatePage'
import { WorkoutEditPage } from './WorkoutEditPage'
import { equipmentApi } from '../features/exercises/equipmentApi'
import type { UserRole } from '../app/auth/types'
vi.mock('../features/exercises/equipmentApi', async importOriginal => ({
  ...await importOriginal<typeof import('../features/exercises/equipmentApi')>(), equipmentApi: { getForExercise: vi.fn() },
}))

const fetchOwnWorkout = vi.fn<(id: string) => Promise<WorkoutDraft>>()
const updateOwnWorkout = vi.fn()
const { signOut, auth } = vi.hoisted(() => ({
  signOut: vi.fn(), auth: { activeRole: 'ATHLETE' as UserRole },
}))
vi.mock('antd', async (importOriginal) => ({
  ...await importOriginal<typeof import('antd')>(),
  message: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('../app/auth/useAuth', () => ({
  useAuth: () => ({ signOut, user: { id: '1c2a36f8-07dc-49fc-bc9f-b450537f4453' }, activeRole: auth.activeRole }),
}))

function draft(name = 'Из API') {
  const value = mapWorkoutEditResponseToDraft({ ...ownWorkoutFixture(), name })
  for (const stage of value.stages) {
    stage.round = stage.round.map((item) => ({ ...item, exercise: {
      id: workoutExerciseId, name: 'Упражнение из API', category: 'Силовые', equipment: '', description: '',
      parameters: [
        { id: 'repetitions', metricCode: 'repetitions', name: 'Повторения', valueType: 'INTEGER', unit: 'раз' },
        { id: workoutMetricIds.weightKg, metricCode: 'weightKg', name: 'Вес', valueType: 'DECIMAL', unit: 'кг' },
        { id: workoutMetricIds.durationSeconds, metricCode: 'durationSeconds', name: 'Время', valueType: 'INTEGER', unit: 'сек' },
        { id: workoutMetricIds.heightCm, metricCode: 'heightCm', name: 'Высота', valueType: 'INTEGER', unit: 'см' },
      ],
    } }))
  }
  return value
}

beforeEach(() => {
  auth.activeRole = 'ATHLETE'
  resetWorkoutDraft()
  resetSelection()
  fetchOwnWorkout.mockReset().mockResolvedValue(draft())
  updateOwnWorkout.mockReset().mockResolvedValue({ id: ownWorkoutId })
  vi.mocked(message.error).mockClear()
  signOut.mockReset()
  vi.mocked(equipmentApi.getForExercise).mockReset().mockResolvedValue(equipmentDefinitions)
})

function renderEdit(client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })) {
  const cardKey = ['workout-card', `${workoutOwnerId}:${auth.activeRole}`, ownWorkoutId]
  const listKey = ['workouts', workoutOwnerId, auth.activeRole]
  client.setQueryData(cardKey, { title: 'Старая карточка' })
  client.setQueryData(listKey, { items: [] })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/workouts/${ownWorkoutId}/edit`]}>
        <Link to="/profile">Открыть профиль</Link>
        <Link to="/workouts/new">Новая тренировка</Link>
        <Link to={`/workouts/${ownWorkoutId}/edit`}>Правка</Link>
        <Routes>
          <Route path="/workouts/:workoutId/edit" element={<WorkoutEditPage fetchApi={{ fetchOwnWorkout }} updateApi={{ updateOwnWorkout }} />} />
          <Route path="/exercises" element={<ExerciseCatalog api={mockCatalogApi} />} />
          <Route path="/round" element={<RoundRoute />} />
          <Route path="/workouts/new" element={<WorkoutCreatePage />} />
          <Route path="/workouts/:workoutId" element={<p>Карточка</p>} />
          <Route path="/profile" element={<h1>Профиль</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { client, cardKey, listKey }
}

it.each(['ATHLETE', 'TRAINER'] as const)('после сохранения в другой роли обновляет черновик %s', async initialRole => {
  auth.activeRole = initialRole
  let serverName = 'Из API'
  fetchOwnWorkout.mockImplementation(async () => draft(serverName))
  updateOwnWorkout.mockImplementation(async (_id, request) => {
    serverName = request.name
    return { id: ownWorkoutId }
  })
  const user = userEvent.setup()
  const { client } = renderEdit()
  await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  auth.activeRole = initialRole === 'ATHLETE' ? 'TRAINER' : 'ATHLETE'
  await user.click(screen.getByRole('link', { name: 'Правка' }))
  const title = await screen.findByDisplayValue('Из API')
  await user.clear(title)
  await user.type(title, 'После смены роли')
  const otherCard = ['workout-card', `${workoutOwnerId}:${initialRole}`, ownWorkoutId]
  client.setQueryData(otherCard, { title: 'Старая карточка' })
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Карточка')
  expect(client.getQueryState(otherCard)?.isInvalidated).toBe(true)
  auth.activeRole = initialRole
  await user.click(screen.getByRole('link', { name: 'Правка' }))
  expect(await screen.findByDisplayValue('После смены роли')).toBeInTheDocument()
  expect(screen.queryByDisplayValue('Из API')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Карточка')
  expect(updateOwnWorkout).toHaveBeenLastCalledWith(ownWorkoutId, expect.objectContaining({ name: 'После смены роли' }))
})

it('после ошибки PUT сохраняет черновики обеих ролей', async () => {
  const user = userEvent.setup()
  renderEdit()
  const title = await screen.findByDisplayValue('Из API')
  await user.clear(title)
  await user.type(title, 'Черновик атлета')
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  auth.activeRole = 'TRAINER'
  await user.click(screen.getByRole('link', { name: 'Правка' }))
  await screen.findByDisplayValue('Из API')
  updateOwnWorkout.mockRejectedValueOnce(new Error('Ошибка сети'))
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await waitFor(() => expect(message.error).toHaveBeenCalled())
  expect(hasWorkoutDraft(`${workoutOwnerId}:TRAINER:${ownWorkoutId}`)).toBe(true)
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  auth.activeRole = 'ATHLETE'
  await user.click(screen.getByRole('link', { name: 'Правка' }))
  expect(await screen.findByDisplayValue('Черновик атлета')).toBeInTheDocument()
  expect(fetchOwnWorkout).toHaveBeenCalledTimes(2)
})

it('после сохранения сохраняет черновики другой тренировки, пользователя и создания', async () => {
  const sources = [`${workoutOwnerId}:ATHLETE:other-workout`, `other-user:TRAINER:${ownWorkoutId}`]
  for (const source of sources) replaceWorkoutDraft(draft(source), source)
  replaceWorkoutDraft(draft('Новая тренировка'))
  renderEdit()
  await screen.findByDisplayValue('Из API')
  await userEvent.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Карточка')
  expect(getWorkoutDraft().name).toBe('Новая тренировка')
  for (const source of sources) {
    expect(hasWorkoutDraft(source)).toBe(true)
    act(() => activateWorkoutDraft(source))
    expect(getWorkoutDraft().name).toBe(source)
  }
})

it('позднее сохранение в другой роли обновляет уже открытую форму без возврата на карточку', async () => {
  let serverName = 'Из API'
  let finish: (value: { id: string }) => void = () => {}
  fetchOwnWorkout.mockImplementation(async () => draft(serverName))
  updateOwnWorkout.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  auth.activeRole = 'TRAINER'
  const user = userEvent.setup()
  renderEdit()
  const title = await screen.findByDisplayValue('Из API')
  await user.clear(title)
  await user.type(title, 'Сохранено тренером')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  auth.activeRole = 'ATHLETE'
  await user.click(screen.getByRole('link', { name: 'Правка' }))
  await screen.findByDisplayValue('Из API')
  serverName = 'Сохранено тренером'
  await act(async () => finish({ id: ownWorkoutId }))
  expect(await screen.findByDisplayValue('Сохранено тренером')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Редактирование' })).toBeInTheDocument()
  expect(screen.queryByText('Карточка')).not.toBeInTheDocument()
})

it.each(['ATHLETE', 'TRAINER'] as const)('поздний PUT не стирает новые правки в роли %s', async role => {
  let serverName = 'Из API'
  let finish: (value: { id: string }) => void = () => {}
  fetchOwnWorkout.mockImplementation(async () => draft(serverName))
  updateOwnWorkout.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  auth.activeRole = role === 'ATHLETE' ? 'TRAINER' : 'ATHLETE'
  const user = userEvent.setup()
  renderEdit()
  const title = await screen.findByDisplayValue('Из API')
  await user.clear(title)
  await user.type(title, 'Первое сохранение')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  auth.activeRole = role
  await user.click(screen.getByRole('link', { name: 'Правка' }))
  const freshTitle = await screen.findByDisplayValue('Из API')
  await user.clear(freshTitle)
  await user.type(freshTitle, 'Новые несохранённые правки')
  serverName = 'Первое сохранение'
  await act(async () => finish({ id: ownWorkoutId }))
  expect(screen.getByDisplayValue('Новые несохранённые правки')).toBeInTheDocument()
  expect(getWorkoutDraft().name).toBe('Новые несохранённые правки')
  expect(getWorkoutDraftSource()).toBe(`${workoutOwnerId}:${role}:${ownWorkoutId}`)
  expect(screen.getByRole('heading', { name: 'Редактирование' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Карточка')
  expect(updateOwnWorkout).toHaveBeenLastCalledWith(ownWorkoutId, expect.objectContaining({ name: 'Новые несохранённые правки' }))
})

it('поздний PUT сохраняет новые параметры раунда в другой роли', async () => {
  let finish: (value: { id: string }) => void = () => {}
  updateOwnWorkout.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  auth.activeRole = 'TRAINER'
  const user = userEvent.setup()
  renderEdit()
  await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  auth.activeRole = 'ATHLETE'
  await user.click(screen.getByRole('link', { name: 'Правка' }))
  await screen.findByDisplayValue('Из API')
  const count = screen.getByLabelText('Повторений раунда 1')
  await user.clear(count)
  await user.type(count, '7')
  await act(async () => finish({ id: ownWorkoutId }))
  expect(screen.getByLabelText('Повторений раунда 1')).toHaveValue('7')
  expect(getWorkoutDraft().stages[2].roundRepeatCount).toBe(7)
})

it('поздний PUT не сбрасывает открытый редактор раунда другой роли', async () => {
  let finish: (value: { id: string }) => void = () => {}
  updateOwnWorkout.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  auth.activeRole = 'TRAINER'
  const user = userEvent.setup()
  renderEdit()
  await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  auth.activeRole = 'ATHLETE'
  await user.click(screen.getByRole('link', { name: 'Правка' }))
  await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('button', { name: 'Изменить раунд' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await user.click(screen.getByRole('button', { name: 'Настроить 1 Упражнение из API' }))
  const settings = within(screen.getByRole('dialog', { name: 'Упражнение из API' }))
  const repetitions = settings.getByRole('spinbutton', { name: 'Повторения, раз' })
  await user.clear(repetitions)
  await user.type(repetitions, '32')
  await user.click(settings.getByRole('button', { name: 'Закрыть' }))
  await act(async () => finish({ id: ownWorkoutId }))
  expect(screen.getByRole('heading', { name: 'Раунд' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await screen.findByRole('heading', { name: 'Редактирование' })
  expect(getWorkoutDraft().stages[2].round[0].parameters.repetitions).toBe(32)
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Карточка')
  expect(updateOwnWorkout.mock.calls[1][1].stages[0].rounds[0].exercises[0].repetitions).toBe(32)
})

it('предзаполняет инвентарь, меняет только одно вхождение и сохраняет значения после ошибки PUT', async () => {
  const value = draft()
  value.stages[2].round[0].equipmentValues = [kettlebellSelection(16)]
  value.stages[2].round[1].equipmentValues = [kettlebellSelection(24)]
  fetchOwnWorkout.mockResolvedValueOnce(value)
  updateOwnWorkout.mockRejectedValueOnce(new CreateWorkoutError(400, 'Проверьте параметры'))
  renderEdit()
  const user = userEvent.setup()
  await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('button', { name: 'Изменить раунд' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await user.click(screen.getByRole('button', { name: 'Настроить 1 Упражнение из API' }))
  const settings = within(screen.getByRole('dialog', { name: 'Упражнение из API' }))
  expect(await settings.findByRole('checkbox', { name: 'Гиря' })).toBeChecked()
  const weight = settings.getByRole('spinbutton', { name: 'Вес гири, кг' })
  await user.clear(weight)
  await user.type(weight, '20')
  await user.click(settings.getByRole('button', { name: 'Закрыть' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await waitFor(() => expect(message.error).toHaveBeenCalled())
  expect(getWorkoutDraft().stages[2].round.map(item => item.equipmentValues![0].propertyValues[0].value)).toEqual([20, 24])
  expect(value.stages[2].round[0].equipmentValues[0].propertyValues[0].value).toBe(16)
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Карточка')
  expect(updateOwnWorkout).toHaveBeenCalledTimes(2)
  expect(updateOwnWorkout.mock.calls[1][1].stages[0].rounds[0].exercises.map((item: { equipmentValues: { propertyValues: { value: number }[] }[] }) => item.equipmentValues[0].propertyValues[0].value)).toEqual([20, 24])
})

it.each<UserRole>(['ATHLETE', 'TRAINER'])('предзаполняет форму и после PUT обновляет ключи карточки/списка для %s', async role => {
  auth.activeRole = role
  const user = userEvent.setup()
  const { client, cardKey, listKey } = renderEdit()
  const title = await screen.findByDisplayValue('Из API')
  expect(screen.getAllByText('Упражнение из API')).toHaveLength(2)
  expect(screen.getByText('Повторений раунда: 2')).toBeInTheDocument()
  await user.clear(title)
  await user.type(title, 'После правки')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  expect(await screen.findByText('Карточка')).toBeInTheDocument()
  expect(updateOwnWorkout).toHaveBeenCalledWith(ownWorkoutId, expect.objectContaining({ name: 'После правки', coach: 'Тренер' }))
  expect(client.getQueryState(cardKey)?.isInvalidated).toBe(true)
  expect(client.getQueryState(listKey)?.isInvalidated).toBe(true)
  expect(getWorkoutDraftSource()).toBeNull()
})

it.each([
  ['Из API', 'Новое название', 'name'],
  ['Описание', 'Новое описание', 'description'],
])('сохраняет только правку поля «%s» без заполнения пустых свойств инвентаря', async (before, after, field) => {
  const user = userEvent.setup()
  const workout = draft()
  const equipment = [{ equipmentId: kettlebellId, propertyValues: [] }]
  workout.stages[2].round[0].equipmentValues = restoreEquipmentValues(equipment, equipmentDefinitions)
  fetchOwnWorkout.mockResolvedValueOnce(workout)
  renderEdit()
  const input = await screen.findByDisplayValue(before)
  await user.clear(input)
  await user.type(input, after)
  const save = screen.getByRole('button', { name: /Сохранить/ })
  expect(save).toBeEnabled()
  await user.click(save)
  await screen.findByText('Карточка')
  const request = updateOwnWorkout.mock.calls[0][1]
  expect(request[field]).toBe(after)
  expect(request.stages[0].rounds[0].exercises[0].equipmentValues).toEqual(equipment)
})

it('сохраняет правки заголовка и раунда при возврате без повторной загрузки тренировки', async () => {
  const user = userEvent.setup()
  const { client } = renderEdit()
  const title = await screen.findByDisplayValue('Из API')
  await user.clear(title)
  await user.type(title, 'Не потерять')
  await client.invalidateQueries({ queryKey: ['workout-edit', ownWorkoutId] })
  await user.click(within(screen.getByRole('region', { name: /WOD/ })).getByRole('button', { name: 'Изменить раунд' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await user.click(screen.getByRole('button', { name: 'Настроить 1 Упражнение из API' }))
  const settings = within(screen.getByRole('dialog', { name: 'Упражнение из API' }))
  const repetitions = settings.getByRole('spinbutton', { name: 'Повторения, раз' })
  await user.clear(repetitions)
  await user.type(repetitions, '30')
  await user.click(settings.getByRole('button', { name: 'Закрыть' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  expect(await screen.findByDisplayValue('Не потерять')).toBeInTheDocument()
  expect(fetchOwnWorkout).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Карточка')
  const request = updateOwnWorkout.mock.calls[0][1]
  expect(request.stages[0].rounds[0].repeatCount).toBe(2)
  expect(request.stages[0].rounds[0].exercises[0]).toMatchObject({ exerciseId: workoutExerciseId, repetitions: 30, metricValues: expect.arrayContaining([{ metricId: workoutMetricIds.weightKg, value: 0 }]), notes: null })
  expect(request.stages[0].rounds[0].exercises[1]).toMatchObject({ exerciseId: workoutExerciseId, repetitions: 8, notes: 'Медленно' })
})

it('отмена сбрасывает черновик и возвращает к карточке без PUT', async () => {
  const user = userEvent.setup()
  renderEdit()
  await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('link', { name: 'Отменить' }))
  expect(await screen.findByText('Карточка')).toBeInTheDocument()
  expect(updateOwnWorkout).not.toHaveBeenCalled()
  expect(getWorkoutDraftSource()).toBeNull()
})

it.each([403, 404, 409])('при отказе %i сохраняет ввод и блокирует повторную запись до явной перезагрузки', async (status) => {
  const user = userEvent.setup()
  updateOwnWorkout.mockRejectedValueOnce(new CreateWorkoutError(status, 'Отказ'))
  renderEdit()
  const title = await screen.findByDisplayValue('Из API')
  await user.clear(title)
  await user.type(title, 'Мои правки')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Загрузить актуальные данные')
  expect(screen.getByDisplayValue('Мои правки')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Сохранить/ })).toBeDisabled()
  fetchOwnWorkout.mockResolvedValueOnce(draft('С сервера'))
  await user.click(screen.getByRole('button', { name: 'Загрузить актуальные данные' }))
  expect(await screen.findByDisplayValue('С сервера')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Сохранить/ })).toBeEnabled()
  expect(updateOwnWorkout).toHaveBeenCalledTimes(1)
})

it('ошибка явной перезагрузки не уничтожает введённые правки', async () => {
  const user = userEvent.setup()
  updateOwnWorkout.mockRejectedValueOnce(new CreateWorkoutError(409, 'Статус изменился'))
  renderEdit()
  const title = await screen.findByDisplayValue('Из API')
  await user.clear(title)
  await user.type(title, 'Мои правки')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Загрузить актуальные данные')
  fetchOwnWorkout.mockRejectedValueOnce(new Error('Network error'))
  await user.click(screen.getByRole('button', { name: 'Загрузить актуальные данные' }))
  expect(message.error).toHaveBeenCalledWith('Не удалось загрузить актуальные данные. Ваши правки сохранены в форме.')
  expect(screen.getByDisplayValue('Мои правки')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Сохранить/ })).toBeDisabled()
})

it('во время записи блокирует изменение полей, раунда и отмену', async () => {
  const user = userEvent.setup()
  let finish: (value: { id: string }) => void = () => {}
  updateOwnWorkout.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
  renderEdit()
  const title = await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  expect(title).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Изменить раунд' })).toBeDisabled()
  await user.click(screen.getByRole('link', { name: 'Отменить' }))
  expect(screen.getByRole('heading', { name: 'Редактирование' })).toBeInTheDocument()
  expect(updateOwnWorkout).toHaveBeenCalledTimes(1)
  await act(async () => finish({ id: ownWorkoutId }))
  await waitFor(() => expect(screen.getByText('Карточка')).toBeInTheDocument())
})

it.each(['success', 'unauthorized'])('поздний PUT %s сохраняет новую страницу, черновик и сессию', async (outcome) => {
  let finish: (value: { id: string }) => void = () => {}
  let fail: (error: unknown) => void = () => {}
  updateOwnWorkout.mockImplementationOnce(() => new Promise((resolve, reject) => { finish = resolve; fail = reject }))
  const user = userEvent.setup()
  renderEdit()
  await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  resetWorkoutDraft()
  patchWorkoutDraft({ name: 'Новый черновик' })
  await act(async () => {
    if (outcome === 'success') finish({ id: ownWorkoutId })
    else fail(new CreateWorkoutError(401, 'Сессия истекла'))
  })
  expect(screen.getByRole('heading', { name: 'Профиль' })).toBeInTheDocument()
  expect(getWorkoutDraft().name).toBe('Новый черновик')
  expect(signOut).not.toHaveBeenCalled()
})

it('проверяет доступ заново, прежде чем показывать данные из старого кэша', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['workout-edit', ownWorkoutId, `${workoutOwnerId}:ATHLETE`], draft('Устаревший кэш'))
  let fail: (error: unknown) => void = () => {}
  fetchOwnWorkout.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
  renderEdit(client)
  await screen.findByText('Загрузка тренировки…')
  expect(screen.queryByDisplayValue('Устаревший кэш')).not.toBeInTheDocument()
  await act(async () => fail(new CreateWorkoutError(403, 'Нет доступа')))
  expect(await screen.findByText('Нет доступа к редактированию')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Сохранить/ })).not.toBeInTheDocument()
})

it('поздняя перезагрузка после ухода со страницы не перезаписывает новый черновик', async () => {
  const user = userEvent.setup()
  updateOwnWorkout.mockRejectedValueOnce(new CreateWorkoutError(409, 'Статус изменился'))
  renderEdit()
  await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Загрузить актуальные данные')
  let finish: (value: WorkoutDraft) => void = () => {}
  fetchOwnWorkout.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  await user.click(screen.getByRole('button', { name: 'Загрузить актуальные данные' }))
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  resetWorkoutDraft()
  patchWorkoutDraft({ name: 'Новый черновик' })
  await act(async () => finish(draft('Поздние данные')))
  expect(screen.getByRole('heading', { name: 'Профиль' })).toBeInTheDocument()
  expect(getWorkoutDraft().name).toBe('Новый черновик')
})


it('редактирует второй раунд отдельно от первого, сохраняя оба при PUT', async () => {
  const user = userEvent.setup()
  const value = draft()
  value.stages[2].additionalRounds = [{ repeatCount: 3, round: [{
    ...value.stages[2].round[0], parameters: { repetitions: 24 }, notes: 'Второй раунд',
  }] }]
  fetchOwnWorkout.mockResolvedValueOnce(value)
  renderEdit()
  await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('button', { name: 'Изменить раунд 2' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await user.click(screen.getByRole('button', { name: 'Настроить 1 Упражнение из API' }))
  const settings = within(screen.getByRole('dialog', { name: 'Упражнение из API' }))
  const repetitions = settings.getByRole('spinbutton', { name: 'Повторения, раз' })
  await user.clear(repetitions)
  await user.type(repetitions, '32')
  await user.click(settings.getByRole('button', { name: 'Закрыть' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  await screen.findByDisplayValue('Из API')
  expect(fetchOwnWorkout).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Карточка')
  const rounds = updateOwnWorkout.mock.calls[0][1].stages[0].rounds
  expect(rounds).toHaveLength(2)
  expect(rounds[0].exercises[0].repetitions).toBe(12)
  expect(rounds[0].exercises[1].repetitions).toBe(8)
  expect(rounds[1]).toEqual({ repeatCount: 3, exercises: [{ exerciseId: workoutExerciseId, repetitions: 32, notes: 'Второй раунд', equipmentValues: [], metricValues: [] }] })
})

it('удаляет первый раунд без потери второго и его числа повторений', async () => {
  const user = userEvent.setup()
  const value = draft()
  value.stages[2].additionalRounds = [{ repeatCount: 3, round: [{
    ...value.stages[2].round[0], parameters: { repetitions: 24 }, notes: 'Оставить',
  }] }]
  fetchOwnWorkout.mockResolvedValueOnce(value)
  renderEdit()
  await screen.findByDisplayValue('Из API')
  await user.click(screen.getByRole('button', { name: 'Удалить раунд 1' }))
  expect(screen.getByRole('spinbutton', { name: 'Повторений раунда 1' })).toHaveValue('3')
  await user.click(screen.getByRole('button', { name: /Сохранить/ }))
  await screen.findByText('Карточка')
  expect(updateOwnWorkout.mock.calls[0][1].stages[0].rounds).toEqual([
    { repeatCount: 3, exercises: [{ exerciseId: workoutExerciseId, repetitions: 24, notes: 'Оставить', equipmentValues: [], metricValues: [] }] },
  ])
})

it('не отправляет дробное число повторений раунда', async () => {
  const user = userEvent.setup()
  renderEdit()
  await screen.findByDisplayValue('Из API')
  const repeats = screen.getByRole('spinbutton', { name: 'Повторений раунда 1' })
  await user.clear(repeats)
  await user.type(repeats, '1.5')
  expect(screen.getByRole('button', { name: /Сохранить/ })).toBeDisabled()
  expect(repeats).toHaveAttribute('aria-invalid', 'true')
  expect(updateOwnWorkout).not.toHaveBeenCalled()
  await user.clear(repeats)
  await user.type(repeats, '2')
  expect(screen.getByRole('button', { name: /Сохранить/ })).toBeEnabled()
})
it('кнопка «К форме» в каталоге возвращает к редактированию с сохранённой шапкой', async () => {
  const user = userEvent.setup()
  renderEdit()
  const title = await screen.findByDisplayValue('Из API')
  await user.clear(title)
  await user.type(title, 'Не потерять правки')
  await user.click(screen.getByRole('button', { name: 'Изменить раунд' }))
  await user.click(screen.getByRole('button', { name: 'К форме' }))
  expect(await screen.findByRole('heading', { name: 'Редактирование' })).toBeInTheDocument()
  expect(screen.getByDisplayValue('Не потерять правки')).toBeInTheDocument()
  expect(fetchOwnWorkout).toHaveBeenCalledTimes(1)
  expect(updateOwnWorkout).not.toHaveBeenCalled()
})

it('при отмене добавления раунда оставляет сохранение доступным и отправляет исходный раунд', async () => {
  const user = userEvent.setup()
  renderEdit()
  await user.click(await screen.findByRole('button', { name: 'Добавить раунд' }))
  await user.click(await screen.findByRole('button', { name: 'К форме' }))
  const save = await screen.findByRole('button', { name: 'Сохранить' })
  expect(save).toBeEnabled()
  expect(screen.queryByText('Раунд 2')).not.toBeInTheDocument()
  await user.click(save)
  await screen.findByText('Карточка')
  const rounds = updateOwnWorkout.mock.calls[0][1].stages[0].rounds
  expect(rounds).toHaveLength(1)
  expect(rounds[0].repeatCount).toBe(2)
  expect(rounds[0].exercises).toHaveLength(2)
})

it('переходы через меню восстанавливают отдельные черновики создания и редактирования', async () => {
  const user = userEvent.setup()
  patchWorkoutDraft({ name: 'Черновик создания' })
  renderEdit()
  const title = await screen.findByDisplayValue('Из API')
  await user.clear(title)
  await user.type(title, 'Черновик правки')
  await user.click(screen.getByRole('link', { name: 'Открыть профиль' }))
  await user.click(screen.getByRole('link', { name: 'Новая тренировка' }))
  expect(await screen.findByDisplayValue('Черновик создания')).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Правка' }))
  expect(await screen.findByDisplayValue('Черновик правки')).toBeInTheDocument()
  expect(fetchOwnWorkout).toHaveBeenCalledTimes(1)
})
