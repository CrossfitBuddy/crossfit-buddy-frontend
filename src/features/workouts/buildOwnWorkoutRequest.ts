import { toWorkoutExerciseRequest } from '../exercises/metricParameters'
import type { UserRole } from '../../app/auth/types'
import type { OwnWorkoutRequest, WorkoutStageRequest } from './ownWorkoutTypes'
import { getStageRounds, type WorkoutDraft, type WorkoutStageDraft } from './workoutDraft'
import { findCatalogItem } from './workoutFormatCatalog'
import { areStageParamsValid } from './workoutStageParams'

const minutesToSeconds = (minutes: number) => Math.round(minutes * 60)

const stageTimingFields = (
  format: WorkoutStageDraft['format'],
  params: Record<string, number>,
): Pick<WorkoutStageRequest, 'timeLimitSeconds' | 'intervalSeconds' | 'targetRounds'> => {
  if (!format) return {}
  switch (format) {
    case 'AMRAP':
      return { timeLimitSeconds: minutesToSeconds(params.duration) }
    case 'EMOM':
      return {
        timeLimitSeconds: minutesToSeconds(params.duration),
        intervalSeconds: minutesToSeconds(params.interval),
      }
    case 'FOR_TIME':
      return { targetRounds: params.targetRounds }
    case 'FREE':
      return {}
    default:
      return {}
  }
}

const mapStage = (stage: WorkoutStageDraft): WorkoutStageRequest | null => {
  if (!stage.format || stage.round.length === 0) return null
  const catalog = findCatalogItem(stage.format)
  if (!catalog || !areStageParamsValid(stage.format, stage.params)) return null

  return {
    workoutStageId: stage.workoutStageId,
    format: stage.format,
    ...stageTimingFields(stage.format, stage.params),
    rounds: getStageRounds(stage).map((round) => {
      if (!Number.isInteger(round.repeatCount) || round.repeatCount < 1 || round.repeatCount > 2147483647 || !round.round.length) {
        throw new Error('Проверьте раунды этапа')
      }
      return { repeatCount: round.repeatCount, exercises: round.round.map(toWorkoutExerciseRequest) }
    }),
  }
}

export const buildOwnWorkoutRequest = (draft: WorkoutDraft, activeRole?: UserRole | null): OwnWorkoutRequest | null => {
  if (!draft.datetime) return null

  let stages: WorkoutStageRequest[]
  try {
    stages = draft.stages.flatMap((stage) => {
      const mapped = mapStage(stage)
      return mapped ? [mapped] : []
    })
  } catch {
    return null
  }

  if (!stages.length) return null

  const name = draft.name.trim()
  const description = draft.description.trim()
  const durationSeconds =
    typeof draft.durationMinutes === 'number' && draft.durationMinutes > 0
      ? minutesToSeconds(draft.durationMinutes)
      : null

  return {
    name: name || null,
    description: description || null,
    ...(draft.coach !== undefined ? { coach: draft.coach } : {}),
    datetime: draft.datetime,
    durationSeconds,
    stages,
    ...(activeRole === 'TRAINER' ? { athleteIds: [...new Set(draft.assignees.map(athlete => athlete.id))] } : {}),
  }
}
