import type { ReactNode } from 'react'
import type { WorkoutStage } from './types'
import { WorkoutEquipmentDetails } from './WorkoutEquipmentDetails'
import { WorkoutMetricDetails } from './WorkoutMetricDetails'
import { exerciseParams, stageParams, workoutFormatName } from './workoutCardFormat'

export function WorkoutStageCard({ stage, action, result, children }: {
  stage: WorkoutStage
  action?: ReactNode
  result?: ReactNode
  children?: ReactNode
}) {
  return (
    <section aria-label={stage.format} className="rounded-2xl bg-white p-4 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-black">{stage.format}</h3>
        {action}
      </div>
      <p className="text-sm text-stone-500">{[workoutFormatName(stage.complexFormat), ...stageParams(stage)].join(' · ')}</p>
      {result}
      <div className="mt-4 space-y-4">
        {stage.rounds.map(round => (
          <div key={round.id}>
            <h4 className="font-bold">
              Раунд {round.position}
              {round.repeatCount > 1 && <span className="font-normal text-stone-500"> · повторений раунда: {round.repeatCount}</span>}
            </h4>
            <ol className="mt-2 space-y-2">
              {round.exercises.map((exercise, index) => (
                <li key={`${exercise.id}-${exercise.position}`} className="rounded-xl bg-stone-50 px-3 py-2">
                  <p className="font-semibold">{index + 1}. {exercise.name}</p>
                  {exerciseParams(exercise).length > 0 && <p className="text-sm text-stone-600">{exerciseParams(exercise).join(' · ')}</p>}
                  {exercise.metricValues && exercise.metricValues.length > 0 && <WorkoutMetricDetails exerciseId={exercise.id} values={exercise.metricValues} />}
                  {exercise.notes && <p className="text-sm italic text-stone-500">{exercise.notes}</p>}
                  {exercise.equipmentValues && exercise.equipmentValues.length > 0 && <WorkoutEquipmentDetails exerciseId={exercise.id} values={exercise.equipmentValues} />}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      {children}
    </section>
  )
}
