import type { WorkoutDetails } from './types'

/** Проверка для карточки, загруженной с активной ролью ATHLETE. */
export function canAthleteEditWorkout({ type, status, actions }: WorkoutDetails) {
  if (type !== 'OWN' && type !== 'SHARED') return false
  if (status != null && status !== 'DRAFT' && status !== 'READY') return false
  if (actions) return actions.canEdit
  // GET карточки показывает атлету OWN и неопубликованный SHARED только при владении.
  return status === 'DRAFT' || (type === 'OWN' && status === 'READY')
}
