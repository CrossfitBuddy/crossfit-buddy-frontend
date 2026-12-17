import type { WorkoutStage } from '../card/types'
import { displayValue, labels, scoreKeys } from './resultFields'
import type { ResultStage } from './workoutResultApi'

export function StageResult({ stage, score }: { stage: WorkoutStage; score: ResultStage }) {
  const fields = scoreKeys(stage.complexFormat)?.filter(key => score[key] != null) ?? []
  if (!fields.length && !score.rounds?.length) return null

  return (
    <section aria-label="Ваш результат" className="mt-4 space-y-2 rounded-xl bg-lime-50 p-3">
      <h4 className="font-bold text-lime-900">Ваш результат</h4>
      <dl className="space-y-1">
        {fields.map(key => (
          <div className="flex items-baseline justify-between gap-3 text-sm" key={key}>
            <dt>{labels[key]}</dt>
            <dd className="font-bold tabular-nums">{displayValue(score, key)}</dd>
          </div>
        ))}
      </dl>
      {score.rounds?.map(item => {
        const round = stage.rounds.find(round => round.id === item.roundId)
        if (!round) return null
        return (
          <div key={`${item.roundId}.${item.iteration}`} className="border-t border-lime-200 pt-2 text-sm">
            <p className="font-semibold">Раунд {round.position} · выполнение {item.iteration}</p>
            {item.exercises.map(value => {
              const exercise = round.exercises.find(exercise => exercise.roundExerciseId === value.roundExerciseId)
              const values = [
                value.repetitions != null && `${value.repetitions} повт.`,
                value.weightKg != null && `${value.weightKg.toLocaleString('ru-RU')} кг`,
              ].filter(Boolean)
              if (!exercise || !values.length) return null
              return <p key={value.roundExerciseId}>{exercise.position}. {exercise.name} · {values.join(' · ')}</p>
            })}
          </div>
        )
      })}
    </section>
  )
}
