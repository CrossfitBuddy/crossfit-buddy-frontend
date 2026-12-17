import type { CatalogEquipment } from './catalog'
import { catalogApi } from './catalogApi'

export const equipmentApi = {
  async getForExercise(id: string, signal?: AbortSignal): Promise<CatalogEquipment[]> {
    const exercise = await catalogApi.getExercise(id, signal ?? new AbortController().signal)
    if (exercise.id !== id) throw new Error('Сервер вернул инвентарь другого упражнения')
    return exercise.equipmentDetails ?? []
  },
}

export const equipmentQueryKey = (exerciseId: string) => ['exercise-equipment', exerciseId]
