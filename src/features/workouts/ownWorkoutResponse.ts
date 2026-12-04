import { z } from 'zod'
import { formatTypes } from '../formats/types'
import type { RoundExercise } from '../exercises/selection'
import { equipmentValuesSchema } from '../exercises/equipmentValues'
import { metricValuesSchema } from '../exercises/metricValues'
import { createEmptyWorkoutDraft, type WorkoutDraft } from './workoutDraft'

const workoutExerciseSchema = z.object({
  exerciseId: z.uuid(),
  repetitions: z.number().int().positive().nullish(),
  weightKg: z.number().nonnegative().nullish(),
  distanceMeters: z.number().int().positive().nullish(),
  durationSeconds: z.number().int().positive().nullish(),
  heightCm: z.number().int().positive().nullish(),
  notes: z.string().nullish(),
  equipmentValues: equipmentValuesSchema.nullish(),
  metricValues: metricValuesSchema.nullish(),
}).strict()

const workoutStageSchema = z.object({
  workoutStageId: z.number().int().min(1).max(4),
  format: z.enum(formatTypes),
  timeLimitSeconds: z.number().int().positive().nullish(),
  intervalSeconds: z.number().int().positive().nullish(),
  targetRounds: z.number().int().positive().nullish(),
  rounds: z.array(z.object({
    repeatCount: z.number().int().positive(),
    exercises: z.array(workoutExerciseSchema).min(1),
  })).min(1),
})

export const workoutEditResponseSchema = z.object({
  name: z.string().nullish(),
  description: z.string().nullish(),
  coach: z.string().nullish(),
  datetime: z.iso.datetime({ offset: true }).nullish(),
  durationSeconds: z.number().int().positive().nullish(),
  stages: z.array(workoutStageSchema).refine(
    (stages) => new Set(stages.map((stage) => stage.workoutStageId)).size === stages.length,
  ),
})

export type WorkoutEditResponse = z.infer<typeof workoutEditResponseSchema>

export const mapWorkoutEditResponseToDraft = (response: WorkoutEditResponse): WorkoutDraft => {
  const draft = createEmptyWorkoutDraft()
  draft.name = response.name?.trim() ?? ''
  draft.description = response.description?.trim() ?? ''
  draft.coach = response.coach
  draft.datetime = response.datetime ?? ''
  draft.durationMinutes = typeof response.durationSeconds === 'number' ? response.durationSeconds / 60 : null

  for (const stage of response.stages) {
    const rounds = stage.rounds.map((round) => ({
      repeatCount: round.repeatCount,
      round: round.exercises.map(({ exerciseId, notes, equipmentValues, metricValues, ...metrics }, index): RoundExercise => ({
        key: String(index + 1),
        exerciseId,
        parameters: {
          ...Object.fromEntries(Object.entries(metrics).filter((entry): entry is [string, number] => typeof entry[1] === 'number')),
          ...Object.fromEntries((metricValues ?? []).map(metric => [metric.metricId, metric.value])),
        },
        ...(notes !== undefined ? { notes } : {}),
        ...(equipmentValues != null ? { equipmentValues } : {}),
      })),
    }))
    const params: Record<string, number> = {}
    if (stage.timeLimitSeconds != null) params.duration = stage.timeLimitSeconds / 60
    if (stage.intervalSeconds != null) params.interval = stage.intervalSeconds / 60
    if (stage.targetRounds != null) params.targetRounds = stage.targetRounds
    draft.stages[stage.workoutStageId - 1] = {
      workoutStageId: stage.workoutStageId, format: stage.format, params, round: rounds[0].round,
      roundRepeatCount: rounds[0].repeatCount, additionalRounds: rounds.slice(1),
    }
  }
  return draft
}
