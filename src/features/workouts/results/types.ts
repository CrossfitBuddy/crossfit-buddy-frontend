import type { WorkoutStage } from '../card/types'

export type ResultAthlete = {
  id: string
  displayName: string
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null
  age: number | null
}

export type RecordedResult =
  | { format: 'AMRAP'; completedRounds: number; additionalReps: number; rx: boolean | null }
  | { format: 'FOR_TIME'; elapsedSeconds: number; rx: boolean | null }
  | { format: 'EMOM'; completedMinutes: number }
  | { format: 'TABATA'; totalReps: number }

export type StageResult =
  | { status: 'recorded'; value: RecordedResult }
  | { status: 'missing' }
  | { status: 'not-supported' }

export type AthleteStageResult = { stage: WorkoutStage; result: StageResult }

export type AthleteResults = {
  workoutId: string
  workoutTitle: string
  athlete: ResultAthlete
  stages: AthleteStageResult[]
}

export type StageResults = {
  workoutId: string
  workoutTitle: string
  stage: WorkoutStage
  supportsResults: boolean
  athletes: { athlete: ResultAthlete; result: StageResult }[]
}

export type TrainerResultsApi = {
  getAthletes: (workoutId: string, stageId: string | undefined, signal?: AbortSignal) => Promise<ResultAthlete[]>
  getByAthlete: (workoutId: string, athleteId: string, signal?: AbortSignal) => Promise<AthleteResults>
  getByStage: (workoutId: string, stageId: string, signal?: AbortSignal) => Promise<StageResults>
}
