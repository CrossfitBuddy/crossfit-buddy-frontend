import type { WorkoutResult } from '../result/workoutResultApi'
import type { EquipmentValueDTO } from '../../exercises/equipmentValues'
import type { MetricValueDTO } from '../../exercises/metricValues'

export type WorkoutExercise = {
  roundExerciseId?: string | null
  id: string
  name: string
  position: number
  repetitions: number | null
  weightKg: number | null
  durationSeconds: number | null
  distanceMeters: number | null
  heightCm: number | null
  notes: string | null
  equipmentValues?: EquipmentValueDTO[]
  metricValues?: MetricValueDTO[]
}

export type WorkoutRound = {
  id: string
  position: number
  repeatCount: number
  exercises: WorkoutExercise[]
}

export type WorkoutStage = {
  id: string
  format: string
  complexFormat: string
  timeLimitSeconds: number | null
  targetRounds: number | null
  intervalSeconds: number | null
  rounds: WorkoutRound[]
}

export type WorkoutMaterial = {
  type: string
  title: string
  url: string
}

export type WorkoutDetails = {
  result?: WorkoutResult | null
  id: string
  title: string
  description: string | null
  durationSeconds: number | null
  instanceStatus?: 'NEW' | 'IN_PROGRESS' | 'DONE' | null
  stages: WorkoutStage[]
  materials: WorkoutMaterial[]
  type?: 'OWN' | 'ASSIGNED' | 'SHARED' | null
  status?: string | null
  actions?: { canEdit: boolean; canDelete: boolean }
}

export type WorkoutCardApi = {
  getWorkout: (id: string, signal?: AbortSignal) => Promise<WorkoutDetails>
}

export type WorkoutErrorKind = 'invalid-id' | 'unauthorized' | 'not-found' | 'forbidden' | 'unknown'
