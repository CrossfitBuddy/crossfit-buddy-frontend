import { Dumbbell, History, House, Layers, ListChecks, UserRound, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { ExerciseCatalog } from '../features/exercises/ExerciseCatalog'
import { AdminExerciseList } from '../features/exercises/AdminExerciseList'
import { RoundRoute } from '../features/exercises/RoundRoute'
import { FormatsScreen } from '../features/formats/FormatsScreen'
import { WorkoutExecutionPage } from '../features/workouts/execution/WorkoutExecutionPage'
import { SubscriptionsPage } from '../features/subscriptions/SubscriptionsPage'
import { WorkoutsPage } from '../features/workouts/WorkoutsPage'
import { TrainerResultsPage } from '../features/workouts/results/TrainerResultsPage'
import { DashboardPage } from '../pages/DashboardPage'
import { ExerciseEditorPage } from '../pages/ExerciseEditorPage'
import { PlaceholderPage } from '../pages/PlaceholderPage'
import { WorkoutCreatePage } from '../pages/WorkoutCreatePage'
import { WorkoutEditPage } from '../pages/WorkoutEditPage'
import { ProfilePage } from '../pages/ProfilePage'
import { useAuth } from './auth/useAuth'
import type { UserRole } from './auth/types'

export type AppRoute = {
  path: string
  title: string
  roles: UserRole[]
  element: ReactNode
  icon?: LucideIcon
}

const allRoles: UserRole[] = ['ATHLETE', 'TRAINER', 'ADMIN']

function ExercisesEntry() {
  const { activeRole } = useAuth()
  if (activeRole === 'ADMIN') return <AdminExerciseList />
  return <ExerciseCatalog />
}

export const appRoutes: AppRoute[] = [
  { path: '/', title: 'Главная', roles: allRoles, element: <DashboardPage />, icon: House },
  { path: '/workouts', title: 'Тренировки', roles: ['ATHLETE', 'TRAINER'], element: <WorkoutsPage />, icon: Dumbbell },
  { path: '/workouts/new', title: 'Новая тренировка', roles: ['ATHLETE', 'TRAINER'], element: <WorkoutCreatePage /> },
  { path: '/workouts/:workoutId/execution', title: 'Выполнение тренировки', roles: ['ATHLETE'], element: <WorkoutExecutionPage /> },
  { path: '/workouts/:workoutId', title: 'Тренировка', roles: allRoles, element: <WorkoutsPage /> },
  { path: '/workouts/:workoutId/results/athletes/:athleteId', title: 'Результаты атлета', roles: ['TRAINER'], element: <TrainerResultsPage mode="athlete" /> },
  { path: '/workouts/:workoutId/results/stages/:stageId', title: 'Результаты этапа', roles: ['TRAINER'], element: <TrainerResultsPage mode="stage" /> },
  {
    path: '/workouts/:workoutId/edit',
    title: 'Редактирование тренировки',
    roles: ['ATHLETE', 'TRAINER'],
    element: <WorkoutEditPage />,
  },
  { path: '/history', title: 'История', roles: ['ATHLETE'], element: <PlaceholderPage title="История" />, icon: History },
  { path: '/athletes', title: 'Атлеты', roles: ['TRAINER'], element: <SubscriptionsPage />, icon: Users },
  { path: '/trainers', title: 'Тренеры', roles: ['ATHLETE'], element: <SubscriptionsPage /> },
  { path: '/exercises', title: 'Упражнения', roles: allRoles, element: <ExercisesEntry />, icon: ListChecks },
  { path: '/exercises/new', title: 'Новое упражнение', roles: ['ADMIN'], element: <ExerciseEditorPage /> },
  { path: '/exercises/:id/edit', title: 'Редактирование упражнения', roles: ['ADMIN'], element: <ExerciseEditorPage /> },
  { path: '/round', title: 'Раунд', roles: ['ATHLETE', 'TRAINER'], element: <RoundRoute /> },
  { path: '/formats', title: 'Форматы', roles: ['ADMIN'], element: <FormatsScreen />, icon: Layers },
  { path: '/profile', title: 'Профиль', roles: allRoles, element: <ProfilePage />, icon: UserRound },
]

export const getMenuItems = (role: UserRole) =>
  appRoutes.filter((route) => route.icon && route.roles.includes(role))
