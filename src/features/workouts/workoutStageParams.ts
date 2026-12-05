import type { WorkoutFormatType } from './ownWorkoutTypes'
import { findCatalogItem, formatStageParamsSummary, type StageParamField } from './workoutFormatCatalog'

export const WOD_STAGE_INDEX = 2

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
