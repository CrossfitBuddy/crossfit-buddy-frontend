import type { WorkoutFormatType } from './ownWorkoutTypes'
import { getStageRounds, type WorkoutStageDraft } from './workoutDraft'
import { findCatalogItem, formatStageParamsSummary, isValidRoundCount, type StageParamField } from './workoutFormatCatalog'

export const WOD_STAGE_INDEX = 2

export const getStageParams = (stage: WorkoutStageDraft): Record<string, number> => {
  if (stage.format !== 'FOR_TIME') return stage.params
  let targetRounds = 0
  for (const { repeatCount, round } of getStageRounds(stage)) {
    if (!round.length) continue
    if (!isValidRoundCount(repeatCount)) return {}
    targetRounds += repeatCount
  }
  return { targetRounds }
}

export const stageParamFields = (format: WorkoutFormatType): StageParamField[] => findCatalogItem(format)?.paramFields ?? []

export const areStageParamsValid = (format: WorkoutFormatType, params: Record<string, number>) =>
  invalidStageParamFields(format, params).length === 0

export const invalidStageParamFields = (format: WorkoutFormatType, params: Record<string, number>) =>
  stageParamFields(format).filter((field) => {
    const value = params[field.key]
    return !(typeof value === 'number' && Number.isFinite(value)
      && value >= field.min && value <= field.max && (!field.integer || Number.isInteger(value)))
  })

export { formatStageParamsSummary }
