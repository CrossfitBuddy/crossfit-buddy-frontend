import { beforeEach, expect, it, vi } from 'vitest'
import { api } from '../../api/http'
import { ownWorkoutFixture, ownWorkoutId, workoutExerciseId, workoutOwnerId } from '../../test/ownWorkoutFixture'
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
  const draft = await fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId, signal, workoutOwnerId)
  expect(catalogApi.getExercise).toHaveBeenCalledExactlyOnceWith(workoutExerciseId, signal)
  expect(draft.stages[2].round).toHaveLength(2)
  expect(draft.stages[2].round[0].exercise?.name).toBe('Упражнение из API')
  expect(draft.stages[2].round[1].parameters.repetitions).toBe(8)
})

it.each([
  { type: 'ASSIGNED' }, { type: 'SHARED', createdBy: 'fa15ca7b-8f36-4f3e-b71b-3370c790be26' },
  { status: 'IN_PROGRESS' }, { status: 'COMPLETED' }, { status: 'CANCELLED' }, { status: undefined }, { createdBy: undefined },
])('не открывает форму без подтверждённых данных владельца и запланированного состояния: %j', async (patch) => {
  vi.mocked(api.get).mockResolvedValue({ data: { ...ownWorkoutFixture(), ...patch } })
  await expect(fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId, undefined, workoutOwnerId)).rejects.toMatchObject({ status: 403 })
  expect(catalogApi.getExercise).not.toHaveBeenCalled()
})

it.each(['DRAFT', 'READY'])('разрешает владельцу shared-тренировки в статусе %s загрузить данные', async (status) => {
  vi.mocked(api.get).mockResolvedValue({ data: { ...ownWorkoutFixture(), type: 'SHARED', status } })
  await expect(fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId, undefined, workoutOwnerId)).resolves.toMatchObject({ name: 'Из API' })
})

it('не подменяет отсутствие edit-контракта вымышленными значениями', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { id: ownWorkoutId, title: 'Просмотр', complexes: [] } })
  await expect(fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId, undefined, workoutOwnerId)).rejects.toThrow('поддерживаемые данные')
})

it('не теряет упражнение при ошибке каталога', async () => {
  vi.mocked(catalogApi.getExercise).mockRejectedValue(new Error('HTTP 404'))
  await expect(fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId, undefined, workoutOwnerId)).rejects.toThrow('Не удалось загрузить упражнения')
})


it('загружает упражнения дополнительных раундов без потери их структуры', async () => {
  const response = ownWorkoutFixture()
  response.stages[0].rounds.push({ position: 2, repeatCount: 3, exercises: [
    { parameters: { exerciseId: workoutExerciseId, repetitions: 24, notes: 'Дополнительный раунд' } },
  ] })
  vi.mocked(api.get).mockResolvedValue({ data: response })
  const result = await fetchOwnWorkoutApi.fetchOwnWorkout(ownWorkoutId, undefined, workoutOwnerId)
  expect(catalogApi.getExercise).toHaveBeenCalledTimes(1)
  const group = result.stages[2].additionalRounds![0]
  expect(group.repeatCount).toBe(3)
  expect(group.round[0].exercise?.name).toBe('Упражнение из API')
  expect(group.round[0].parameters.repetitions).toBe(24)
})
