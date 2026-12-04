import { beforeEach, expect, it, vi } from 'vitest'
import { api } from '../../api/http'
import { equipmentApi } from './equipmentApi'
import { equipmentDefinitions, equipmentExerciseId } from '../../test/equipmentFixture'
vi.mock('../../api/http', () => ({ api: { get: vi.fn() } }))
beforeEach(() => vi.resetAllMocks())
it('получает оборудование упражнения по ID, сохраняя ID, типы и единицы свойств', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { id: equipmentExerciseId, name: 'Упражнение', description: 'Описание упражнения', category: 'STRENGTH', exerciseEquipments: equipmentDefinitions.map(equipment => ({
    id: equipment.id, name: equipment.name, equipmentProperties: equipment.parameters.map(property => ({
      id: property.id, name: property.name, unit: property.unit, metricsValueType: property.valueType === 'DECIMAL' ? 'FLOAT' : 'INTEGER',
    })),
  })) } })
  const signal = new AbortController().signal
  await expect(equipmentApi.getForExercise(equipmentExerciseId, signal)).resolves.toEqual(equipmentDefinitions)
  expect(api.get).toHaveBeenCalledExactlyOnceWith(`/v1/general-exercises/${equipmentExerciseId}`, { signal })
})
it('не превращает некорректный ответ в пустой список', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { equipment: [] } })
  await expect(equipmentApi.getForExercise(equipmentExerciseId)).rejects.toThrow('некорректные данные упражнения')
})
