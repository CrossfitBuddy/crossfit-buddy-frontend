import { useLayoutEffect } from 'react'
import { activateWorkoutDraft, getWorkoutDraftSource, useWorkoutDraft } from '../features/workouts/workoutDraft'
import { createOwnWorkoutApi, type CreateOwnWorkoutApi } from '../features/workouts/createOwnWorkoutApi'
import { WorkoutFormPage } from './WorkoutFormPage'

type WorkoutCreatePageProps = { createApi?: CreateOwnWorkoutApi }

export function WorkoutCreatePage({ createApi = createOwnWorkoutApi }: WorkoutCreatePageProps) {
  useWorkoutDraft()
  useLayoutEffect(() => { activateWorkoutDraft(null) }, [])
  if (getWorkoutDraftSource() !== null) return null
  return <WorkoutFormPage mode="create" heading="Новая тренировка" createApi={createApi} />
}
