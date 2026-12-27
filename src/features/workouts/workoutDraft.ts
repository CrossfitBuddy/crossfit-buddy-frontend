import { useSyncExternalStore } from 'react'
import { clearRoundFlow, getActiveStageIndex } from './roundFlow'
import type { RoundExercise } from '../exercises/selection'
import { cloneEquipmentValues } from '../exercises/equipmentValues'
import type { WorkoutFormatType } from './ownWorkoutTypes'
import type { SubscriptionPerson } from '../subscriptions/types'

export const WORKOUT_STAGE_TITLES = ['Разминка', 'Сила и навык', 'WOD', 'Заминка'] as const

export type WorkoutFormat = WorkoutFormatType

export type WorkoutRoundDraft = {
  repeatCount: number
  round: RoundExercise[]
}

export type WorkoutStageDraft = {
  /** Номер этапа тренировки (1–4), не меняется при смене формата комплекса. */
  workoutStageId: number
  format: WorkoutFormat | null
  params: Record<string, number>
  round: RoundExercise[]
  roundRepeatCount?: number
  additionalRounds?: WorkoutRoundDraft[]
}

export type WorkoutDraft = {
  name: string
  description: string
  coach?: string | null
  datetime: string
  durationMinutes: number | null
  stages: WorkoutStageDraft[]
  assignees: SubscriptionPerson[]
}

export const getStageRounds = (stage: WorkoutStageDraft): WorkoutRoundDraft[] => [
  { repeatCount: stage.roundRepeatCount ?? 1, round: stage.round },
  ...(stage.additionalRounds ?? []),
]

const emptyStage = (workoutStageId: number): WorkoutStageDraft => ({
  workoutStageId,
  format: null,
  params: {},
  round: [],
})

export const createEmptyWorkoutDraft = (): WorkoutDraft => ({
  name: '',
  description: '',
  datetime: '',
  durationMinutes: null,
  stages: WORKOUT_STAGE_TITLES.map((_, index) => emptyStage(index + 1)),
  assignees: [],
})

let draftSource: string | null = null
const drafts = new Map<string | null, WorkoutDraft>([[null, createEmptyWorkoutDraft()]])
// Изменение полей или этапов создаёт новый объект, которого здесь уже нет.
const cleanDrafts = new WeakSet<WorkoutDraft>()
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((listener) => listener())

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getWorkoutDraft = () => drafts.get(draftSource)!
export const getWorkoutDraftSource = () => draftSource
export const hasWorkoutDraft = (source: string) => drafts.has(source)

export function activateWorkoutDraft(source: string | null) {
  if (source === draftSource || !drafts.has(source)) return
  clearRoundFlow()
  draftSource = source
  emit()
}

export function startNewWorkoutDraft() {
  clearRoundFlow()
  draftSource = null
  drafts.set(null, createEmptyWorkoutDraft())
  emit()
}

export function discardWorkoutDraft(saved: WorkoutDraft) {
  for (const [source, snapshot] of drafts) {
    if (snapshot !== saved) continue
    if (source === null) drafts.set(null, createEmptyWorkoutDraft())
    else drafts.delete(source)
    if (source === draftSource) {
      clearRoundFlow()
      draftSource = null
      emit()
    }
    return
  }
}

export function discardWorkoutEditDraft(source: string) {
  const snapshot = drafts.get(source)
  if (snapshot) discardWorkoutDraft(snapshot)
}

export function discardOtherWorkoutEditDrafts(userId: string, workoutId: string, saved: WorkoutDraft) {
  for (const role of ['ATHLETE', 'TRAINER']) {
    const source = `${userId}:${role}:${workoutId}`
    const snapshot = drafts.get(source)
    // В редакторе раунда изменения ещё не подтверждены в черновик формы.
    const editingRound = source === draftSource && getActiveStageIndex() !== null
    if (snapshot && snapshot !== saved && cleanDrafts.has(snapshot) && !editingRound) discardWorkoutDraft(snapshot)
  }
}

export const resetWorkoutDraft = () => {
  drafts.clear()
  startNewWorkoutDraft()
}

export const replaceWorkoutDraft = (next: WorkoutDraft, source: string | null = null) => {
  if (source !== draftSource) clearRoundFlow()
  draftSource = source
  const snapshot: WorkoutDraft = {
    ...next,
    stages: next.stages.map((stage) => ({
      ...stage,
      params: { ...stage.params },
      round: stage.round.map((item) => ({
        ...item,
        parameters: item.parameters ? { ...item.parameters } : {},
        ...(item.equipmentValues ? { equipmentValues: cloneEquipmentValues(item.equipmentValues) } : {}),
      })),
      additionalRounds: stage.additionalRounds?.map((round) => ({
        ...round,
        round: round.round.map((item) => ({ ...item, parameters: { ...item.parameters },
          ...(item.equipmentValues ? { equipmentValues: cloneEquipmentValues(item.equipmentValues) } : {}),
        })),
      })),
    })),
  }
  drafts.set(source, snapshot)
  cleanDrafts.add(snapshot)
  emit()
}

export const patchWorkoutDraft = (patch: Partial<Omit<WorkoutDraft, 'stages'>>) => {
  drafts.set(draftSource, { ...getWorkoutDraft(), ...patch })
  emit()
}

export const patchWorkoutStage = (index: number, patch: Partial<WorkoutStageDraft>) => {
  const draft = getWorkoutDraft()
  drafts.set(draftSource, {
    ...draft,
    stages: draft.stages.map((stage, stageIndex) => (stageIndex === index ? { ...stage, ...patch } : stage)),
  })
  emit()
}

export const setStageRound = (index: number, round: RoundExercise[], roundIndex = 0) => {
  if (roundIndex === 0) return patchWorkoutStage(index, { round: [...round] })

  // Новый раунд попадает в черновик только после подтверждения в редакторе.
  const additionalRounds = [...(getWorkoutDraft().stages[index].additionalRounds ?? [])]
  if (!round.length || roundIndex > additionalRounds.length + 1) return
  const repeatCount = additionalRounds[roundIndex - 1]?.repeatCount ?? 1
  additionalRounds[roundIndex - 1] = { repeatCount, round: [...round] }
  patchWorkoutStage(index, { additionalRounds })
}

export const useWorkoutDraft = () => useSyncExternalStore(subscribe, getWorkoutDraft, getWorkoutDraft)
