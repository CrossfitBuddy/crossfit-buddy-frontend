import { api } from '../../api/http'
import { getApiErrorStatus } from '../../api/session'
import { catalogApi } from '../exercises/catalogApi'
import { restoreEquipmentValues } from '../exercises/equipmentValues'
import { CreateWorkoutError } from './createWorkoutTypes'
import { mapOwnWorkoutResponseToDraft, ownWorkoutResponseSchema } from './ownWorkoutResponse'
import { getStageRounds, type WorkoutDraft } from './workoutDraft'

export type FetchOwnWorkoutApi = {
  fetchOwnWorkout: (id: string, signal?: AbortSignal, accountId?: string) => Promise<WorkoutDraft>
}

export const fetchOwnWorkoutApi: FetchOwnWorkoutApi = {
  async fetchOwnWorkout(id, signal, accountId) {
    const { data } = await api.get<unknown>(`/v1/workouts/${encodeURIComponent(id)}`, { signal })
    const parsed = ownWorkoutResponseSchema.safeParse(data)
    if (!parsed.success || parsed.data.id !== id) {
      throw new Error('Сервер не предоставил поддерживаемые данные для редактирования тренировки.')
    }
    const workout = parsed.data
    if (!accountId || workout.createdBy !== accountId || !['OWN', 'SHARED'].includes(workout.type ?? '') || (workout.status !== 'READY' && workout.status !== 'DRAFT')) {
      throw new CreateWorkoutError(403, 'Редактирование этой тренировки недоступно.')
    }
    const draft = mapOwnWorkoutResponseToDraft(workout)
    const ids = [...new Set(draft.stages.flatMap((stage) => getStageRounds(stage).flatMap((round) => round.round.map((item) => item.exerciseId))))]
    try {
      const exercises = await Promise.all(ids.map((exerciseId) => catalogApi.getExercise(exerciseId, signal ?? new AbortController().signal)))
      const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]))
      for (const stage of draft.stages) {
        const hydrate = (items: typeof stage.round) => items.map((item) => {
          const exercise = byId.get(item.exerciseId)
          if (!exercise) throw new Error('Упражнение не найдено')
          return { ...item, exercise,
            ...(item.equipmentValues ? { equipmentValues: restoreEquipmentValues(item.equipmentValues, exercise.equipmentDetails ?? []) } : {}),
          }
        })
        stage.round = hydrate(stage.round)
        stage.additionalRounds = stage.additionalRounds?.map((round) => ({ ...round, round: hydrate(round.round) }))
      }
    } catch (error) {
      if (getApiErrorStatus(error) === 401 || signal?.aborted) throw error
      throw new Error('Не удалось загрузить упражнения тренировки. Попробуйте ещё раз.')
    }
    return draft
  },
}
