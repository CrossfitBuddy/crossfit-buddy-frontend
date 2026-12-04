import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { getWorkoutDraft, patchWorkoutDraft, resetWorkoutDraft } from '../../features/workouts/workoutDraft'
import { addExercise, getSelection, resetSelection } from '../../features/exercises/selection'
import { AuthProvider } from './AuthProvider'
import { useAuth } from './useAuth'
import { writeSession } from './sessionStorage'
import type { AuthSession } from './types'

const first: AuthSession = {
  accessToken: 'test-token-first', tokenType: 'Bearer', expiresAt: '2099-01-01T00:00:00Z',
  user: { id: 'first', email: 'first@example.com', displayName: 'Первый', roles: ['ATHLETE'], activeRole: 'ATHLETE' },
}
const second: AuthSession = { ...first, accessToken: 'test-token-second', user: { ...first.user, id: 'second', email: 'second@example.com' } }
const api = { account: async () => first.user, login: async () => second, switchRole: async () => second, addSecondRole: async () => first.user }

function SessionControls() {
  const { user, signOut, signIn } = useAuth()
  return <>
    <p>{user?.id ?? 'Нет сессии'}</p>
    <button onClick={signOut}>Выйти</button>
    <button onClick={() => void signIn('second@example.com', 'test-password')}>Войти другим</button>
  </>
}

beforeEach(() => {
  localStorage.clear()
  writeSession(first)
  resetWorkoutDraft()
  resetSelection()
})

it.each(['Выйти', 'Войти другим'])('очищает черновик и выбор упражнений при действии «%s»', async (action) => {
  const user = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient()}><AuthProvider api={api}><SessionControls /></AuthProvider></QueryClientProvider>)
  await screen.findByText('first')
  patchWorkoutDraft({ name: 'Данные первого пользователя', description: 'Личные заметки' })
  addExercise('burpee')
  await user.click(screen.getByRole('button', { name: action }))
  await screen.findByText(action === 'Выйти' ? 'Нет сессии' : 'second')
  expect(getWorkoutDraft().name).toBe('')
  expect(getWorkoutDraft().description).toBe('')
  expect(getSelection()).toEqual({ pending: [], round: [] })
})
