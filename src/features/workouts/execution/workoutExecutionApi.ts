import { z } from 'zod'
import { api } from '../../../api/http'
import { resultDraftSchema } from '../result/workoutResultApi'

const complexExecutionSchema = z.object({
  complexId: z.uuid(),
  startedAt: z.iso.datetime({ offset: true }).nullish(),
  timeLimitSeconds: z.number().int().positive().nullish(),
})

export type StageScore = {
  complexId: string
  elapsedSeconds?: number
  completedRounds?: number
  additionalRepetitions?: number
  completedMinutes?: number
  totalRepetitions?: number
  rx?: boolean
}

const executionSchema = z.object({
  executionFinished: z.boolean().optional(),
  draft: resultDraftSchema.nullish(),
  currentComplexId: z.uuid().nullish(),
  complexes: z.array(complexExecutionSchema),
})

export type WorkoutExecution = z.infer<typeof executionSchema>

const workoutPath = (id: string) => `/v1/workouts/${encodeURIComponent(id)}`

export const workoutExecutionApi = {
  async start(id: string) {
    await api.post(`${workoutPath(id)}/execution`)
  },
  async get(id: string, signal?: AbortSignal) {
    const { data } = await api.get<unknown>(`${workoutPath(id)}/execution`, { signal })
    return executionSchema.parse(data)
  },
  async completeStage(id: string, resultId: string, score: StageScore) {
    const { data } = await api.post<unknown>(
      `${workoutPath(id)}/execution/result/${encodeURIComponent(resultId)}/stages/complete`, score,
    )
    return executionSchema.parse(data)
  },
  async cancel(id: string) {
    await api.delete(`${workoutPath(id)}/execution`)
  },
  async copy(id: string) {
    const { data } = await api.post<unknown>(`${workoutPath(id)}/copy`)
    return z.object({ id: z.uuid() }).parse(data).id
  },
}
