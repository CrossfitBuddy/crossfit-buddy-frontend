import type { WorkoutRound, WorkoutStage } from '../card/types'
import { formatClock } from '../card/workoutCardFormat'
import type { ResultRequest, ResultRound, ResultStage } from './workoutResultApi'

export const labels = {
  completedRounds: 'Полные раунды',
  additionalRepetitions: 'Дополнительные повторения',
  elapsedSeconds: 'Время',
  completedMinutes: 'Выполненные минуты',
  totalRepetitions: 'Всего повторений',
  rx: 'По заданию без изменений (RX)',
}

export type ScoreKey = keyof typeof labels
const formats = new Map<string, ScoreKey[]>([
  ['AMRAP', ['completedRounds', 'additionalRepetitions', 'rx']],
  ['FOR_TIME', ['elapsedSeconds', 'rx']],
  ['EMOM', ['completedMinutes']],
  ['TABATA', ['totalRepetitions']],
  ['FREE', []],
])

export function scoreKeys(format: string) {
  return formats.get(format)
}

export function displayValue(score: ResultStage | undefined, field: ScoreKey) {
  const value = score?.[field]
  if (value == null) return ''
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет'
  return field === 'elapsedSeconds' ? formatClock(value).padStart(5, '0') : String(value)
}

type Errors = Record<string, string>

export function readResult(form: FormData, stages: WorkoutStage[], complete: boolean) {
  const errors: Errors = {}
  function number(name: string, kind: 'time' | 'weight' | 'count', required = false) {
    const raw = String(form.get(name) ?? '').trim()
    if (!raw) {
      if (required) errors[name] = 'Заполните поле'
      return
    }
    if (kind === 'weight') {
      if (!/^\d{1,5}([.,]\d{1,2})?$/.test(raw)) errors[name] = 'Введите вес от 0 до 99 999,99 кг'
      return Number(raw.replace(',', '.'))
    }
    if (kind === 'time') {
      const match = /^(\d+):([0-5]\d)$/.exec(raw)
      const seconds = match && Number(match[1]) * 60 + Number(match[2])
      if (seconds == null || seconds > 2147483647) {
        errors[name] = 'Введите время в формате мм:сс'
        return
      }
      return seconds
    }
    if (!/^\d+$/.test(raw) || Number(raw) > 2147483647) errors[name] = 'Введите целое число от 0 до 2 147 483 647'
    return Number(raw)
  }

  function readRound(round: WorkoutRound): ResultRound[] {
    return form.getAll(round.id).flatMap(value => {
      const iteration = Number(value)
      const exercises = round.exercises.flatMap(({ roundExerciseId }) => {
        if (!roundExerciseId) return []
        const prefix = `${roundExerciseId}.${iteration}`
        const repetitions = number(`${prefix}.repetitions`, 'count')
        const weightKg = number(`${prefix}.weightKg`, 'weight')
        return repetitions == null && weightKg == null ? [] : [{ roundExerciseId, repetitions, weightKg }]
      })
      return exercises.length ? [{ roundId: round.id, iteration, exercises }] : []
    })
  }

  const request: ResultRequest = {
    comment: String(form.get('comment') ?? '').trim() || null,
    stages: stages.map(stage => {
      const score: ResultStage = { complexId: stage.id, rounds: stage.rounds.flatMap(readRound) }
      for (const key of scoreKeys(stage.complexFormat) ?? []) {
        const name = `${stage.id}.${key}`
        if (key === 'rx') {
          const value = form.get(name)
          if (value != null) score.rx = value === 'yes'
          else if (complete) errors[name] = 'Выберите «Да» или «Нет»'
        } else {
          score[key] = number(name, key === 'elapsedSeconds' ? 'time' : 'count', complete)
        }
      }
      return score
    }),
  }
  return { request, errors }
}
