import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { ACCESS_TOKEN_KEY } from '../../../api/http'
import { workoutExecutionApi } from './workoutExecutionApi'
import { WorkoutExecutionActions } from './WorkoutExecutionActions'

const workout = {
  id: 'w', title: 'Тест', status: 'READY', instanceStatus: 'NEW' as const,
  description: null, durationSeconds: null, materials: [],
  stages: [{
    id: 'first', format: 'WOD', complexFormat: 'FOR_TIME', timeLimitSeconds: 60,
    intervalSeconds: null, targetRounds: 1, rounds: [],
  }],
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.removeItem(ACCESS_TOKEN_KEY)
})

function openCard(instanceStatus: 'IN_PROGRESS' | 'NEW' = 'NEW') {
  const client = new QueryClient()
  const expired = vi.fn()
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={['/workouts/w']}>
      <Routes>
        <Route path="/workouts/w" element={<>
          <Link to="/profile">Профиль</Link>
          <WorkoutExecutionActions workout={{ ...workout, instanceStatus }} accountKey="a:ATHLETE" onSessionExpired={expired} />
        </>} />
        <Route path="/profile" element={<h1>Мой профиль</h1>} />
        <Route path="*" element={<h1>Другая страница</h1>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>)
  return { client, expired }
}

it.each(['201', '401'])('игнорирует поздний %s старта после ухода в профиль', async status => {
  let finish!: () => void
  vi.spyOn(workoutExecutionApi, 'start').mockImplementation(() => new Promise((resolve, reject) => {
    finish = () => status === '201' ? resolve({ complexes: [] }) : reject({ isAxiosError: true, response: { status: 401 } })
  }))
  const { client, expired } = openCard()
  fireEvent.click(screen.getByText('Начать тренировку'))
  await waitFor(() => expect(finish).toBeDefined())
  fireEvent.click(screen.getByText('Профиль'))
  await act(async () => finish())
  await waitFor(() => expect(client.isMutating()).toBe(0))
  expect(expired).not.toHaveBeenCalled()
  expect(screen.getByText('Мой профиль')).toBeInTheDocument()
  expect(client.getQueryData(['workout-execution', 'a:ATHLETE', 'w'])).toBeUndefined()
})

it.each([true, false])('обрабатывает 401 только в исходной сессии (смена сессии — %s)', async changed => {
  let finish!: () => void
  vi.spyOn(workoutExecutionApi, 'start').mockImplementation(() => new Promise((_, reject) => {
    finish = () => reject({ isAxiosError: true, response: { status: 401 } })
  }))
  const { client, expired } = openCard()
  fireEvent.click(screen.getByText('Начать тренировку'))
  await waitFor(() => expect(finish).toBeDefined())
  if (changed) localStorage.setItem(ACCESS_TOKEN_KEY, 'next')
  await act(async () => finish())
  await waitFor(() => expect(client.isMutating()).toBe(0))
  expect(expired).toHaveBeenCalledTimes(changed ? 0 : 1)
})

it('не открывает копию после ухода во время обновления карточки', async () => {
  const { client } = openCard()
  vi.spyOn(workoutExecutionApi, 'copy').mockResolvedValue('copy')
  let finish!: () => void
  vi.spyOn(client, 'invalidateQueries').mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  fireEvent.click(screen.getByText('Скопировать тренировку'))
  await waitFor(() => expect(finish).toBeDefined())
  fireEvent.click(screen.getByText('Профиль'))
  await act(async () => finish())
  await waitFor(() => expect(client.isMutating()).toBe(0))
  expect(screen.getByText('Мой профиль')).toBeInTheDocument()
})

it('не сбрасывает новое выполнение при позднем ответе отмены', async () => {
  const { client } = openCard('IN_PROGRESS')
  let finish!: () => void
  vi.spyOn(workoutExecutionApi, 'cancel').mockImplementation(() => new Promise(resolve => { finish = resolve }))
  fireEvent.click(screen.getByText('Отменить тренировку'))
  const dialog = await screen.findByRole('tooltip')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Отменить тренировку' }))
  await waitFor(() => expect(finish).toBeDefined())
  fireEvent.click(screen.getByText('Профиль'))
  const key = ['workout-execution', 'a:ATHLETE', 'w']
  client.setQueryData(key, 'new')
  await act(async () => finish())
  await waitFor(() => expect(client.isMutating()).toBe(0))
  expect(client.getQueryData(key)).toBe('new')
})
