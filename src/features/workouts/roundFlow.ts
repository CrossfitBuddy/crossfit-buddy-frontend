let activeStageIndex: number | null = null
let activeRoundIndex = 0
let returnToStageIndex: number | null = null
let formReturnPath = '/workouts/new'

export const setWorkoutFormReturnPath = (path: string) => {
  formReturnPath = path
}

export const getWorkoutFormReturnPath = () => formReturnPath

export const getActiveStageIndex = () => activeStageIndex
export const getActiveRoundIndex = () => activeRoundIndex

export const beginRoundForStage = (stageIndex: number, roundIndex = 0) => {
  activeStageIndex = stageIndex
  activeRoundIndex = roundIndex
}

export const clearRoundFlow = () => {
  activeStageIndex = null
  activeRoundIndex = 0
}

export const rememberWorkoutCreateScrollStage = (stageIndex: number) => {
  returnToStageIndex = stageIndex
}

export const consumeWorkoutCreateScrollStage = () => {
  const index = returnToStageIndex
  returnToStageIndex = null
  return index
}
