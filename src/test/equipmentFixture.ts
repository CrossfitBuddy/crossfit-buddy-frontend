import type { CatalogEquipment, Exercise } from '../features/exercises/catalog'
import type { EquipmentSelection } from '../features/exercises/equipmentValues'

export const equipmentExerciseId = 'c040af54-9f2d-4c7f-88c4-f2f6d69d6572'
export const kettlebellId = 'ae60463f-c36d-420b-99d8-6bad5bd762e9'
export const weightPropertyId = 'e6405272-7a17-4cb0-8d81-88bc946bc63f'
export const boxId = '0bde7ed4-e0f9-4bf3-a4e7-cd54b91c82db'
export const heightPropertyId = '9dbd6728-cd88-42f3-aa66-c4e74b35c578'
export const equipmentDefinitions: CatalogEquipment[] = [
  { id: kettlebellId, name: 'Гиря', parameters: [{ id: weightPropertyId, name: 'Вес гири', valueType: 'DECIMAL', unit: 'кг' }] },
  { id: boxId, name: 'Тумба', parameters: [{ id: heightPropertyId, name: 'Высота тумбы', valueType: 'INTEGER', unit: 'см' }] },
]
export const equipmentExercise: Exercise = {
  id: equipmentExerciseId, name: 'Упражнение с инвентарём', description: 'Проверка настроек инвентаря',
  category: 'Силовые', equipment: 'Гиря, Тумба', parameters: [], equipmentDetails: equipmentDefinitions,
}
export const kettlebellSelection = (weight: number): EquipmentSelection => ({
  equipmentId: kettlebellId, definition: equipmentDefinitions[0], propertyValues: [{ propertyId: weightPropertyId, value: weight }],
})
