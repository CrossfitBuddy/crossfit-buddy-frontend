import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { patchWorkoutDraft, patchWorkoutStage, resetWorkoutDraft } from '../features/workouts/workoutDraft'
import { WorkoutCreatePage } from './WorkoutCreatePage'

beforeEach(() => resetWorkoutDraft())

it('кнопка сохранения неактивна до заполнения WOD', () => {
  render(
    <MemoryRouter>
      <WorkoutCreatePage />
    </MemoryRouter>,
  )
  expect(screen.getByRole('button', { name: 'Сохранить' })).toBeDisabled()
  expect(screen.getByText(/этап WOD/i)).toBeInTheDocument()
})

it('показывает ошибку дробного числа раундов и разрешает сохранение после исправления', async () => {
  const user = userEvent.setup()
  patchWorkoutDraft({ datetime: '2026-12-04T10:00:00+07:00' })
  patchWorkoutStage(2, {
    format: 'FOR_TIME', params: { targetRounds: 5 },
    round: [{ key: '1', exerciseId: '60fdbba6-0f4a-4dda-9332-f10a5e35ea55', parameters: {} }],
  })
  render(<MemoryRouter><WorkoutCreatePage /></MemoryRouter>)
  const save = screen.getByRole('button', { name: 'Сохранить' })
  expect(save).toBeEnabled()

  const rounds = screen.getByRole('spinbutton', { name: 'Раундов' })
  await user.clear(rounds)
  await user.type(rounds, '1.5')
  await user.tab()
  expect(rounds).toHaveAttribute('aria-invalid', 'true')
  expect(rounds).toHaveAccessibleDescription('Введите целое число раундов.')
  expect(screen.getByRole('alert')).toHaveTextContent('Введите целое число раундов.')
  expect(save).toBeDisabled()

  await user.clear(rounds)
  await user.type(rounds, '2')
  expect(rounds).toHaveAttribute('aria-invalid', 'false')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(save).toBeEnabled()
})
