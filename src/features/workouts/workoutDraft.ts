import { useSyncExternalStore } from 'react'
import type { RoundExercise } from '../exercises/selection'
import type { WorkoutFormatType } from './ownWorkoutTypes'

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
})

let draft: WorkoutDraft = createEmptyWorkoutDraft()
let draftSource: string | null = null
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((listener) => listener())

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getWorkoutDraft = () => draft
export const getWorkoutDraftSource = () => draftSource

export const resetWorkoutDraft = () => {
  draftSource = null
  draft = createEmptyWorkoutDraft()
  emit()
}

export const replaceWorkoutDraft = (next: WorkoutDraft, source: string | null = null) => {
  draftSource = source
  draft = {
    ...next,
    stages: next.stages.map((stage) => ({
      ...stage,
      params: { ...stage.params },
      round: stage.round.map((item) => ({
        ...item,
        parameters: item.parameters ? { ...item.parameters } : {},
      })),
      additionalRounds: stage.additionalRounds?.map((round) => ({
        ...round,
        round: round.round.map((item) => ({ ...item, parameters: { ...item.parameters } })),
      })),
    })),
  }
  emit()
}

export const patchWorkoutDraft = (patch: Partial<Omit<WorkoutDraft, 'stages'>>) => {
  draft = { ...draft, ...patch }
  emit()
}

export const patchWorkoutStage = (index: number, patch: Partial<WorkoutStageDraft>) => {
  draft = {
    ...draft,
    stages: draft.stages.map((stage, stageIndex) => (stageIndex === index ? { ...stage, ...patch } : stage)),
  }
  emit()
}

export const setStageRound = (index: number, round: RoundExercise[], roundIndex = 0) => {
  if (roundIndex === 0) patchWorkoutStage(index, { round: [...round] })
  else patchWorkoutStage(index, {
    additionalRounds: draft.stages[index].additionalRounds?.map((entry, entryIndex) =>
      entryIndex === roundIndex - 1 ? { ...entry, round: [...round] } : entry),
  })
}

export const useWorkoutDraft = () => useSyncExternalStore(subscribe, getWorkoutDraft, getWorkoutDraft)
