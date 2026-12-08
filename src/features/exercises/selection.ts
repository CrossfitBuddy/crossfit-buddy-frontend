import { useSyncExternalStore } from 'react'
import type { Exercise } from './catalog'
import { resetCatalogSearch } from './catalogSearch'
import { cloneEquipmentValues, type EquipmentSelection } from './equipmentValues'
import { metricParameterKey } from './metricParameters'

export type SelectedExercise = {
  key: string
  exerciseId: string
  exercise?: Exercise
}

export type RoundExercise = SelectedExercise & {
  parameters: Record<string, number>
  notes?: string | null
  equipmentValues?: EquipmentSelection[]
}

type SelectionState = {
  pending: SelectedExercise[]
  round: RoundExercise[]
}

let nextKey = 1
let state: SelectionState = { pending: [], round: [] }
const listeners = new Set<() => void>()

const emit = (next: SelectionState) => {
  state = next
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getSelection = () => state

export const resetSelection = () => {
  nextKey = 1
  resetCatalogSearch()
  emit({ pending: [], round: [] })
}

export const loadRoundIntoSelection = (round: RoundExercise[]) => {
  const maxKey = round.reduce((max, item) => Math.max(max, Number(item.key) || 0), 0)
  nextKey = maxKey + 1
  emit({ pending: [], round: round.map((item) => ({ ...item, parameters: { ...item.parameters },
    ...(item.equipmentValues ? { equipmentValues: cloneEquipmentValues(item.equipmentValues) } : {}),
  })) })
}

export const addExercise = (exercise: string | Exercise) => {
  const item: SelectedExercise = typeof exercise === 'string'
    ? { key: String(nextKey++), exerciseId: exercise }
    : { key: String(nextKey++), exerciseId: exercise.id, exercise: { ...exercise } }
  emit({ ...state, pending: [...state.pending, item] })
}

export const removePendingAt = (index: number) => {
  emit({ ...state, pending: state.pending.filter((_, itemIndex) => itemIndex !== index) })
}

export const removeLastPending = (exerciseId: string) => {
  let index = -1
  state.pending.forEach((item, itemIndex) => {
    if (item.exerciseId === exerciseId) index = itemIndex
  })
  if (index >= 0) removePendingAt(index)
}

export const movePending = (index: number, direction: -1 | 1) => {
  const target = index + direction
  if (target < 0 || target >= state.pending.length) return
  const pending = state.pending.slice()
  const [item] = pending.splice(index, 1)
  pending.splice(target, 0, item)
  emit({ ...state, pending })
}

export const confirmSelection = () => {
  const added = state.pending.map((item) => ({ ...item, parameters: {} }))
  emit({ pending: [], round: [...state.round, ...added] })
}

export const removeRoundExercise = (key: string) => {
  emit({ ...state, round: state.round.filter((item) => item.key !== key) })
}

export const updateRoundParameter = (key: string, parameterId: string, value: number | null) => {
  const round = state.round.map((item) => {
    if (item.key !== key) return item
    const parameters = { ...item.parameters }
    const definition = item.exercise?.parameters?.find(parameter => parameter.id === parameterId || metricParameterKey(parameter) === parameterId)
    if (definition) {
      delete parameters[definition.id]
      delete parameters[metricParameterKey(definition)]
    }
    if (value === null) delete parameters[parameterId]
    else parameters[parameterId] = value
    return { ...item, parameters }
  })
  emit({ ...state, round })
}

export const useSelection = () => useSyncExternalStore(subscribe, getSelection, getSelection)

export const updateRoundEquipment = (key: string, equipmentValues: EquipmentSelection[]) => {
  emit({ ...state, round: state.round.map(item => item.key === key ? { ...item, equipmentValues: cloneEquipmentValues(equipmentValues) } : item) })
}

export const updateRoundEquipmentProperty = (key: string, equipmentId: string, propertyId: string, value: number | null) => {
  const item = state.round.find(entry => entry.key === key)
  if (!item) return
  updateRoundEquipment(key, (item.equipmentValues ?? []).map(equipment => {
    if (equipment.equipmentId !== equipmentId) return equipment
    const propertyValues = equipment.propertyValues.filter(property => property.propertyId !== propertyId)
    if (value !== null) propertyValues.push({ propertyId, value })
    return { ...equipment, propertyValues }
  }))
}
