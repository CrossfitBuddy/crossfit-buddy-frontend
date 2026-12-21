import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api as http } from '../../../api/http'
import type { UserRole } from '../../../app/auth/types'
import { RoleGate } from '../../../app/RoleGate'
import { appRoutes } from '../../../app/routes'
import { WorkoutCardScreen } from '../card/WorkoutCardScreen'
import { TrainerResultsPage } from './TrainerResultsPage'
import { demoAthleteResults, demoAthletes, demoCardApi, demoStageResults, demoTrainerResultsApi, demoWorkout } from './__fixtures__/trainerResults'
import { athleteResultsPath, stageResultsPath, TrainerResultsApiContext, trainerResultsApi } from './trainerResultsApi'
import type { AthleteResults, TrainerResultsApi } from './types'

const auth = vi.hoisted(() => ({ role: 'TRAINER' as UserRole, userId: 'trainer', signOut: vi.fn() }))
vi.mock('../../../app/auth/useAuth', () => ({ useAuth: () => ({ user: { id: auth.userId }, activeRole: auth.role, signOut: auth.signOut }) }))
const workoutId = demoWorkout.id
const athleteId = demoAthletes[0].id
const stageId = demoStageResults.stage.id
const athletePath = athleteResultsPath(workoutId, athleteId)
const stagePath = stageResultsPath(workoutId, stageId)
const httpError = (status: number) => new AxiosError('failed', undefined, undefined, undefined, { status } as never)

function apiMock(): TrainerResultsApi {
  return {
    getAthletes: vi.fn(demoTrainerResultsApi.getAthletes),
    getByAthlete: vi.fn(demoTrainerResultsApi.getByAthlete),
    getByStage: vi.fn(demoTrainerResultsApi.getByStage),
  }
}

function setup(api = apiMock(), path = athletePath) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const tree = (accountId: string) => <QueryClientProvider client={client}>
    <TrainerResultsApiContext.Provider value={api}><MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/workouts/:workoutId" element={<WorkoutCardScreen id={workoutId} accountKey={`${accountId}:${auth.role}`} onSessionExpired={auth.signOut} api={demoCardApi} isTrainer={auth.role === 'TRAINER'} />} />
        <Route path="/workouts/:workoutId/results/athletes/:athleteId" element={<TrainerResultsPage mode="athlete" />} />
        <Route path="/workouts/:workoutId/results/stages/:stageId" element={<TrainerResultsPage mode="stage" />} />
      </Routes>
    </MemoryRouter></TrainerResultsApiContext.Provider>
  </QueryClientProvider>
  const view = render(tree(auth.userId))
  return { api, client, ...view, rerenderAccount: () => view.rerender(tree(auth.userId)) }
}

beforeEach(() => {
  auth.role = 'TRAINER'
  auth.userId = 'trainer'
  auth.signOut.mockReset()
})

afterEach(() => vi.restoreAllMocks())

it('показывает атлета, все этапы, параметры и результаты четырёх форматов', async () => {
  const { api } = setup()
  expect(await screen.findByRole('heading', { name: 'Иван Иванов' })).toBeInTheDocument()
  expect(screen.getByLabelText('Инициалы: ИИ')).toBeInTheDocument()
  expect(screen.getByText('Пол: Мужской · Возраст: 27 лет')).toBeInTheDocument()
  expect(screen.getAllByRole('region')).toHaveLength(6)
  expect(within(screen.getByRole('region', { name: 'Разминка' })).getByText('AMRAP · Время: 10:00')).toBeInTheDocument()
  expect(screen.getAllByText('1. Приседания')).toHaveLength(5)
  expect(screen.getByText('Полностью выполнено минут: 10')).toBeInTheDocument()
  expect(screen.getByText('Всего повторений: 72')).toBeInTheDocument()
  expect(screen.getByText('Время: 15:05')).toBeInTheDocument()
  expect(screen.getByText('Не RX')).toBeInTheDocument()
  expect(api.getByAthlete).toHaveBeenCalledWith(workoutId, athleteId, expect.any(AbortSignal))
})

it('сохраняет список этапов, если у выбранного атлета нет ни одного результата', async () => {
  setup(apiMock(), athleteResultsPath(workoutId, demoAthletes[1].id))
  expect(await screen.findByRole('heading', { name: 'Анна Петрова' })).toBeInTheDocument()
  expect(screen.getAllByText('Результат не указан')).toHaveLength(4)
  expect(screen.getByRole('region', { name: 'Заминка' })).toHaveTextContent('Формат комплекса не предполагает фиксацию результатов')
})

it('показывает частично заполненные результаты без потери пустых этапов', async () => {
  const api = apiMock()
  vi.mocked(api.getByAthlete).mockResolvedValue({ ...demoAthleteResults, stages: demoAthleteResults.stages.map((entry, index) => index === 1 ? { ...entry, result: { status: 'missing' } } : entry) })
  setup(api)
  expect(await screen.findByText('Время: 15:05')).toBeInTheDocument()
  expect(screen.getByText('Результат не указан')).toBeInTheDocument()
})

it('в режиме этапа показывает сохранённые результаты и атлетов без результата', async () => {
  const { api } = setup(apiMock(), stagePath)
  expect(await screen.findByRole('heading', { name: 'Иван Иванов' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Анна Петрова' })).toBeInTheDocument()
  expect(screen.getByText('Результат не указан')).toBeInTheDocument()
  expect(screen.getByText('Выполнено раундов: 5 · Дополнительных повторений: 8')).toBeInTheDocument()
  expect(screen.getByText('RX', { exact: true })).toBeInTheDocument()
  expect(api.getByStage).toHaveBeenCalledWith(workoutId, stageId, expect.any(AbortSignal))
})

it('показывает сообщение об отсутствии результатов для этапа без атлетов', async () => {
  const api = apiMock()
  vi.mocked(api.getByStage).mockResolvedValue({ ...demoStageResults, athletes: [] })
  setup(api, stagePath)
  expect(await screen.findByText('По данному этапу пока нет результатов')).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Результаты атлетов' })).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Разминка' })).toHaveTextContent('1. Приседания')
})

it('оставляет список атлетов, когда на этапе ни у кого нет результата', async () => {
  const api = apiMock()
  vi.mocked(api.getByStage).mockResolvedValue({
    ...demoStageResults,
    athletes: demoStageResults.athletes.map(entry => ({ ...entry, result: { status: 'missing' } })),
  })
  setup(api, stagePath)
  expect(await screen.findByText('По данному этапу пока нет результатов')).toBeInTheDocument()
  const list = within(screen.getByRole('region', { name: 'Результаты атлетов' }))
  expect(list.getByRole('heading', { name: 'Иван Иванов' })).toBeInTheDocument()
  expect(list.getByRole('heading', { name: 'Анна Петрова' })).toBeInTheDocument()
  expect(list.getAllByText('Результат не указан')).toHaveLength(2)
})

it('у формата без фиксации показывает параметры и скрывает список результатов', async () => {
  setup(apiMock(), stageResultsPath(workoutId, 'cooldown'))
  expect(await screen.findByText('Формат комплекса не предполагает фиксацию результатов')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Заминка' })).toHaveTextContent('Free Format')
  expect(screen.queryByRole('region', { name: 'Результаты атлетов' })).not.toBeInTheDocument()
})

it('открывает оба разреза из карточки тренера и позволяет переключаться между ними', async () => {
  const user = userEvent.setup()
  setup(apiMock(), `/workouts/${workoutId}`)
  await user.click(await screen.findByRole('link', { name: 'Результаты атлета Иван Иванов' }))
  expect(await screen.findByRole('heading', { name: 'Результаты атлета' })).toBeInTheDocument()
  await user.click(within(await screen.findByRole('region', { name: 'Разминка' })).getByRole('link', { name: 'Результаты по этапу' }))
  expect(await screen.findByRole('heading', { name: 'Результаты этапа' })).toBeInTheDocument()
  await screen.findByRole('region', { name: 'Результаты атлетов' })
  await user.click(screen.getByRole('link', { name: 'К тренировке' }))
  await user.click(await screen.findByRole('link', { name: 'Результаты этапа Сила и навык' }))
  expect(await screen.findByText('Полностью выполнено минут: 10')).toBeInTheDocument()
})

it.each(['ATHLETE', 'ADMIN'] as const)('не запрашивает результаты при активной роли %s', role => {
  auth.role = role
  const { api } = setup()
  expect(api.getByAthlete).not.toHaveBeenCalled()
  expect(api.getByStage).not.toHaveBeenCalled()
  expect(screen.queryByText('Иван Иванов')).not.toBeInTheDocument()
})

it('регистрирует оба маршрута только для TRAINER', () => {
  const routes = appRoutes.filter(route => route.path.includes('/results/'))
  expect(routes).toHaveLength(2)
  routes.forEach(route => expect(route.roles).toEqual(['TRAINER']))
  auth.role = 'ATHLETE'
  const { container } = render(<MemoryRouter><RoleGate roles={routes[0].roles}><p>Приватные результаты</p></RoleGate></MemoryRouter>)
  expect(container).not.toHaveTextContent('Приватные результаты')
})

it('показывает загрузку, пока результаты не получены', () => {
  const api = apiMock()
  vi.mocked(api.getByAthlete).mockImplementation(() => new Promise<AthleteResults>(() => {}))
  setup(api)
  expect(screen.getByRole('status')).toHaveTextContent('Загрузка результатов')
})

it.each([
  [400, 'Некорректная ссылка на результаты'], [401, 'Сессия истекла. Войдите снова.'],
  [403, 'Нет доступа к результатам этой тренировки'], [404, 'Результаты не найдены или недоступны'],
])('обрабатывает %s и скрывает личные данные', async (status, message) => {
  const api = apiMock()
  vi.mocked(api.getByAthlete).mockRejectedValue(httpError(Number(status)))
  setup(api)
  expect(await screen.findByRole('alert')).toHaveTextContent(String(message))
  expect(screen.queryByText('Иван Иванов')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Повторить загрузку' })).not.toBeInTheDocument()
  if (status === 401) expect(auth.signOut).toHaveBeenCalledTimes(1)
})

it('даёт повторить запрос после сетевой ошибки', async () => {
  const api = apiMock()
  vi.mocked(api.getByAthlete).mockRejectedValueOnce(new Error('Network failed'))
  const user = userEvent.setup()
  setup(api)
  await user.click(await screen.findByRole('button', { name: 'Повторить загрузку' }))
  expect(await screen.findByRole('heading', { name: 'Иван Иванов' })).toBeInTheDocument()
})

it('не оставляет результаты видимыми после отзыва доступа при refetch', async () => {
  const api = apiMock()
  const { client } = setup(api)
  await screen.findByRole('heading', { name: 'Иван Иванов' })
  vi.mocked(api.getByAthlete).mockRejectedValue(httpError(403))
  await act(async () => { await client.refetchQueries({ queryKey: ['trainer-results'] }) })
  expect(await screen.findByRole('alert')).toHaveTextContent('Нет доступа')
  expect(screen.queryByText('Иван Иванов')).not.toBeInTheDocument()
})

it('не показывает закэшированные результаты другого аккаунта', async () => {
  const api = apiMock()
  const view = setup(api)
  await screen.findByRole('heading', { name: 'Иван Иванов' })
  vi.mocked(api.getByAthlete).mockImplementation(() => new Promise<AthleteResults>(() => {}))
  auth.userId = 'another-trainer'
  view.rerenderAccount()
  expect(screen.queryByText('Иван Иванов')).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Загрузка результатов')
})

it('скрывает открытые результаты при переключении активной роли на ATHLETE', async () => {
  const view = setup()
  await screen.findByRole('heading', { name: 'Иван Иванов' })
  auth.role = 'ATHLETE'
  view.rerenderAccount()
  expect(screen.queryByText('Иван Иванов')).not.toBeInTheDocument()
  expect(screen.queryByText('Время: 15:05')).not.toBeInTheDocument()
})

it('различает неизвестные пол и возраст и не выводит их как нулевой возраст', async () => {
  const api = apiMock()
  vi.mocked(api.getByAthlete).mockResolvedValue({ ...demoAthleteResults, athlete: { ...demoAthletes[0], gender: null, age: null } })
  setup(api)
  expect(await screen.findByText('Пол: не указан · Возраст: не указан')).toBeInTheDocument()
})

it('отклоняет ответ для другого атлета вместо показа чужих результатов', async () => {
  const api = apiMock()
  vi.mocked(api.getByAthlete).mockResolvedValue({ ...demoAthleteResults, athlete: demoAthletes[1] })
  setup(api)
  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить результаты')
  expect(screen.queryByText('Анна Петрова')).not.toBeInTheDocument()
})

it('использует реальные пути #19554 и дополняет ответы раундами из карточки', async () => {
  const stage = demoStageResults.stage
  const athlete = { athleteId, athleteName: 'Иван Иванов' }
  const base = { workoutId, workoutName: demoWorkout.title }
  const result = { status: 'COMPLETED', result: { completedRounds: 0, additionalReps: 8, performedAsPrescribed: false } }
  const endpoint = `/v1/trainers/workouts/${workoutId}`
  const byStage = `${endpoint}/complexes/${stageId}/results`
  const byAthlete = `${endpoint}/athletes/${athleteId}/results`
  const get = vi.spyOn(http, 'get').mockImplementation(async path => {
    if (path === byStage) return { data: {
      ...base, complexId: stageId, format: 'AMRAP',
      athletes: [{ ...athlete, gender: 'MALE', age: 27, ...result }, { athleteId: 'other', athleteName: 'Анна Петрова', status: 'NO_RESULT' }],
    } }
    if (path === byAthlete) return { data: {
      ...base, ...athlete, stages: [{ complexId: stageId, format: 'AMRAP', ...result }],
    } }
    if (path === `/v1/workouts/${workoutId}`) return { data: {
      id: workoutId, title: demoWorkout.title,
      complexes: [{ ...stage, workoutStage: stage.format }],
    } }
    throw new Error(`Unexpected GET ${path}`)
  })

  const user = userEvent.setup()
  setup(trainerResultsApi, `/workouts/${workoutId}`)
  await user.click(await screen.findByRole('link', { name: 'Результаты атлета Иван Иванов' }))
  expect(await screen.findByText('Выполнено раундов: 0 · Дополнительных повторений: 8')).toBeInTheDocument()
  expect(screen.getByText('Пол: Мужской · Возраст: 27 лет')).toBeInTheDocument()
  expect(screen.getByText('Не RX')).toBeInTheDocument()
  expect(screen.getByText('1. Приседания')).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Результаты по этапу' }))
  expect(await screen.findByText('Результат не указан')).toBeInTheDocument()
  expect(screen.getByText('Пол: Мужской · Возраст: 27 лет')).toBeInTheDocument()
  expect(screen.getByText('Анна Петрова')).toBeInTheDocument()
  expect(get).toHaveBeenCalledWith(byAthlete, { signal: expect.any(AbortSignal) })
  expect(get).toHaveBeenCalledWith(byStage, { signal: expect.any(AbortSignal) })
})

it('показывает сохранённые результаты EMOM, даже если у другого атлета в черновике нет минут', async () => {
  const stage = demoWorkout.stages[1]
  vi.spyOn(http, 'get').mockImplementation(async path => {
    if (path === `/v1/trainers/workouts/${workoutId}/complexes/${stage.id}/results`) return { data: {
      workoutId,
      complexId: stage.id,
      format: 'EMOM',
      athletes: [
        { athleteId, athleteName: 'Иван Иванов', status: 'COMPLETED', result: { completedMinutes: 0 } },
        { athleteId: 'other', athleteName: 'Анна Петрова', status: 'COMPLETED', result: { elapsedSeconds: 240 } },
      ],
    } }
    if (path === `/v1/workouts/${workoutId}`) return { data: {
      id: workoutId, title: demoWorkout.title, complexes: [{ ...stage, workoutStage: stage.format }],
    } }
    throw new Error(`Unexpected GET ${path}`)
  })

  setup(trainerResultsApi, stageResultsPath(workoutId, stage.id))
  const rows = within(await screen.findByRole('region', { name: 'Результаты атлетов' })).getAllByRole('listitem')
  expect(rows[0]).toHaveTextContent('Иван Иванов')
  expect(rows[0]).toHaveTextContent('Полностью выполнено минут: 0')
  expect(rows[1]).toHaveTextContent('Анна Петрова')
  expect(rows[1]).toHaveTextContent('Результат не указан')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('не подменяет сбой API пустыми результатами или демонстрационными данными', async () => {
  vi.spyOn(http, 'get').mockRejectedValue(httpError(503))
  setup(trainerResultsApi)
  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить результаты')
  expect(screen.queryByText('Результат не указан')).not.toBeInTheDocument()
  expect(screen.queryByText('Иван Иванов')).not.toBeInTheDocument()
})

it('не выводит кнопки результатов при отсутствии назначенных атлетов', async () => {
  const api = apiMock()
  vi.mocked(api.getAthletes).mockResolvedValue([])
  setup(api, `/workouts/${workoutId}`)
  expect(await screen.findByText('Нет атлетов с доступными результатами')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Результаты/ })).not.toBeInTheDocument()
})

it('не запрашивает результаты и не добавляет ссылки в карточке атлета', async () => {
  auth.role = 'ATHLETE'
  const { api } = setup(apiMock(), `/workouts/${workoutId}`)
  expect(await screen.findByRole('heading', { name: demoWorkout.title })).toBeInTheDocument()
  expect(api.getAthletes).not.toHaveBeenCalled()
  expect(screen.queryByRole('link', { name: /Результаты/ })).not.toBeInTheDocument()
})

it('после отказа в доступе к списку назначений скрывает ссылки и оставляет карточку', async () => {
  const api = apiMock()
  const { client } = setup(api, `/workouts/${workoutId}`)
  await screen.findByRole('link', { name: 'Результаты атлета Иван Иванов' })
  vi.mocked(api.getAthletes).mockRejectedValue(httpError(403))
  await act(async () => { await client.refetchQueries({ queryKey: ['trainer-results'] }) })
  expect(await screen.findByRole('alert')).toHaveTextContent('Нет доступа')
  expect(screen.queryByText('Иван Иванов')).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Результаты/ })).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: demoWorkout.title })).toBeInTheDocument()
})
