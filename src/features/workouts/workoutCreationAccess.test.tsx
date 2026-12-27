import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { RoleGate } from '../../app/RoleGate'
import { appRoutes } from '../../app/routes'
import type { UserRole } from '../../app/auth/types'
import { DashboardPage } from '../../pages/DashboardPage'
import { WorkoutsPage } from './WorkoutsPage'
import { resetWorkoutDraft } from './workoutDraft'

const { auth } = vi.hoisted(() => ({
  auth: { user: { id: 'account' }, activeRole: 'ATHLETE' as UserRole, signOut: vi.fn() },
}))
vi.mock('../../app/auth/useAuth', () => ({ useAuth: () => auth }))
vi.mock('../../api/http', () => ({
  api: { get: vi.fn(async () => ({ data: { items: [], page: 0, totalPages: 0 } })) },
}))

beforeEach(() => resetWorkoutDraft())

it.each<UserRole>(['ATHLETE', 'TRAINER', 'ADMIN'])('показывает создание атлету и тренеру: %s', (role) => {
  auth.activeRole = role
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <DashboardPage />
        <WorkoutsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.queryAllByRole('button', { name: 'Создать тренировку' })).toHaveLength(role !== 'ADMIN' ? 2 : 0)
})

it.each<UserRole>(['ATHLETE', 'TRAINER', 'ADMIN'])('применяет серверное ограничение роли к прямому открытию формы: %s', (role) => {
  auth.activeRole = role
  const route = appRoutes.find((entry) => entry.path === '/workouts/new')!
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/workouts/new']}>
        <RoleGate roles={route.roles}>{route.element}</RoleGate>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.queryByRole('heading', { name: 'Новая тренировка' }) !== null).toBe(role !== 'ADMIN')
})

it.each<UserRole>(['ATHLETE', 'TRAINER', 'ADMIN'])('допускает атлета и тренера к маршруту редактирования: %s', role => {
  auth.activeRole = role
  const route = appRoutes.find(entry => entry.path === '/workouts/:workoutId/edit')!
  render(
    <MemoryRouter initialEntries={['/workouts/workout-id/edit']}>
      <RoleGate roles={route.roles}><h1>Форма редактирования</h1></RoleGate>
    </MemoryRouter>,
  )
  expect(screen.queryByRole('heading', { name: 'Форма редактирования' }) !== null).toBe(role !== 'ADMIN')
})
