import type { WorkoutDetails } from './types'

function isPlanned({ type, status, instanceStatus }: WorkoutDetails) {
  return (type === 'OWN' || type === 'SHARED')
    && (status == null || status === 'DRAFT' || status === 'READY')
    && (instanceStatus == null || instanceStatus === 'NEW')
}

/** Проверка для карточки, загруженной с активной ролью ATHLETE. */
export function canAthleteEditWorkout(workout: WorkoutDetails): boolean | null {
  if (!isPlanned(workout)) return false
  const { type, status, actions } = workout
  if (actions) return actions.canEdit
  // Опубликованный SHARED виден и участнику. GET /edit проверяет автора на сервере.
  if (type === 'SHARED' && status === 'READY') return null
  return status === 'DRAFT' || (type === 'OWN' && status === 'READY')
}

export function canDeleteWorkout(workout: WorkoutDetails, sharedOwner: boolean) {
  if (!isPlanned(workout)) return false
  if (workout.actions) return workout.actions.canDelete
  if (workout.instanceStatus !== 'NEW') return false
  // OWN и неопубликованный SHARED сервер отдаёт только создателю.
  // У опубликованного SHARED авторство отдельно проверяет GET /edit.
  return workout.status === 'DRAFT'
    || (workout.status === 'READY' && (workout.type === 'OWN' || sharedOwner))
}
