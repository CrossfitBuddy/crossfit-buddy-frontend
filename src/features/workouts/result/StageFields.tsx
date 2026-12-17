import { useState } from 'react'
import type { WorkoutRound, WorkoutStage } from '../card/types'
import { displayValue, labels, scoreKeys } from './resultFields'
import type { ResultRound, ResultStage } from './workoutResultApi'

type Errors = Record<string, string>

function Field({ name, label, initial, errors, time, weight }: {
  name: string
  label: string
  initial?: number | string | null
  errors: Errors
  time?: boolean
  weight?: boolean
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={name} className="block text-sm font-medium">{label}</label>
      <input id={name} name={name} defaultValue={initial ?? ''} autoComplete="off"
        placeholder={time ? 'мм:сс' : undefined} inputMode={time ? 'text' : weight ? 'decimal' : 'numeric'}
        className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 tabular-nums focus:outline-lime-700 aria-invalid:border-red-600"
        aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `${name}-error` : undefined} />
      {errors[name] && <p id={`${name}-error`} className="text-sm text-red-700">{errors[name]}</p>}
    </div>
  )
}

function RoundFields({ round, scores, errors }: { round: WorkoutRound; scores: ResultRound[]; errors: Errors }) {
  const [iterations, setIterations] = useState(() => scores.length ? scores.map(item => item.iteration) : [1])
  const exercises = round.exercises.filter(item => item.roundExerciseId)
  if (!exercises.length) return null
  return (
    <div className="space-y-3">
      {iterations.map(iteration => {
        const saved = scores.find(item => item.iteration === iteration)
        return (
          <fieldset key={iteration} className="space-y-2 rounded-xl bg-stone-50 p-3">
            <legend className="text-sm font-bold">Раунд {round.position} · выполнение {iteration}</legend>
            <input type="hidden" name={round.id} value={iteration} />
            {exercises.map(exercise => {
              const value = saved?.exercises.find(item => item.roundExerciseId === exercise.roundExerciseId)
              const prefix = `${exercise.roundExerciseId}.${iteration}`
              return (
                <fieldset key={prefix}>
                  <legend className="mb-1 text-sm font-semibold">{exercise.position}. {exercise.name}</legend>
                  <div className="grid grid-cols-2 gap-3">
                    <Field name={`${prefix}.repetitions`} label="Повторения" initial={value?.repetitions} errors={errors} />
                    <Field name={`${prefix}.weightKg`} label="Вес, кг" weight initial={value?.weightKg} errors={errors} />
                  </div>
                </fieldset>
              )
            })}
          </fieldset>
        )
      })}
      <button type="button" className="py-2 text-sm font-bold text-lime-800"
        onClick={() => setIterations(prev => {
          const used = new Set(prev)
          let next = 1
          while (used.has(next)) next++
          return [...prev, next].sort((a, b) => a - b)
        })}>
        + Ещё одно выполнение раунда {round.position}
      </button>
    </div>
  )
}

export function StageFields({ stage, score, errors }: { stage: WorkoutStage; score?: ResultStage; errors: Errors }) {
  const fields = scoreKeys(stage.complexFormat)
  const rxName = `${stage.id}.rx`
  return (
    <section className="space-y-4 rounded-2xl bg-white p-4" aria-label={stage.format}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-black">{stage.format}</h3>
        <span className="rounded-full bg-lime-100 px-3 py-1 text-sm font-bold">
          {stage.complexFormat === 'FOR_TIME' ? 'For Time' : stage.complexFormat}
        </span>
      </div>
      {fields?.length === 0 && <p className="text-sm text-stone-600">Для этого этапа нет обязательных показателей.</p>}
      {fields?.map(key => {
        if (key === 'rx') return (
          <fieldset key={key} aria-describedby={errors[rxName] ? `${rxName}-error` : undefined}>
            <legend className="text-sm font-medium">{labels.rx}</legend>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {[true, false].map(value => (
                <label key={String(value)} className="flex items-center gap-2 rounded-lg border border-stone-300 p-2 has-checked:border-lime-700 has-checked:bg-lime-50">
                  <input type="radio" name={rxName} value={value ? 'yes' : 'no'} defaultChecked={score?.rx === value}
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
          initial={initial} time={time} errors={errors} />
      })}
      {stage.rounds.some(round => round.exercises.some(item => item.roundExerciseId)) && (
        <details className="space-y-4 border-t border-stone-200 pt-3" open={score?.rounds?.length ? true : undefined}>
          <summary className="cursor-pointer font-semibold text-lime-800">Детализация по раундам</summary>
          <p className="text-sm text-stone-600">Заполните только нужные упражнения. Пустые строки не сохранятся.</p>
          {stage.rounds.map(round => <RoundFields key={round.id} round={round} errors={errors}
            scores={score?.rounds?.filter(item => item.roundId === round.id) ?? []} />)}
        </details>
      )}
    </section>
  )
}
