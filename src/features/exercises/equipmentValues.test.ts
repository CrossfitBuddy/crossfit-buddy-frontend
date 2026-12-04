import { beforeEach, expect, it } from 'vitest'
import { equipmentDefinitions, kettlebellId, kettlebellSelection, weightPropertyId } from '../../test/equipmentFixture'
import { restoreEquipmentValues, toEquipmentRequest } from './equipmentValues'
import { loadRoundIntoSelection, getSelection, resetSelection, updateRoundEquipmentProperty, removeRoundExercise } from './selection'
import { toWorkoutExerciseRequest } from './metricParameters'

beforeEach(() => resetSelection())
it('передаёт только ID и значения внутри запроса упражнения', () => {
  const selection = kettlebellSelection(16.5)
  const request = toWorkoutExerciseRequest({ key: '1', exerciseId: 'exercise', parameters: { repetitions: 10 }, equipmentValues: [selection] })
  expect(request).toEqual({ exerciseId: 'exercise', repetitions: 10, metricValues: [], equipmentValues: [{ equipmentId: kettlebellId, propertyValues: [{ propertyId: weightPropertyId, value: 16.5 }] }] })
  expect(JSON.stringify(request)).not.toContain('definition')
})
it('сохраняет независимые значения у двух одинаковых упражнений и удаляет только выбранное', () => {
  const original = [kettlebellSelection(16)]
  loadRoundIntoSelection([
    { key: '1', exerciseId: 'same', parameters: {}, equipmentValues: original },
    { key: '2', exerciseId: 'same', parameters: {}, equipmentValues: original },
  ])
  updateRoundEquipmentProperty('1', kettlebellId, weightPropertyId, 24)
  expect(getSelection().round.map(item => item.equipmentValues![0].propertyValues[0].value)).toEqual([24, 16])
  expect(original[0].propertyValues[0].value).toBe(16)
  removeRoundExercise('1')
  expect(getSelection().round[0].equipmentValues![0].propertyValues[0].value).toBe(16)
})
it('восстанавливает ID, значения, названия и единицы без подбора по имени', () => {
  const dto = toEquipmentRequest([kettlebellSelection(0)])
  const restored = restoreEquipmentValues(dto, equipmentDefinitions)
  expect(restored[0].definition?.parameters[0].unit).toBe('кг')
  expect(toEquipmentRequest(restored)).toEqual(dto)
})
it('сохраняет неполный набор свойств из API и проверяет заполненные значения', () => {
  const [kettlebell, box] = equipmentDefinitions
  const definition = { ...kettlebell, parameters: [...kettlebell.parameters, ...box.parameters] }
  const dto = toEquipmentRequest([kettlebellSelection(0)])
  const restored = restoreEquipmentValues(dto, [definition])
  expect(toEquipmentRequest(restored)).toEqual(dto)
  restored[0].propertyValues.push({ propertyId: box.parameters[0].id, value: 1.5 })
  expect(() => toEquipmentRequest(restored)).toThrow('Введите целое число')
})

it('не разрешает очистить ранее заполненное свойство', () => {
  const restored = restoreEquipmentValues(toEquipmentRequest([kettlebellSelection(16)]), equipmentDefinitions)
  restored[0].propertyValues = []
  expect(() => toEquipmentRequest(restored)).toThrow('Укажите значение')
})

it('передаёт пустой список при явном удалении инвентаря', () => {
  expect(toWorkoutExerciseRequest({ key: '1', exerciseId: 'same', parameters: {}, equipmentValues: [] })).toEqual({ exerciseId: 'same', equipmentValues: [], metricValues: [] })
})
it.each([
  { ...kettlebellSelection(16), propertyValues: [] },
  { ...kettlebellSelection(16), propertyValues: [{ propertyId: weightPropertyId, value: NaN }] },
  { ...kettlebellSelection(16), propertyValues: [{ propertyId: 'unknown', value: 10 }] },
  { ...kettlebellSelection(16), definition: undefined },
  { ...kettlebellSelection(16), unavailable: true },
])('не отправляет незаполненные или устаревшие настройки', selection => {
  expect(() => toEquipmentRequest([selection])).toThrow()
})
it('не округляет дробное значение целочисленного свойства', () => {
  expect(() => toEquipmentRequest([{ equipmentId: equipmentDefinitions[1].id, definition: equipmentDefinitions[1], propertyValues: [{ propertyId: equipmentDefinitions[1].parameters[0].id, value: 50.5 }] }])).toThrow('Введите целое число')
})
