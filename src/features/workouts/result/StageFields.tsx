import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { catalogApi } from '../../exercises/catalogApi'
import type { MetricValueDTO } from '../../exercises/metricValues'
import type { WorkoutExercise, WorkoutRound, WorkoutStage } from '../card/types'
import { stageScoreLimit } from '../execution/stageLimits'
import { displayValue, labels, scoreKeys } from './resultFields'
import type { ResultRound, ResultStage } from './workoutResultApi'

type Fields = {
  edits: Record<string, string>
  errors: Record<string, string>
  change: (name: string, value: string) => void
}

function Field({ name, label, initial, fields, time, decimal, maxMinutes }: {
  name: string
  label: string
  initial?: number | string | null
  fields: Fields
  time?: boolean
  decimal?: boolean
  maxMinutes?: number
}) {
  const error = fields.errors[name]
  return (
    <div className="min-w-0">
      <label htmlFor={name} className="block text-sm font-medium">{label}</label>
      <input id={name} name={name} value={fields.edits[name] ?? initial ?? ''} autoComplete="off"
        onChange={event => fields.change(name, event.target.value)}
        placeholder={time ? 'мм:сс' : undefined} inputMode={time ? 'text' : decimal ? 'decimal' : 'numeric'}
        className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 tabular-nums focus:outline-lime-700 aria-invalid:border-red-600"
        aria-invalid={Boolean(error)} aria-describedby={error ? `${name}-error` : maxMinutes != null ? `${name}-limit` : undefined} />
      {maxMinutes != null && !error && <p id={`${name}-limit`} className="mt-1 text-sm text-stone-600">До {maxMinutes} мин. включительно</p>}
      {error && <p id={`${name}-error`} className="text-sm text-red-700">{error}</p>}
    </div>
  )
}

function ExerciseFields({ exercise, iteration, values, fields }: {
  exercise: WorkoutExercise
  iteration: number
  values: MetricValueDTO[]
  fields: Fields
}) {
  const details = useQuery({
    queryKey: ['exercise-details', exercise.id],
    queryFn: ({ signal }) => catalogApi.getExercise(exercise.id, signal),
    retry: false, staleTime: 30000,
  })
  const parameters = details.data?.parameters ?? []
  // Уже сохранённые значения должны попасть в запрос даже без справочника.
  const ids = new Set([
    ...parameters.map(metric => metric.id),
    ...values.map(metric => metric.metricId),
    ...(exercise.metricValues ?? []).map(metric => metric.metricId),
  ])
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold">{exercise.position}. {exercise.name}</legend>
      {details.isPending && <p role="status">Загрузка показателей…</p>}
      {details.isError && <button type="button" className="text-sm text-lime-800"
        onClick={() => void details.refetch()}>Повторить загрузку показателей</button>}
      {details.isSuccess && ids.size === 0 && <p className="text-sm text-stone-600">Нет показателей для ввода</p>}
      <div className="grid grid-cols-2 gap-3">
        {[...ids].map(id => {
          const metric = parameters.find(item => item.id === id)
          const name = `${exercise.roundExerciseId}.${iteration}.${id}`
          const label = metric ? [metric.name, metric.unit].filter(Boolean).join(', ') : `Показатель ${id.slice(0, 8)}`
          return (
            <div key={id}>
              {metric?.valueType === 'INTEGER' && <input type="hidden" name="integerMetric" value={name} />}
              <Field name={name} label={label} initial={values.find(item => item.metricId === id)?.value}
                fields={fields} decimal={metric?.valueType !== 'INTEGER'} />
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

function RoundFields({ round, scores, fields }: { round: WorkoutRound; scores: ResultRound[]; fields: Fields }) {
  const [added, setAdded] = useState<number[]>([])
  const exercises = round.exercises.filter(item => item.roundExerciseId)
  if (!exercises.length) return null
  const iterations = new Set([...scores.map(item => item.iteration), ...added])
  if (!iterations.size) iterations.add(1)
  function addIteration() {
    let next = 1
    while (iterations.has(next)) next++
    setAdded([...iterations, next])
  }

  return (
    <div className="space-y-3">
      {[...iterations].sort((a, b) => a - b).map(iteration => {
        const saved = scores.find(item => item.iteration === iteration)
        return (
          <fieldset key={iteration} className="space-y-2 rounded-xl bg-stone-50 p-3"
            onChange={() => { if (!added.includes(iteration)) setAdded([...added, iteration]) }}>
            <legend className="text-sm font-bold">Раунд {round.position} · выполнение {iteration}</legend>
            <input type="hidden" name={round.id} value={iteration} />
            {exercises.map(exercise => (
              <ExerciseFields key={exercise.roundExerciseId} exercise={exercise} iteration={iteration} fields={fields}
                values={saved?.exercises.find(item => item.roundExerciseId === exercise.roundExerciseId)?.metricValues ?? []} />
            ))}
          </fieldset>
        )
      })}
      <button type="button" className="py-2 text-sm font-bold text-lime-800" onClick={addIteration}>
        + Ещё одно выполнение раунда {round.position}
      </button>
    </div>
  )
}

export function StageFields({ stage, score, fields }: { stage: WorkoutStage; score?: ResultStage; fields: Fields }) {
  const keys = scoreKeys(stage.complexFormat)
  const { edits, errors, change } = fields
  const rxName = `${stage.id}.rx`
  const rx = edits[rxName] == null ? score?.rx : edits[rxName] === 'yes'
  return (
    <section className="space-y-4 rounded-2xl bg-white p-4" aria-label={stage.format}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-black">{stage.format}</h3>
        <span className="rounded-full bg-lime-100 px-3 py-1 text-sm font-bold">
          {stage.complexFormat === 'FOR_TIME' ? 'For Time' : stage.complexFormat}
        </span>
      </div>
      {keys?.length === 0 && <p className="text-sm text-stone-600">Для этого этапа нет обязательных показателей.</p>}
      {keys?.map(key => {
        if (key === 'rx') return (
          <fieldset key={key} aria-describedby={errors[rxName] ? `${rxName}-error` : undefined}>
            <legend className="text-sm font-medium">{labels.rx}</legend>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {[true, false].map(value => (
                <label key={String(value)} className="flex items-center gap-2 rounded-lg border border-stone-300 p-2 has-checked:border-lime-700 has-checked:bg-lime-50">
                  <input type="radio" name={rxName} value={value ? 'yes' : 'no'} checked={rx === value}
                    onChange={event => change(rxName, event.target.value)}
                    aria-invalid={Boolean(errors[rxName])} className="accent-lime-800" />
                  {value ? 'Да' : 'Нет'}
                </label>
              ))}
            </div>
            {errors[rxName] && <p id={`${rxName}-error`} className="text-sm text-red-700">{errors[rxName]}</p>}
          </fieldset>
        )
        const time = key === 'elapsedSeconds'
        const initial = displayValue(score, key) || (key === 'additionalRepetitions' ? '0' : '')
        return <Field key={key} name={`${stage.id}.${key}`} label={time ? 'Время, мм:сс' : labels[key]}
          maxMinutes={stageScoreLimit(key, stage.timeLimitSeconds)}
          initial={initial} time={time} fields={fields} />
      })}
      {stage.rounds.some(round => round.exercises.some(item => item.roundExerciseId)) && (
        <details className="space-y-4 border-t border-stone-200 pt-3" open={score?.rounds?.length ? true : undefined}>
          <summary className="cursor-pointer font-semibold text-lime-800">Детализация по раундам</summary>
          <p className="text-sm text-stone-600">Заполните только нужные упражнения. Пустые строки не сохранятся.</p>
          {stage.rounds.map(round => <RoundFields key={round.id} round={round} fields={fields}
            scores={score?.rounds?.filter(item => item.roundId === round.id) ?? []} />)}
        </details>
      )}
    </section>
  )
}
