import { z } from 'zod'
import { formatTypes } from '../formats/types'
import type { RoundExercise } from '../exercises/selection'
import { equipmentValuesSchema } from '../exercises/equipmentValues'
import { createEmptyWorkoutDraft, type WorkoutDraft } from './workoutDraft'

const workoutExerciseSchema = z.object({
  exerciseId: z.uuid(),
  repetitions: z.number().int().positive().nullish(),
  weightKg: z.number().nonnegative().nullish(),
  distanceMeters: z.number().int().positive().nullish(),
  durationSeconds: z.number().int().positive().nullish(),
  heightCm: z.number().int().positive().nullish(),
  notes: z.string().nullish(),
  equipmentValueDTO: equipmentValuesSchema.nullish(),
}).strict()

const workoutExerciseEnvelopeSchema = z.union([
  workoutExerciseSchema,
  z.object({ position: z.number().int().positive().optional(), parameters: workoutExerciseSchema }),
])

const workoutStageSchema = z.object({
  position: z.number().int().positive(),
  workoutStageId: z.number().int().min(1).max(4),
  format: z.enum(formatTypes),
  timeLimitSeconds: z.number().int().positive().nullish(),
  intervalSeconds: z.number().int().positive().nullish(),
  targetRounds: z.number().int().positive().nullish(),
  rounds: z.array(z.object({
    position: z.number().int().positive().optional(),
    repeatCount: z.number().int().positive().default(1),
    exercises: z.array(workoutExerciseEnvelopeSchema).min(1),
  })).min(1),
})

export const ownWorkoutResponseSchema = z.object({
  id: z.uuid(),
  name: z.string().nullish(),
  description: z.string().nullish(),
  coach: z.string().nullish(),
  datetime: z.iso.datetime({ offset: true }),
  durationSeconds: z.number().int().positive().nullish(),
  createdBy: z.uuid().optional(),
  type: z.enum(['OWN', 'ASSIGNED', 'SHARED']).optional(),
  status: z.enum(['DRAFT', 'READY', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
  stages: z.array(workoutStageSchema).refine(
    (stages) => new Set(stages.map((stage) => stage.workoutStageId)).size === stages.length,
  ),
})

export type OwnWorkoutResponse = z.infer<typeof ownWorkoutResponseSchema>

export const mapOwnWorkoutResponseToDraft = (response: OwnWorkoutResponse): WorkoutDraft => {
  const parsed = ownWorkoutResponseSchema.parse(response)
  const draft = createEmptyWorkoutDraft()
  draft.name = parsed.name?.trim() ?? ''
  draft.description = parsed.description?.trim() ?? ''
  draft.coach = parsed.coach
  draft.datetime = parsed.datetime
  draft.durationMinutes = typeof parsed.durationSeconds === 'number' ? parsed.durationSeconds / 60 : null

  for (const stage of parsed.stages) {
    const rounds = [...stage.rounds].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map((workoutRound) => ({
      repeatCount: workoutRound.repeatCount,
      round: [...workoutRound.exercises]
        .sort((left, right) => ('position' in left ? left.position ?? 0 : 0) - ('position' in right ? right.position ?? 0 : 0))
        .map((entry, index): RoundExercise => {
          const { exerciseId, notes, equipmentValueDTO, ...metrics } = 'parameters' in entry ? entry.parameters : entry
          return {
            key: String(index + 1), exerciseId,
            parameters: Object.fromEntries(Object.entries(metrics).filter((entry): entry is [string, number] => typeof entry[1] === 'number')),
            ...(notes !== undefined ? { notes } : {}),
            ...(equipmentValueDTO != null ? { equipmentValues: equipmentValueDTO } : {}),
          }
        })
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
