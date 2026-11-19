import { createOwnWorkoutApi, type CreateOwnWorkoutApi } from '../features/workouts/createOwnWorkoutApi'
import { WorkoutFormPage } from './WorkoutFormPage'

type WorkoutCreatePageProps = { createApi?: CreateOwnWorkoutApi }

export function WorkoutCreatePage({ createApi = createOwnWorkoutApi }: WorkoutCreatePageProps) {
  return <WorkoutFormPage mode="create" heading="Новая тренировка" createApi={createApi} />
}
