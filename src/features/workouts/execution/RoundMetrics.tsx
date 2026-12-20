import { useQuery } from '@tanstack/react-query'
import { Button } from 'antd'
import { useState } from 'react'
import { catalogApi } from '../../exercises/catalogApi'
import { exerciseParams } from '../card/workoutCardFormat'
import type { WorkoutExercise, WorkoutRound } from '../card/types'

function ExerciseFields({ exercise, iteration }: { exercise: WorkoutExercise; iteration: number }) {
  const { id, roundExerciseId } = exercise
  const details = useQuery({
    queryKey: ['exercise-details', id],
    queryFn: ({ signal }) => catalogApi.getExercise(id, signal),
    enabled: Boolean(roundExerciseId), retry: false, staleTime: 30000,
  })
  return (
    <li className="space-y-2">
      <p>{[exercise.name, ...exerciseParams(exercise)].join(' · ')}</p>
      {exercise.notes && <p className="text-sm">{exercise.notes}</p>}
      {roundExerciseId && details.isPending && <p role="status">Загрузка показателей…</p>}
      {details.isError && <Button onClick={() => void details.refetch()}>Повторить загрузку показателей</Button>}
      {details.data?.parameters?.map(metric => {
        const planned = exercise.metricValues?.find(value => value.metricId === metric.id)?.value
        const integer = metric.valueType === 'INTEGER'
        return (
          <label key={metric.id} className="block text-sm">
            {metric.name}{metric.unit && `, ${metric.unit}`}{planned != null && ` · план ${planned}`}
            <input type="number" step={integer ? 1 : 'any'} inputMode={integer ? 'numeric' : 'decimal'}
              name={`${roundExerciseId}.${iteration}.${metric.id}`} placeholder="Факт"
              className="mt-1 block w-full rounded-lg border border-stone-400 p-2" />
          </label>
        )
      })}
    </li>
  )
}

export function RoundMetrics({ round }: { round: WorkoutRound }) {
  const [count, setCount] = useState(1)
  return (
    <section className="space-y-3">
      <h3 className="font-bold">Раунд {round.position} · по плану × {round.repeatCount}</h3>
      {Array.from({ length: count }, (_, index) => (
        <fieldset key={index} className="rounded-xl bg-stone-50 p-3">
          <legend>Повтор {index + 1}</legend>
          <input type="hidden" name={round.id} value={index + 1} />
          <ol className="list-decimal space-y-3 pl-5">
            {round.exercises.map(exercise => (
              <ExerciseFields key={exercise.position} exercise={exercise} iteration={index + 1} />
            ))}
          </ol>
        </fieldset>
      ))}
      <Button onClick={() => setCount(count + 1)}>Добавить повтор раунда</Button>
    </section>
  )
}
