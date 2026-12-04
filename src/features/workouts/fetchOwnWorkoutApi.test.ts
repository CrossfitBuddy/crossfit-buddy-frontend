import { beforeEach, expect, it, vi } from 'vitest'
import { api } from '../../api/http'
import { ownWorkoutFixture, ownWorkoutId, workoutExerciseId } from '../../test/ownWorkoutFixture'
import { catalogApi } from '../exercises/catalogApi'
import { fetchOwnWorkoutApi } from './fetchOwnWorkoutApi'
import { equipmentDefinitions, kettlebellSelection } from '../../test/equipmentFixture'
import { toEquipmentRequest } from '../exercises/equipmentValues'
import { buildOwnWorkoutRequest } from './buildOwnWorkoutRequest'

vi.mock('../../api/http', () => ({ api: { get: vi.fn() } }))
vi.mock('../exercises/catalogApi', () => ({ catalogApi: { getExercise: vi.fn() } }))

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(api.get).mockResolvedValue({ data: ownWorkoutFixture() })
  vi.mocked(catalogApi.getExercise).mockResolvedValue({
    id: workoutExerciseId, name: 'Упражнение из API', category: 'Силовые', equipment: '', description: '',
    parameters: [{ id: 'repetitions', metricCode: 'repetitions', name: 'Повторения', valueType: 'INTEGER', unit: 'раз' }],
  })
})

it('восстанавливает инвентарь каждого повторного упражнения и отправляет его обратно без потери значений', async () => {
  const response = ownWorkoutFixture()
  const [first, second] = response.stages[0].rounds[0].exercises
  if (!('parameters' in first) || !('parameters' in second)) throw new Error('Expected fixture envelopes')
  first.parameters.equipmentValueDTO = toEquipmentRequest([kettlebellSelection(16.5)])
  second.parameters.equipmentValueDTO = toEquipmentRequest([kettlebellSelection(24)])
  vi.mocked(api.get).mockResolvedValue({ data: response })
  vi.mocked(catalogApi.getExercise).mockResolvedValue({
    id: workoutExerciseId, name: 'Упражнение из API', category: 'Силовые', equipment: 'Гиря', description: '', equipmentDetails: equipmentDefinitions,
  })
  const draft = await fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId, undefined, workoutOwnerId)
  const round = draft.stages[2].round
  expect(round.map(item => item.equipmentValues![0].propertyValues[0].value)).toEqual([24, 16.5])
  expect(round[0].equipmentValues![0].definition?.parameters[0].unit).toBe('кг')
  const saved = buildOwnWorkoutRequest(draft)!.stages[0].rounds[0].exercises
  expect(saved.map(item => item.equipmentValueDTO![0].propertyValues[0].value)).toEqual([24, 16.5])
})

it('один раз загружает метаданные повторного упражнения и сохраняет каждое вхождение', async () => {
  const signal = new AbortController().signal
  const draft = await fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId, signal)
  expect(api.get).toHaveBeenCalledExactlyOnceWith(`/v1/workouts/${ownWorkoutId}/edit`, { signal })
  expect(catalogApi.getExercise).toHaveBeenCalledExactlyOnceWith(workoutExerciseId, signal)
  expect(draft.stages[2].round).toHaveLength(2)
  expect(draft.stages[2].round[0].exercise?.name).toBe('Упражнение из API')
  expect(draft.stages[2].round[1].parameters.repetitions).toBe(8)
})

it.each([401, 403, 404, 409])('передаёт отказ сервера %i до загрузки упражнений', async (status) => {
  const error = { isAxiosError: true, response: { status } }
  vi.mocked(api.get).mockRejectedValue(error)
  await expect(fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId)).rejects.toBe(error)
  expect(catalogApi.getExercise).not.toHaveBeenCalled()
})

it('не подменяет отсутствие edit-контракта вымышленными значениями', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { id: ownWorkoutId, title: 'Просмотр', complexes: [] } })
  await expect(fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId)).rejects.toThrow('поддерживаемые данные')
})

it('не теряет упражнение при ошибке каталога', async () => {
  vi.mocked(catalogApi.getExercise).mockRejectedValue(new Error('HTTP 404'))
  await expect(fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId)).rejects.toThrow('Не удалось загрузить упражнения')
})

it('загружает упражнения дополнительных раундов без потери их структуры', async () => {
  const response = ownWorkoutFixture()
  response.stages[0].rounds.push({ repeatCount: 3, exercises: [
    { exerciseId: workoutExerciseId, repetitions: 24, notes: 'Дополнительный раунд' },
  ] })
  vi.mocked(api.get).mockResolvedValue({ data: response })
  const result = await fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId)
  expect(catalogApi.getExercise).toHaveBeenCalledTimes(1)
  const group = result.stages[2].additionalRounds![0]
  expect(group.repeatCount).toBe(3)
  expect(group.round[0].exercise?.name).toBe('Упражнение из API')
  expect(group.round[0].parameters.repetitions).toBe(24)
})
