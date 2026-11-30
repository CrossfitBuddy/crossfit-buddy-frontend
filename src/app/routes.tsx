import { Dumbbell, History, House, Layers, ListChecks, UserRound, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { ExerciseCatalog } from '../features/exercises/ExerciseCatalog'
import { AdminExerciseList } from '../features/exercises/AdminExerciseList'
import { RoundEditorPage } from '../features/exercises/RoundEditorPage'
import { FormatsScreen } from '../features/formats/FormatsScreen'
import { DashboardPage } from '../pages/DashboardPage'
import { ExerciseEditorPage } from '../pages/ExerciseEditorPage'
import { PlaceholderPage } from '../pages/PlaceholderPage'
import { ProfilePage } from '../pages/ProfilePage'
import { useAuth } from './auth/useAuth'
import { WorkoutsPage } from '../features/workouts/WorkoutsPage'
import { SubscriptionsPage } from '../features/subscriptions/SubscriptionsPage'
import { subscriptionsPreviewEnabled } from '../features/subscriptions/subscriptionsPreview'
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
  { path: '/workouts/:workoutId', title: 'Тренировка', roles: allRoles, element: <WorkoutsPage /> },
  { path: '/history', title: 'История', roles: ['ATHLETE'], element: <PlaceholderPage title="История" />, icon: History },
  { path: '/athletes', title: 'Атлеты', roles: ['TRAINER'], element: subscriptionsPreviewEnabled ? <SubscriptionsPage /> : <PlaceholderPage title="Атлеты" />, icon: Users },
  ...(subscriptionsPreviewEnabled ? [
    { path: '/trainers', title: 'Тренеры', roles: ['ATHLETE'] as UserRole[], element: <SubscriptionsPage /> },
  ] : []),
  { path: '/exercises', title: 'Упражнения', roles: allRoles, element: <ExercisesEntry />, icon: ListChecks },
  { path: '/exercises/new', title: 'Новое упражнение', roles: ['ADMIN'], element: <ExerciseEditorPage /> },
  { path: '/exercises/:id/edit', title: 'Редактирование упражнения', roles: ['ADMIN'], element: <ExerciseEditorPage /> },
  { path: '/round', title: 'Раунд', roles: ['ATHLETE', 'TRAINER'], element: <RoundEditorPage /> },
  { path: '/formats', title: 'Форматы', roles: ['ADMIN'], element: <FormatsScreen />, icon: Layers },
  { path: '/profile', title: 'Профиль', roles: allRoles, element: <ProfilePage />, icon: UserRound },
]

export const getMenuItems = (role: UserRole) =>
  appRoutes.filter((route) => route.icon && route.roles.includes(role))
