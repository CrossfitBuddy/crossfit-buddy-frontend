import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { api } from '../../../api/http'
import { catalogApi } from '../../exercises/catalogApi'
import { WorkoutCardScreen } from '../card/WorkoutCardScreen'
import { WorkoutExecutionPage } from '../execution/WorkoutExecutionPage'
import { WorkoutCard } from '../card/WorkoutCard'
import { parseWorkout } from '../card/workoutCardApi'
import { workoutExecutionApi } from '../execution/workoutExecutionApi'
import { WorkoutResultForm } from './WorkoutResultForm'
import { resultDraftSchema } from './workoutResultApi'

vi.mock('../../../app/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'athlete' }, activeRole: 'ATHLETE', signOut: vi.fn() }),
}))
vi.mock('../../../api/http', () => ({ ACCESS_TOKEN_KEY: 'accessToken', api: { post: vi.fn(), put: vi.fn(), get: vi.fn() } }))
vi.mock('antd', async original => ({ ...await original<typeof import('antd')>(), message: { success: vi.fn() } }))

const first = '907263d0-7026-4d34-a1d4-0ab2553b9ab2'
const second = 'c3eaf177-9ea1-428d-bbd3-24776af48013'
const resultId = 'c67df8fb-46d3-4f3e-a389-e2e658b01dff'
const occurrence = '16aedaa9-9951-472d-928e-45bd5fa0c675'
const weight = 'e839b57e-864f-411e-8802-38224c063300'
const reps = '96b12227-6787-4e31-9012-a7c963b3d6c6'
const parameters = [
  { id: weight, name: 'Вес', unit: 'кг', valueType: 'DECIMAL' },
  { id: reps, name: 'Повторения', unit: '', valueType: 'INTEGER' },
] as const
const rounds = [{ roundId: first, iteration: 2, exercises: [{ roundExerciseId: occurrence, metricValues: [{ metricId: weight, value: 12.5 }] }] }]
const draft = { resultId, status: 'DRAFT', comment: 'Черновик', complexes: [
  { complexId: second, elapsedSeconds: 72, performedAsPrescribed: true },
  { complexId: first, completedRounds: 0, additionalReps: 0, performedAsPrescribed: false, rounds },
] }
const saved = { resultId, status: 'COMPLETED', executionStatus: 'DONE', comment: 'Мой итог', stages: [
  { complexId: first, rx: false, completedRounds: 4, additionalRepetitions: 0, rounds },
] }
const card = { id: 'workout', title: 'Проверка', instanceStatus: 'DONE', result: saved, complexes: [
  { id: first, workoutStage: 'Warm-up', complexFormat: 'AMRAP', rounds: [
    { id: first, position: 1, repeatCount: 2, exercises: [
      { id: 'same', position: 1, name: 'Махи', roundExerciseId: second },
      { id: 'same', position: 2, name: 'Махи', roundExerciseId: occurrence },
    ] },
  ] },
  { id: second, workoutStage: 'WOD', complexFormat: 'FOR_TIME', targetRounds: 3 },
] }

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(catalogApi, 'getExercise').mockResolvedValue({
    id: 'same', name: 'Махи', category: '', description: '', equipment: '', parameters: [...parameters],
  })
})

function open(source: unknown = draft, withCatalog = true) {
  const client = new QueryClient()
  if (withCatalog) client.setQueryData(['exercise-details', 'same'], { parameters })
  const keys = [['workouts', 'a'], ['workout-card', 'a', 'workout'], ['workout-execution', 'a', 'workout']]
  keys.forEach(key => client.setQueryData(key, {}))
  const signOut = vi.fn()
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/edit']}>
        <Routes>
          <Route path="/edit" element={<WorkoutResultForm workoutId="workout" accountKey="a"
            stages={parseWorkout(card).stages} draft={resultDraftSchema.parse(source)} onSessionExpired={signOut} />} />
          <Route path="/workouts/workout" element={<p>Карточка</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { client, keys, signOut }
}

function openExecution(client: QueryClient) {
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/workouts/workout/execution']}>
        <Routes>
          <Route path="/workouts/:workoutId/execution" element={<WorkoutExecutionPage />} />
          <Route path="/workouts/workout" element={<p>Карточка</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Сохранить результат' }))
const fill = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })

it('связывает черновик по complexId и повторяющиеся упражнения по roundExerciseId, повторяет POST без потери ввода', async () => {
  vi.mocked(api.post).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: saved })
  const { client, keys } = open()
  expect(screen.getByLabelText('Время, мм:сс')).toHaveValue('01:12')
  expect(screen.getByLabelText('Полные раунды')).toHaveValue('0')
  expect(screen.getAllByLabelText('Вес, кг')[1]).toHaveValue('12.5')
  fill('Полные раунды', '4')
  fill('Комментарий', 'Мой итог')
  fireEvent.change(screen.getAllByLabelText('Вес, кг')[1], { target: { value: '16,5' } })
  submit()
  await screen.findByText(/Не удалось сохранить данные/)
  expect(screen.getByLabelText('Комментарий')).toHaveValue('Мой итог')
  submit()
  await screen.findByText('Карточка')
  const body = { comment: 'Мой итог', stages: [
    { complexId: first, completedRounds: 4, additionalRepetitions: 0, rx: false,
      rounds: [{ roundId: first, iteration: 2, exercises: [{ roundExerciseId: occurrence, metricValues: [{ metricId: weight, value: 16.5 }] }] }] },
    { complexId: second, elapsedSeconds: 72, rx: true, rounds: [] },
  ] }
  for (const n of [1, 2]) {
    expect(api.post).toHaveBeenNthCalledWith(n, `/v1/workouts/workout/execution/result/${resultId}/complete`, body)
  }
  expect(client.getQueryState(keys[0])?.isInvalidated).toBe(true)
  expect(client.getQueryState(keys[1])?.isInvalidated).toBe(true)
  expect(client.getQueryData(keys[2])).toBeUndefined()
})

it('сохраняет второе выполнение раунда при возврате через карточку без перезагрузки', async () => {
  const client = new QueryClient()
  const path = '/v1/workouts/workout/execution'
  const execution = { complexes: [], executionFinished: true }
  const initial = { ...draft, complexes: draft.complexes.map(stage => ({ ...stage, rounds: [] })) }
  const updated = { ...saved, status: 'DRAFT', executionStatus: 'IN_PROGRESS', stages: [
    ...saved.stages, { complexId: second, elapsedSeconds: 72, rx: true, rounds: [] },
  ] }
  const reopened = { ...draft, comment: updated.comment, complexes: [
    draft.complexes[0], { ...draft.complexes[1], completedRounds: 4 },
  ] }
  const getExecution = vi.fn().mockReturnValueOnce(initial).mockReturnValue(reopened)
  vi.mocked(api.get).mockImplementation(async url => ({ data: url === path
    ? { ...execution, draft: getExecution() }
    : { ...card, instanceStatus: 'IN_PROGRESS', result: null },
  }))
  vi.mocked(api.put).mockResolvedValue({ data: updated })
  vi.mocked(api.post).mockResolvedValue({ data: saved })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/workouts/workout/execution']}>
        <Routes>
          <Route path="/workouts/:workoutId/execution" element={<WorkoutExecutionPage />} />
          <Route path="/workouts/:workoutId" element={<WorkoutCardScreen id="workout" accountKey="athlete:ATHLETE"
            isAthlete onSessionExpired={vi.fn()} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByText('Детализация по раундам'))
  await screen.findAllByLabelText('Вес, кг')
  fireEvent.click(screen.getByText(/Ещё одно выполнение раунда/))
  fireEvent.change(screen.getAllByLabelText('Вес, кг')[3], { target: { value: '12,5' } })
  fill('Полные раунды', '4')
  fill('Комментарий', 'Мой итог')
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить черновик' }))
  const body = { comment: updated.comment, stages: updated.stages }
  await waitFor(() => expect(api.put).toHaveBeenCalledWith(`${path}/result/${resultId}`, body))
  await waitFor(() => expect(screen.getByLabelText('Комментарий')).toBeEnabled())
  expect(client.getQueryData(['workout-execution', 'athlete:ATHLETE', 'workout'])).toMatchObject({
    ...execution, draft: { resultId, status: 'DRAFT', comment: updated.comment, complexes: updated.stages },
  })
  fireEvent.click(screen.getByRole('link', { name: 'К карточке тренировки' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Продолжить тренировку' }))
  await waitFor(() => expect(getExecution).toHaveBeenCalledTimes(2))
  const iteration = await screen.findByRole('group', { name: 'Раунд 1 · выполнение 2' })
  expect(within(iteration).getAllByLabelText('Вес, кг')[1]).toHaveValue('12.5')
  expect(screen.getByLabelText('Комментарий')).toHaveValue('Мой итог')
  submit()
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${path}/result/${resultId}/complete`, body))
})

it('показывает ошибки в полях и не отправляет некорректный результат', () => {
  open()
  fill('Время, мм:сс', '1:62')
  fill('Полные раунды', '')
  fireEvent.change(screen.getAllByLabelText('Повторения')[0], { target: { value: '1,5' } })
  submit()
  expect(screen.getByText('Заполните поле')).toBeInTheDocument()
  expect(screen.getByText(/Введите время/)).toBeInTheDocument()
  expect(screen.getByText(/Введите целое число/)).toBeInTheDocument()
  expect(api.post).not.toHaveBeenCalled()
})

it('сохраняет неполный черновик через PUT без завершения и не затирает другое выполнение', async () => {
  vi.mocked(api.put).mockResolvedValue({ data: { ...saved, executionStatus: 'IN_PROGRESS', status: 'DRAFT' } })
  const { client, keys } = open()
  fill('Полные раунды', '')
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить черновик' }))
  const otherExecution = { draft: { ...draft, resultId: second }, complexes: [] }
  client.setQueryData(keys[2], otherExecution)
  await waitFor(() => expect(api.put).toHaveBeenCalledWith(
    `/v1/workouts/workout/execution/result/${resultId}`, expect.objectContaining({ comment: 'Черновик' })))
  await waitFor(() => expect(screen.getByLabelText('Комментарий')).toBeEnabled())
  expect(api.post).not.toHaveBeenCalled()
  expect(client.getQueryData(keys[2])).toEqual(otherExecution)
})

it('не отправляет результат дважды и не показывает успех при ответе с другим ID', async () => {
  vi.mocked(api.post).mockResolvedValue({ data: { ...saved, resultId: second } })
  open()
  submit()
  submit()
  await screen.findByText(/Не удалось сохранить данные/)
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Карточка')).toBeNull()
})

it('после завершения в другой вкладке оставляет только переход к актуальной карточке', async () => {
  vi.mocked(api.post).mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { code: 'RESULT_COMPLETED' } } })
  const { client, keys } = open()
  submit()
  expect(await screen.findByRole('link', { name: /Посмотреть сохранённый результат/ })).toHaveAttribute('href', '/workouts/workout')
  expect(screen.queryByRole('button')).toBeNull()
  expect(client.getQueryState(keys[1])?.isInvalidated).toBe(true)
})

it('позволяет дополнить пропущенное выполнение без потери значений следующего', () => {
  open()
  fireEvent.click(screen.getByText(/Ещё одно выполнение раунда/))
  expect(screen.getAllByLabelText('Вес, кг')[1]).toHaveValue('')
  expect(screen.getAllByLabelText('Вес, кг')[3]).toHaveValue('12.5')
})

it('обрабатывает истечение сессии', async () => {
  vi.mocked(api.post).mockRejectedValue({ isAxiosError: true, response: { status: 401 } })
  const { signOut } = open()
  submit()
  await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))
})

it('читает результат только в завершённой карточке атлета и оставляет параметры этапа без результата', async () => {
  const workout = parseWorkout(card)
  const client = new QueryClient()
  const { rerender } = render(<WorkoutCard workout={workout} />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  })
  expect(screen.queryByText('Мой итог')).toBeNull()
  rerender(<WorkoutCard workout={{ ...workout, instanceStatus: 'IN_PROGRESS' }} isAthlete />)
  expect(screen.queryByText('Ваш результат')).toBeNull()
  rerender(<WorkoutCard workout={parseWorkout({ ...card, result: { ...saved, status: 'DRAFT' } })} isAthlete />)
  expect(screen.queryByText('Мой итог')).toBeNull()
  rerender(<WorkoutCard workout={workout} isAthlete />)
  expect(screen.getByText('Мой итог')).toBeInTheDocument()
  const result = within(screen.getByRole('region', { name: 'Ваш результат' }))
  expect(result.getByText('Нет')).toBeInTheDocument()
  expect(result.getByText('0')).toBeInTheDocument()
  expect(result.getByText('2. Махи')).toBeInTheDocument()
  expect(await result.findByText(/Вес: 12,5 кг/)).toBeInTheDocument()
  expect(screen.getByText(/Раундов: 3/)).toBeInTheDocument()
  expect(screen.queryByRole('textbox')).toBeNull()
})

it('восстанавливает показатели TABATA из GET выполнения', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { executionFinished: true, complexes: [],
    draft: { ...draft, complexes: [{ complexId: second, totalReps: 18 }] } } })
  const execution = await workoutExecutionApi.get('workout')
  expect(execution.draft?.complexes[0].totalRepetitions).toBe(18)
})

it('обновляет устаревшие поля и добавляет второе выполнение из GET, сохраняя локальные правки после 503', async () => {
  const client = new QueryClient()
  const key = ['workout-execution', 'athlete:ATHLETE', 'workout']
  const execution = { complexes: [], executionFinished: true }
  const stale = { ...draft, complexes: draft.complexes.map(stage => ({ ...stage, rounds: [] })) }
  client.setQueryData(key, { ...execution, draft: resultDraftSchema.parse(stale) })
  client.setQueryData(['exercise-details', 'same'], { parameters })
  const fresh = { ...draft, complexes: [
    { ...draft.complexes[0], elapsedSeconds: 89 },
    { ...draft.complexes[1], additionalReps: 3 },
  ] }
  const getDraft = vi.fn().mockResolvedValueOnce(stale)
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 503 } })
    .mockResolvedValue(fresh)
  vi.mocked(api.get).mockImplementation(async url => ({ data: url.endsWith('/execution')
    ? { ...execution, draft: await getDraft() }
    : { ...card, instanceStatus: 'IN_PROGRESS', result: null },
  }))
  vi.mocked(api.post).mockResolvedValue({ data: saved })
  openExecution(client)
  await screen.findByText('Результат тренировки')
  fill('Полные раунды', '7')
  fill('Комментарий', 'Не потерять')
  fireEvent.click(screen.getByText('Детализация по раундам'))
  fireEvent.change(screen.getAllByLabelText('Повторения')[0], { target: { value: '0' } })
  await act(() => client.refetchQueries({ queryKey: key }))
  await screen.findByText(/Не удалось обновить данные/)
  expect(screen.getByLabelText('Комментарий')).toHaveValue('Не потерять')
  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
  const iteration = await screen.findByRole('group', { name: 'Раунд 1 · выполнение 2' })
  expect(within(iteration).getAllByLabelText('Вес, кг')[1]).toHaveValue('12.5')
  expect(screen.getByLabelText('Полные раунды')).toHaveValue('7')
  expect(screen.getByLabelText('Время, мм:сс')).toHaveValue('01:29')
  submit()
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(
    `/v1/workouts/workout/execution/result/${resultId}/complete`, { comment: 'Не потерять', stages: [
      { complexId: first, completedRounds: 7, additionalRepetitions: 3, rx: false, rounds: [
        { roundId: first, iteration: 1, exercises: [{ roundExerciseId: second, metricValues: [{ metricId: reps, value: 0 }] }] },
        ...rounds,
      ] },
      { complexId: second, elapsedSeconds: 89, rx: true, rounds: [] },
    ] },
  ))
})

it('сохраняет все метрики из черновика без доступа к справочнику', async () => {
  vi.mocked(catalogApi.getExercise).mockRejectedValue(new Error('offline'))
  vi.mocked(api.post).mockResolvedValue({ data: saved })
  const values = [{ metricId: weight, value: 12.5 }, { metricId: reps, value: 0 }]
  const detail = [{ roundId: first, iteration: 2, exercises: [{ roundExerciseId: occurrence, metricValues: values }] }]
  open({ ...draft, complexes: [draft.complexes[0], { ...draft.complexes[1], rounds: detail }] }, false)
  await screen.findAllByText(/Повторить загрузку показателей/)
  submit()
  await waitFor(() => expect(api.post).toHaveBeenCalled())
  expect(vi.mocked(api.post).mock.calls[0][1]).toMatchObject({ stages: [{ rounds: detail }, { rounds: [] }] })
})

it('не отправляет пустой раунд, если в карточке нет вхождения из черновика', () => {
  open({ ...draft, complexes: [{ complexId: first, rounds: [{
    roundId: first, iteration: 1, exercises: [{ roundExerciseId: resultId, metricValues: [{ metricId: weight, value: 5 }] }],
  }] }] })
  expect(screen.getByText(/Не удалось сопоставить/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Сохранить результат' })).toBeNull()
})

it.each([
  { action: 'Сохранить результат', planLimit: 1200, executionLimit: 600 },
  { action: 'Сохранить черновик', planLimit: 635, executionLimit: null },
])('проверяет длительность EMOM перед действием «$action»', async ({ action, planLimit, executionLimit }) => {
  const workout = {
    id: 'workout', instanceStatus: 'IN_PROGRESS',
    complexes: [{ id: first, workoutStage: 'WOD', complexFormat: 'EMOM', timeLimitSeconds: planLimit }],
  }
  const execution = {
    executionFinished: true,
    complexes: [{ complexId: first, timeLimitSeconds: executionLimit }],
    draft: { resultId, status: 'DRAFT', complexes: [{ complexId: first, completedMinutes: 9 }] },
  }
  vi.mocked(api.get).mockImplementation(async url => ({ data: url.endsWith('/execution') ? execution : workout }))
  const stages = [{ complexId: first, completedMinutes: 10, rounds: [] }]
  vi.mocked(api.post).mockResolvedValue({ data: { ...saved, stages } })
  vi.mocked(api.put).mockResolvedValue({ data: { resultId, stages, status: 'DRAFT', executionStatus: 'IN_PROGRESS' } })
  openExecution(new QueryClient())
  const minutes = await screen.findByLabelText('Выполненные минуты')
  expect(minutes).toHaveAccessibleDescription('До 10 мин. включительно')
  const button = screen.getByRole('button', { name: action })
  fill('Выполненные минуты', '11')
  fireEvent.click(button)
  expect(minutes).toBeInvalid()
  expect(minutes).toHaveFocus()
  expect(screen.getByText(/не больше 10/i)).toBeInTheDocument()
  expect(api.put).not.toHaveBeenCalled()
  expect(api.post).not.toHaveBeenCalled()

  fill('Выполненные минуты', '10')
  expect(minutes).toBeValid()
  fireEvent.click(button)
  const target = action === 'Сохранить результат' ? api.post : api.put
  await waitFor(() => expect(target).toHaveBeenCalledWith(expect.any(String), {
    comment: null, stages,
  }))
})
