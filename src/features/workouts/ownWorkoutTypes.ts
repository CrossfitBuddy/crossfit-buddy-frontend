/** Типы запроса создания своей тренировки (контракт CB-18978, PR #25 backend). */

import type { FormatType } from '../formats/types'
import type { WorkoutMetricValues } from '../exercises/metricParameters'
import type { EquipmentValueDTO } from '../exercises/equipmentValues'

export type WorkoutFormatType = FormatType

export type OwnWorkoutRequest = {
  name?: string | null
  description?: string | null
  coach?: string | null
  datetime: string
  durationSeconds?: number | null
  stages: WorkoutStageRequest[]
}

export type WorkoutStageRequest = {
  workoutStageId: number
  format: WorkoutFormatType
  timeLimitSeconds?: number
  intervalSeconds?: number
  targetRounds?: number
  rounds: WorkoutRoundRequest[]
}

export type WorkoutRoundRequest = {
  repeatCount: number
  exercises: WorkoutExerciseRequest[]
}

export type WorkoutExerciseRequest = {
  exerciseId: string
  notes?: string | null
  equipmentValueDTO?: EquipmentValueDTO[]
} & WorkoutMetricValues
