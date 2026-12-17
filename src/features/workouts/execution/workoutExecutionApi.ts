import { z } from 'zod'
import { api } from '../../../api/http'
import { resultDraftSchema } from '../result/workoutResultApi'

const complexExecutionSchema = z.object({
  complexId: z.uuid(),
  startedAt: z.iso.datetime({ offset: true }).nullish(),
  elapsedSeconds: z.number().int().nonnegative().nullish(),
  timeLimitSeconds: z.number().int().positive().nullish(),
}).transform(({ elapsedSeconds, ...complex }) => {
  // У ожидающих этапов сервер не возвращает время выполнения.
  if (elapsedSeconds == null) return { ...complex, startedAt: null, timerOrigin: null }
  return { ...complex, timerOrigin: performance.now() - elapsedSeconds * 1000 }
})

export function stageElapsedSeconds(timerOrigin: number, now: number) {
  return Math.max(0, Math.floor((now - timerOrigin) / 1000))
}

export type StageScore = {
  complexId: string
  elapsedSeconds?: number
  completedRounds?: number
  additionalRepetitions?: number
  completedMinutes?: number
  totalRepetitions?: number
  rx?: boolean
  rounds?: {
    roundId: string
    iteration: number
    exercises: {
      roundExerciseId: string
      metricValues: { metricId: string; value: number }[]
    }[]
  }[]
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
    const { data } = await api.post<unknown>(`${workoutPath(id)}/execution`)
    return executionSchema.parse(data)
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
