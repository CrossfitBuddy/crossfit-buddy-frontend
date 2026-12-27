import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { patchWorkoutDraft, patchWorkoutStage, resetWorkoutDraft, setStageRound } from '../features/workouts/workoutDraft'
import { WorkoutCreatePage } from './WorkoutCreatePage'

vi.mock('../app/auth/useAuth', () => ({
  useAuth: () => ({ signOut: vi.fn(), user: { id: 'athlete' }, activeRole: 'ATHLETE' }),
}))

beforeEach(() => resetWorkoutDraft())

it('кнопка сохранения неактивна до заполнения WOD', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <WorkoutCreatePage />
    </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.getByRole('button', { name: 'Сохранить' })).toBeDisabled()
  expect(screen.getByText(/этап WOD/i)).toBeInTheDocument()
})

it('показывает сумму повторений For Time только для чтения и пересчитывает её при изменении раундов', async () => {
  const user = userEvent.setup()
  const round = [{ key: '1', exerciseId: '60fdbba6-0f4a-4dda-9332-f10a5e35ea55', parameters: {} }]
  patchWorkoutDraft({ datetime: '2026-12-04T10:00:00+07:00' })
  patchWorkoutStage(2, { format: 'FOR_TIME', params: { targetRounds: 1 }, round })
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><WorkoutCreatePage /></MemoryRouter></QueryClientProvider>)
  const save = screen.getByRole('button', { name: 'Сохранить' })
  const total = screen.getByRole('spinbutton', { name: 'Раундов' })
  expect(total).toHaveDisplayValue('1')

  act(() => setStageRound(2, round, 1))
  expect(total).toHaveDisplayValue('2')
  expect(total).toHaveAttribute('readonly')
  await user.type(total, '7')
  expect(total).toHaveDisplayValue('2')

  const first = screen.getByLabelText('Повторений раунда 1')
  const second = screen.getByLabelText('Повторений раунда 2')
  await user.clear(first)
  expect(save).toBeDisabled()
  await user.type(first, '1.5')
  expect(first).toHaveAttribute('aria-invalid', 'true')
  expect(total).toHaveDisplayValue('')
  expect(save).toBeDisabled()
  await user.clear(first)
  await user.type(first, '3')
  await user.clear(second)
  await user.type(second, '2')
  expect(total).toHaveDisplayValue('5')
  expect(save).toBeEnabled()

  await user.click(screen.getByRole('button', { name: 'Удалить раунд 2' }))
  expect(total).toHaveDisplayValue('3')
  expect(save).toBeEnabled()
})

it.each(['0', '-1', '2147483648'])('блокирует сохранение For Time при замене выделенного числа повторений на %s', async (value) => {
  const user = userEvent.setup()
  const round = [{ key: '1', exerciseId: '60fdbba6-0f4a-4dda-9332-f10a5e35ea55', parameters: {} }]
  patchWorkoutDraft({ datetime: '2026-12-04T10:00:00+07:00' })
  patchWorkoutStage(2, { format: 'FOR_TIME', round, roundRepeatCount: 3, additionalRounds: [{ repeatCount: 2, round }] })
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><WorkoutCreatePage /></MemoryRouter></QueryClientProvider>)
  const first = screen.getByLabelText('Повторений раунда 1')
  const total = screen.getByLabelText('Раундов')
  const save = screen.getByRole('button', { name: 'Сохранить' })
  expect(total).toHaveDisplayValue('5')
  expect(save).toBeEnabled()

  await user.click(first)
  await user.keyboard('{Control>}a{/Control}')
  await user.paste(value)
  expect(first).toHaveDisplayValue(value)
  expect(first).toHaveAttribute('aria-invalid', 'true')
  expect(first).toHaveAccessibleDescription(/Введите целое число повторений/)
  expect(total).toHaveDisplayValue('')
  expect(save).toBeDisabled()

  await user.tab()
  expect(save).toBeDisabled()
  await user.clear(first)
  await user.type(first, '4')
  expect(first).toHaveAttribute('aria-invalid', 'false')
  expect(total).toHaveDisplayValue('6')
  expect(save).toBeEnabled()
})
