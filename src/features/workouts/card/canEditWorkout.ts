import type { WorkoutDetails } from './types'

/** Проверка для карточки, загруженной с активной ролью ATHLETE. */
export function canAthleteEditWorkout({ type, status, actions }: WorkoutDetails): boolean | null {
  if (type !== 'OWN' && type !== 'SHARED') return false
  if (status != null && status !== 'DRAFT' && status !== 'READY') return false
  if (actions) return actions.canEdit
  // Опубликованный SHARED виден и участнику. GET /edit проверяет автора на сервере.
  if (type === 'SHARED' && status === 'READY') return null
  return status === 'DRAFT' || (type === 'OWN' && status === 'READY')
}
