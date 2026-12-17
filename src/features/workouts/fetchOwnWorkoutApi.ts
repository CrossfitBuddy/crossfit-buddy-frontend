import { api } from '../../api/http'
import { getApiErrorStatus } from '../../api/session'
import { catalogApi } from '../exercises/catalogApi'
import { mapWorkoutEditResponseToDraft, workoutEditResponseSchema } from './ownWorkoutResponse'
import { restoreEquipmentValues } from '../exercises/equipmentValues'
import { getStageRounds, type WorkoutDraft } from './workoutDraft'

export type FetchOwnWorkoutApi = {
  fetchOwnWorkout: (id: string, signal?: AbortSignal) => Promise<WorkoutDraft>
}

export async function fetchWorkoutEditResponse(id: string, signal?: AbortSignal) {
  const { data } = await api.get<unknown>(`/v1/workouts/${encodeURIComponent(id)}/edit`, { signal })
  const parsed = workoutEditResponseSchema.safeParse(data)
  if (!parsed.success) {
    throw new Error('Сервер не предоставил поддерживаемые данные для редактирования тренировки.')
  }
  return parsed.data
}

export const fetchOwnWorkoutApi: FetchOwnWorkoutApi = {
  async fetchOwnWorkout(id, signal) {
    const draft = mapWorkoutEditResponseToDraft(await fetchWorkoutEditResponse(id, signal))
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
