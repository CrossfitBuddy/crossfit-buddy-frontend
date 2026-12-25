import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { api } from '../../../api/http'
import { workoutCardApi } from '../card/workoutCardApi'
import { WorkoutExecutionActions } from './WorkoutExecutionActions'
import { WorkoutExecutionPage } from './WorkoutExecutionPage'
import { catalogApi } from '../../exercises/catalogApi'
import { StageForm } from './StageForm'

vi.mock('../../../app/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'athlete' }, activeRole: 'ATHLETE', signOut: vi.fn() }),
}))
vi.mock('../../../api/http', () => ({ ACCESS_TOKEN_KEY: 'accessToken', api: { get: vi.fn(), post: vi.fn() } }))

const first = '907263d0-7026-4d34-a1d4-0ab2553b9ab2'
const second = 'c3eaf177-9ea1-428d-bbd3-24776af48013'
const resultId = 'c67df8fb-46d3-4f3e-a389-e2e658b01dff'
const startedAt = new Date().toISOString()
const complexes = [first, second].map(complexId => ({ complexId, startedAt }))
const draft = { resultId, status: 'DRAFT', complexes: [] }
const finished = { draft, complexes, currentComplexId: null, executionFinished: true }
// Время устройства опережает сервер. Таймер должен опираться только на elapsedSeconds.
const active = { complexId: first, startedAt: '2020-01-01T00:00:00Z', elapsedSeconds: 7 }
const running = {
  draft, currentComplexId: first, executionFinished: false,
  complexes: [active, { complexId: second, startedAt: null, elapsedSeconds: null }],
}

vi.mock('../card/workoutCardApi', () => ({
  workoutCardApi: { getWorkout: async () => ({ stages: [
    { id: first, complexFormat: 'EMOM', rounds: [] },
    { id: second, complexFormat: 'AMRAP', rounds: [] },
  ] }) },
}))

function openPage(client = new QueryClient()) {
  return render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={['/workouts/w']}>
      <Routes><Route path="/workouts/:workoutId" element={<WorkoutExecutionPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>)
}

it.each(['workout-execution', 'workout-card'])('сохраняет ввод при фоновом 503 и повторе %s', async key => {
  const client = new QueryClient()
  vi.mocked(api.get).mockResolvedValueOnce({ data: running })
  openPage(client)
  const minutes = await screen.findByLabelText('Выполненные минуты')
  fireEvent.change(minutes, { target: { value: '4' } })
  const error = { isAxiosError: true, response: { status: 503 } }
  const card = vi.spyOn(workoutCardApi, 'getWorkout')
  if (key === 'workout-card') card.mockRejectedValueOnce(error)
  else vi.mocked(api.get).mockRejectedValueOnce(error)
  vi.mocked(api.get).mockResolvedValueOnce({ data: running })
  await act(async () => { await client.refetchQueries({ queryKey: [key] }) })
  const retry = await screen.findByRole('button', { name: 'Повторить' })
  expect(screen.getByLabelText('Выполненные минуты')).toHaveValue(4)
  fireEvent.click(retry)
  await waitFor(() => expect(retry).not.toBeInTheDocument())
  expect(screen.getByLabelText('Выполненные минуты')).toHaveValue(4)
  card.mockRestore()
})

it('сохраняет ввод при ошибке, меняет этап по ответу и восстанавливает итог без отправки результата', async () => {
  vi.mocked(api.get).mockResolvedValueOnce({ data: running })
    .mockResolvedValueOnce({ data: finished })
  vi.mocked(api.post).mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: { ...running, currentComplexId: second, complexes: [active, { ...active, complexId: second }] } })
    .mockResolvedValueOnce({ data: finished })
  const page = openPage()
  const minutes = await screen.findByLabelText('Выполненные минуты')
  fireEvent.change(minutes, { target: { value: '3' } })
  const next = screen.getByRole('button', { name: /начать следующий/ })
  fireEvent.click(next)
  await screen.findByText(/Не удалось завершить/)
  expect(minutes).toHaveValue(3)
  fireEvent.click(next)
  fireEvent.change(await screen.findByLabelText('Полные раунды'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText('Дополнительные повторения'), { target: { value: '0' } })
  fireEvent.click(screen.getByLabelText(/RX/))
  fireEvent.click(screen.getByRole('button', { name: /открыть результат/ }))
  await screen.findByText('Результат тренировки')
  const path = `/v1/workouts/w/execution/result/${resultId}/stages/complete`
  expect(api.post).toHaveBeenNthCalledWith(2, path, { complexId: first, completedMinutes: 3 })
  expect(api.post).toHaveBeenNthCalledWith(3, path, {
    complexId: second, completedRounds: 2, additionalRepetitions: 0, rx: true,
  })
  page.unmount()
  openPage()
  await screen.findByText('Результат тренировки')
  expect(api.post).toHaveBeenCalledTimes(3)
})

it('не отправляет завершение на старый API', async () => {
  vi.mocked(api.get).mockResolvedValueOnce({ data: { ...running, executionFinished: undefined } })
  openPage()
  await waitFor(() => expect(screen.getByText(/EMOM/)).toBeInTheDocument())
  expect(screen.queryByRole('button')).toBeNull()
})

it.each([600, 635])('при лимите %i с принимает не больше 10 полных минут EMOM', limit => {
  const submit = vi.fn()
  render(<StageForm format="EMOM" timerOrigin={0} limit={limit} pending={false} failed={false} last onSubmit={submit} />)
  const minutes = screen.getByLabelText('Выполненные минуты')
  for (const value of ['-1', '1.5', '11']) {
    fireEvent.change(minutes, { target: { value } })
    expect(minutes).toBeInvalid()
    fireEvent.click(screen.getByRole('button'))
  }
  fireEvent.change(minutes, { target: { value: '10' } })
  fireEvent.click(screen.getByRole('button'))
  expect(submit).toHaveBeenCalledExactlyOnceWith({ completedMinutes: 10 })
})

it('не записывает позднее завершение этапа в кэш после выхода', async () => {
  const client = new QueryClient()
  let finish!: () => void
  vi.mocked(api.get).mockResolvedValueOnce({ data: running })
  vi.mocked(api.post).mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ data: finished })
  }))
  const page = openPage(client)
  fireEvent.change(await screen.findByLabelText('Выполненные минуты'), { target: { value: '0' } })
  fireEvent.click(screen.getByRole('button', { name: /начать следующий/ }))
  await waitFor(() => expect(finish).toBeDefined())
  page.unmount()
  client.clear()
  await act(async () => finish())
  expect(client.getQueryCache().getAll()).toHaveLength(0)
})

it('синхронизирует текущий этап после конфликта с другой вкладкой', async () => {
  vi.mocked(api.get).mockResolvedValueOnce({ data: running }).mockResolvedValueOnce({ data: finished })
  vi.mocked(api.post).mockRejectedValueOnce({ isAxiosError: true, response: { status: 409 } })
  openPage()
  fireEvent.change(await screen.findByLabelText('Выполненные минуты'), { target: { value: '1' } })
  fireEvent.click(screen.getByRole('button', { name: /начать следующий/ }))
  await screen.findByText('Результат тренировки')
  expect(screen.queryByText(/Не удалось завершить/)).toBeNull()
})

it.each([
  ['FREE', {}],
  ['FOR_TIME', { elapsedSeconds: 30, rx: false }],
  ['TABATA', { totalRepetitions: 23 }],
] as const)('передаёт только показатели %s и учитывает лимит', (format, expected) => {
  const submit = vi.fn()
  render(<StageForm format={format} timerOrigin={performance.now() - 60000}
    limit={30} pending={false} failed={false} last onSubmit={submit} />)
  if (format === 'TABATA') fireEvent.change(screen.getByLabelText('Всего повторений'), { target: { value: '23' } })
  fireEvent.click(screen.getByRole('button'))
  expect(submit).toHaveBeenCalledExactlyOnceWith(expected)
})

it('различает повторы раунда, сохраняет ноль и дробные значения, пропускает пустые поля', async () => {
  const details = vi.spyOn(catalogApi, 'getExercise').mockResolvedValue({
    id: 'squat', name: 'Приседания', category: '', equipment: '', description: '',
    parameters: [
      { id: 'reps', name: 'Повторения', valueType: 'INTEGER', unit: 'раз' },
      { id: 'weight', name: 'Вес', valueType: 'DECIMAL', unit: 'кг' },
    ],
  })
  const submit = vi.fn()
  const exercise = {
    id: 'squat', roundExerciseId: 'item', position: 1, name: 'Приседания', repetitions: 8,
    weightKg: null, durationSeconds: null, distanceMeters: null, heightCm: null, notes: null,
  }
  render(<QueryClientProvider client={new QueryClient()}>
    <StageForm format="FREE" timerOrigin={performance.now()} pending={false} failed={false} last onSubmit={submit}
      rounds={[{ id: 'round', position: 1, repeatCount: 2, exercises: [exercise] }]} />
  </QueryClientProvider>)
  const reps = await screen.findByLabelText(/Повторения/)
  fireEvent.change(reps, { target: { value: '1.5' } })
  expect(reps).toBeInvalid()
  fireEvent.change(reps, { target: { value: '0' } })
  fireEvent.click(screen.getByText('Добавить повтор раунда'))
  fireEvent.change(screen.getAllByLabelText(/Вес/)[1], { target: { value: '12.5' } })
  fireEvent.click(screen.getByRole('button', { name: /открыть результат/ }))
  expect(submit).toHaveBeenCalledExactlyOnceWith({ rounds: [
    { roundId: 'round', iteration: 1, exercises: [{ roundExerciseId: 'item', metricValues: [{ metricId: 'reps', value: 0 }] }] },
    { roundId: 'round', iteration: 2, exercises: [{ roundExerciseId: 'item', metricValues: [{ metricId: 'weight', value: 12.5 }] }] },
  ] })
  details.mockRestore()
})

it('показывает таймер из ответа старта, пока карточка и выполнение обновляются в фоне', async () => {
  const client = new QueryClient()
  const workout = {
    id: 'w', title: 'Тест', status: 'READY', instanceStatus: 'NEW' as const,
    description: null, durationSeconds: null, materials: [],
    stages: [{
      id: first, format: 'WOD', complexFormat: 'FOR_TIME', timeLimitSeconds: 60,
      intervalSeconds: null, targetRounds: 1, rounds: [],
    }],
  }
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const card = vi.spyOn(workoutCardApi, 'getWorkout').mockImplementationOnce(() => new Promise(() => {}))
  try {
    vi.mocked(api.get).mockImplementationOnce(() => new Promise(() => {}))
    vi.mocked(api.post).mockResolvedValueOnce({ data: {
      ...running, complexes: [active],
    } }).mockResolvedValueOnce({ data: finished })
    render(<QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/workouts/w']}>
        <Routes>
          <Route path="/workouts/:workoutId" element={
            <WorkoutExecutionActions workout={workout} accountKey="athlete:ATHLETE" onSessionExpired={vi.fn()} />
          } />
          <Route path="/workouts/:workoutId/execution" element={<WorkoutExecutionPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Начать тренировку' }))
    await screen.findByText('0:53')
    expect(card).toHaveBeenCalled()
    expect(screen.queryByText(/Время этапа вышло/)).toBeNull()
    clock.mockReturnValue(4000)
    await screen.findByText('0:50')
    fireEvent.click(screen.getByRole('button', { name: /открыть результат/ }))
    await screen.findByText('Результат тренировки')
    expect(api.post).toHaveBeenLastCalledWith(`/v1/workouts/w/execution/result/${resultId}/stages/complete`, {
      complexId: first, elapsedSeconds: 10, rx: false,
    })
  } finally {
    card.mockRestore()
    clock.mockRestore()
  }
})

it('синхронизирует таймер при продолжении и получает время следующего этапа без нового старта', async () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  try {
    vi.mocked(api.get).mockResolvedValueOnce({ data: running })
    vi.mocked(api.post).mockClear().mockResolvedValueOnce({ data: {
      ...running, currentComplexId: second,
      complexes: [active, { complexId: second, startedAt, elapsedSeconds: 0, timeLimitSeconds: 90 }],
    } })
    openPage()
    await screen.findByText('0:07')
    fireEvent.change(screen.getByLabelText('Выполненные минуты'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: /начать следующий/ }))
    await screen.findByText('1:30')
    expect(api.post).toHaveBeenCalledExactlyOnceWith(`/v1/workouts/w/execution/result/${resultId}/stages/complete`, {
      complexId: first, completedMinutes: 1,
    })
  } finally {
    clock.mockRestore()
  }
})
