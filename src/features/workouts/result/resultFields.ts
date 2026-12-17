import type { WorkoutStage } from '../card/types'
import { readRounds } from '../execution/readRounds'
import { stageScoreLimit } from '../execution/stageLimits'
import { formatClock } from '../card/workoutCardFormat'
import type { ResultRequest, ResultStage } from './workoutResultApi'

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

export function matchesPlan(stages: WorkoutStage[], scores: ResultStage[]) {
  return scores.every(score => {
    const stage = stages.find(item => item.id === score.complexId)
    return stage && (score.rounds ?? []).every(saved => {
      const round = stage.rounds.find(item => item.id === saved.roundId)
      return round && saved.exercises.every(value =>
        round.exercises.some(item => item.roundExerciseId === value.roundExerciseId))
    })
  })
}

export function readResult(form: FormData, stages: WorkoutStage[], complete: boolean) {
  const errors: Errors = {}
  function number(name: string, kind: 'time' | 'count', required = false) {
    const raw = String(form.get(name) ?? '').trim()
    if (!raw) {
      if (required) errors[name] = 'Заполните поле'
      return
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

  const integers = new Set(form.getAll('integerMetric'))
  function parseMetric(name: string, raw: string) {
    const value = Number(raw.replace(',', '.'))
    if (!/^-?\d+(?:[.,]\d+)?$/.test(raw) || !Number.isFinite(value)) {
      errors[name] = 'Введите число'
    } else if (integers.has(name) && !Number.isInteger(value)) {
      errors[name] = 'Введите целое число'
    }
    return value
  }

  const request: ResultRequest = {
    comment: String(form.get('comment') ?? '').trim() || null,
    stages: stages.map(stage => {
      const score: ResultStage = { complexId: stage.id, rounds: readRounds(form, stage.rounds, parseMetric) }
      for (const key of scoreKeys(stage.complexFormat) ?? []) {
        const name = `${stage.id}.${key}`
        if (key === 'rx') {
          const value = form.get(name)
          if (value != null) score.rx = value === 'yes'
          else if (complete) errors[name] = 'Выберите «Да» или «Нет»'
        } else {
          const value = number(name, key === 'elapsedSeconds' ? 'time' : 'count', complete)
          const max = stageScoreLimit(key, stage.timeLimitSeconds)
          if (!errors[name] && max != null && value != null && value > max) {
            errors[name] = `Введите не больше ${max} мин.`
          }
          score[key] = value
        }
      }
      return score
    }),
  }
  return { request, errors }
}
