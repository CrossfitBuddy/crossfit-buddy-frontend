import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  clearRoundFlow,
  getActiveStageIndex,
  getActiveRoundIndex,
  getWorkoutFormReturnPath,
  rememberWorkoutCreateScrollStage,
} from '../workouts/roundFlow'
import { setStageRound } from '../workouts/workoutDraft'
import { RoundForm } from './RoundForm'
import { resetSelection } from './selection'

export function RoundRoute() {
  const navigate = useNavigate()
  const stageIndex = getActiveStageIndex()
  const roundIndex = getActiveRoundIndex()

  useEffect(() => {
    if (stageIndex === null) navigate(getWorkoutFormReturnPath(), { replace: true })
  }, [navigate, stageIndex])

  if (stageIndex === null) return null

  return (
    <RoundForm
      onConfirm={(round) => {
        if (stageIndex === null) return
        setStageRound(stageIndex, round, roundIndex)
        rememberWorkoutCreateScrollStage(stageIndex)
        clearRoundFlow()
        resetSelection()
        navigate(getWorkoutFormReturnPath(), { state: { scrollToStage: stageIndex } })
      }}
    />
  )
}
