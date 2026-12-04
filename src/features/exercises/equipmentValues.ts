import { z } from 'zod'
import type { CatalogEquipment, CatalogParameter } from './catalog'

export const equipmentValuesSchema = z.array(z.object({
  equipmentId: z.uuid(),
  propertyValues: z.array(z.object({ propertyId: z.uuid(), value: z.number().finite() })),
}))
export type EquipmentValueDTO = z.infer<typeof equipmentValuesSchema>[number]
export type EquipmentSelection = EquipmentValueDTO & {
  definition?: CatalogEquipment
  unavailable?: boolean
  savedPropertyIds?: readonly string[]
}

export const cloneEquipmentValues = (values: EquipmentSelection[] = []) => values.map(value => ({
  ...value, propertyValues: value.propertyValues.map(property => ({ ...property })),
}))

export function restoreEquipmentValues(values: EquipmentValueDTO[], definitions: CatalogEquipment[]): EquipmentSelection[] {
  return cloneEquipmentValues(values).map(value => ({
    ...value, definition: definitions.find(definition => definition.id === value.equipmentId),
    unavailable: !definitions.some(definition => definition.id === value.equipmentId),
    savedPropertyIds: value.propertyValues.map(property => property.propertyId),
  }))
}

export function equipmentPropertyError(parameter: CatalogParameter, value: number | undefined) {
  if (value === undefined) return 'Укажите значение.'
  if (!Number.isFinite(value)) return 'Введите число.'
  if (parameter.valueType === 'INTEGER' && !Number.isInteger(value)) return 'Введите целое число.'
  if (parameter.min !== undefined && value < parameter.min) return `Минимальное значение: ${parameter.min}.`
  if (parameter.max !== undefined && value > parameter.max) return `Максимальное значение: ${parameter.max}.`
  return undefined
}

export function equipmentSelectionError(selection: EquipmentSelection) {
  if (!selection.definition || selection.unavailable) return 'Выбранный инвентарь недоступен. Обновите список или измените выбор.'
  const { parameters } = selection.definition
  if (new Set(selection.propertyValues.map(property => property.propertyId)).size !== selection.propertyValues.length) return 'Параметр инвентаря указан несколько раз.'
  if (selection.propertyValues.some(property => !parameters.some(parameter => parameter.id === property.propertyId))) return 'Набор параметров инвентаря изменился. Проверьте настройки.'
  for (const parameter of parameters) {
    const value = selection.propertyValues.find(property => property.propertyId === parameter.id)?.value
    // При редактировании API допускает пропуски, которые уже были в сохранённой тренировке.
    if (value === undefined && selection.savedPropertyIds && !selection.savedPropertyIds.includes(parameter.id)) continue
    const error = equipmentPropertyError(parameter, value)
    if (error) return error
  }
  return undefined
}

export function toEquipmentRequest(values: EquipmentSelection[] = []): EquipmentValueDTO[] {
  if (new Set(values.map(value => value.equipmentId)).size !== values.length) throw new Error('Инвентарь указан несколько раз.')
  return values.map(selection => {
    const error = equipmentSelectionError(selection)
    if (error) throw new Error(error)
    return { equipmentId: selection.equipmentId, propertyValues: selection.propertyValues.map(property => ({ ...property })) }
  })
}
