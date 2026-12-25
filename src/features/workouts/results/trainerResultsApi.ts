import { createContext, useContext } from 'react'
import { z } from 'zod'
import { api } from '../../../api/http'
import type { WorkoutDetails } from '../card/types'
import { workoutCardApi } from '../card/workoutCardApi'
import type { ResultAthlete, StageResult, TrainerResultsApi } from './types'

const count = z.number().int().nonnegative().nullish()
const formatSchema = z.enum(['AMRAP', 'FOR_TIME', 'EMOM', 'TABATA', 'FREE'])
const resultFields = z.object({
  status: z.enum(['COMPLETED', 'NO_RESULT', 'NOT_APPLICABLE']),
  result: z.object({
    performedAsPrescribed: z.boolean().nullish(),
    completedRounds: count,
    additionalReps: count,
    elapsedSeconds: count,
    completedMinutes: count,
    totalReps: count,
  }).nullish(),
})
const athleteFields = z.object({
  athleteId: z.string(),
  athleteName: z.string().nullish(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).nullish(),
  age: count,
})
const workoutFields = z.object({
  workoutId: z.string(),
  workoutName: z.string().nullish(),
})
const stageFields = z.object({
  complexId: z.string(),
  format: formatSchema,
})

const athleteResultsSchema = workoutFields.extend(athleteFields.shape).extend({
  stages: z.array(stageFields.extend(resultFields.shape)),
})
const stageResultsSchema = workoutFields.extend(stageFields.shape).extend({
  athletes: z.array(athleteFields.extend(resultFields.shape)),
})

const backendWorkoutPath = (id: string) => `/v1/trainers/workouts/${encodeURIComponent(id)}`
const invalidResult = () => new Error('Сервер вернул некорректные результаты тренировки')

function toAthlete({ athleteId, athleteName, gender, age }: z.infer<typeof athleteFields>): ResultAthlete {
  return { id: athleteId, displayName: athleteName?.trim() || 'Атлет', gender: gender ?? null, age: age ?? null }
}

function toResult(format: z.infer<typeof formatSchema>, { status, result }: z.infer<typeof resultFields>): StageResult {
  if (status === 'NOT_APPLICABLE' || format === 'FREE') return { status: 'not-supported' }
  if (status === 'NO_RESULT' || result == null) return { status: 'missing' }

  const rx = result.performedAsPrescribed ?? null
  if (format === 'AMRAP' && result.completedRounds != null) {
    return { status: 'recorded', value: { format, completedRounds: result.completedRounds, additionalReps: result.additionalReps ?? 0, rx } }
  }
  if (format === 'FOR_TIME' && result.elapsedSeconds != null) {
    return { status: 'recorded', value: { format, elapsedSeconds: result.elapsedSeconds, rx } }
  }
  if (format === 'EMOM' && result.completedMinutes != null) {
    return { status: 'recorded', value: { format, completedMinutes: result.completedMinutes } }
  }
  if (format === 'TABATA' && result.totalReps != null) {
    return { status: 'recorded', value: { format, totalReps: result.totalReps } }
  }
  // A completed stage can still lack the result value for its format in a draft.
  return { status: 'missing' }
}

function findStage(workout: WorkoutDetails, { complexId, format }: z.infer<typeof stageFields>) {
  const stage = workout.stages.find(stage => stage.id === complexId)
  if (!stage || stage.complexFormat !== format) throw invalidResult()
  return stage
}

async function fetchStageResults(workoutId: string, stageId: string, signal?: AbortSignal) {
  const { data } = await api.get<unknown>(`${backendWorkoutPath(workoutId)}/complexes/${encodeURIComponent(stageId)}/results`, { signal })
  const response = stageResultsSchema.parse(data)
  if (response.workoutId !== workoutId || response.complexId !== stageId) throw invalidResult()
  return response
}

async function getAthletes(workoutId: string, stageId: string | undefined, signal?: AbortSignal) {
  if (!stageId) return []
  // The stage response includes profile details even when nobody has recorded a result.
  const response = await fetchStageResults(workoutId, stageId, signal)
  return response.athletes.map(toAthlete)
}

export const trainerResultsApi: TrainerResultsApi = {
  getAthletes,
  async getByAthlete(workoutId, athleteId, signal) {
    const { data } = await api.get<unknown>(`${backendWorkoutPath(workoutId)}/athletes/${encodeURIComponent(athleteId)}/results`, { signal })
    const response = athleteResultsSchema.parse(data)
    if (response.workoutId !== workoutId || response.athleteId !== athleteId) throw invalidResult()
    const [workout, athletes] = await Promise.all([
      workoutCardApi.getWorkout(workoutId, signal),
      getAthletes(workoutId, response.stages[0]?.complexId, signal),
    ])
    if (workout.id !== workoutId) throw invalidResult()
    return {
      workoutId,
      workoutTitle: workout.title,
      athlete: athletes.find(athlete => athlete.id === athleteId) ?? toAthlete(response),
      stages: response.stages.map(entry => ({ stage: findStage(workout, entry), result: toResult(entry.format, entry) })),
    }
  },
  async getByStage(workoutId, stageId, signal) {
    const response = await fetchStageResults(workoutId, stageId, signal)
    const workout = await workoutCardApi.getWorkout(workoutId, signal)
    if (workout.id !== workoutId) throw invalidResult()
    return {
      workoutId,
      workoutTitle: workout.title,
      stage: findStage(workout, response),
      supportsResults: response.format !== 'FREE',
      athletes: response.athletes.map(entry => ({ athlete: toAthlete(entry), result: toResult(response.format, entry) })),
    }
  },
}

export const TrainerResultsApiContext = createContext<TrainerResultsApi>(trainerResultsApi)
export const useTrainerResultsApi = () => useContext(TrainerResultsApiContext)

const workoutPath = (workoutId: string) => `/workouts/${encodeURIComponent(workoutId)}`
export const athleteResultsPath = (workoutId: string, athleteId: string) =>
  `${workoutPath(workoutId)}/results/athletes/${encodeURIComponent(athleteId)}`
export const stageResultsPath = (workoutId: string, stageId: string) =>
  `${workoutPath(workoutId)}/results/stages/${encodeURIComponent(stageId)}`
