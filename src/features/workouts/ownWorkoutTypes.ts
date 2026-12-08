/** Типы запроса создания своей тренировки (контракт CB-18978, PR #25 backend). */

import type { FormatType } from '../formats/types'
import type { EquipmentValueDTO } from '../exercises/equipmentValues'
import type { MetricValueDTO } from '../exercises/metricValues'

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
  repetitions?: number
  equipmentValues: EquipmentValueDTO[]
  metricValues: MetricValueDTO[]
}
