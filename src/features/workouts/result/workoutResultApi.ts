import { z } from 'zod'
import { metricValuesSchema } from '../../exercises/metricValues'
import { api } from '../../../api/http'

const count = z.int().nonnegative().nullish()
const rounds = z.array(z.object({
  roundId: z.uuid(),
  iteration: z.int().positive(),
  exercises: z.array(z.object({
    roundExerciseId: z.uuid(),
    metricValues: metricValuesSchema,
  })),
})).nullish()

const stage = z.object({
  complexId: z.uuid(),
  elapsedSeconds: count,
  completedRounds: count,
  completedMinutes: count,
  rounds,
})

const score = stage.extend({
  additionalRepetitions: count,
  rx: z.boolean().nullish(),
  totalRepetitions: count,
})

// GET выполнения и GET карточки называют одни и те же показатели по-разному.
const draftScore = stage.extend({
  additionalReps: count,
  performedAsPrescribed: z.boolean().nullish(),
  totalReps: count,
}).transform(({ additionalReps, performedAsPrescribed, totalReps, ...values }): ResultStage => ({
  ...values, additionalRepetitions: additionalReps, rx: performedAsPrescribed, totalRepetitions: totalReps,
}))

const result = z.object({
  resultId: z.uuid(),
  status: z.enum(['DRAFT', 'COMPLETED']),
  comment: z.string().nullish(),
})

export const resultDraftSchema = result.extend({
  complexes: z.array(draftScore),
})

export const workoutResultSchema = result.extend({
  executionStatus: z.enum(['IN_PROGRESS', 'DONE']),
  stages: z.array(score),
})

export type ResultDraft = z.infer<typeof resultDraftSchema>
export type WorkoutResult = z.infer<typeof workoutResultSchema>
export type ResultStage = z.infer<typeof score>
export type ResultRound = NonNullable<ResultStage['rounds']>[number]
export type ResultRequest = Pick<WorkoutResult, 'stages' | 'comment'>

export async function saveWorkoutResult(workoutId: string, resultId: string, request: ResultRequest, complete: boolean) {
  const path = `/v1/workouts/${encodeURIComponent(workoutId)}/execution/result/${encodeURIComponent(resultId)}`
  const { data } = complete
    ? await api.post<unknown>(`${path}/complete`, request)
    : await api.put<unknown>(path, request)
  const saved = workoutResultSchema.parse(data)
  if (saved.resultId !== resultId || saved.status !== (complete ? 'COMPLETED' : 'DRAFT')
    || saved.executionStatus !== (complete ? 'DONE' : 'IN_PROGRESS')) {
    throw new Error('Сервер не подтвердил сохранение результата.')
  }
  return saved
}
