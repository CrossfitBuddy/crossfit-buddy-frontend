import { Alert, Button } from 'antd'
import { useRef } from 'react'
import type { WorkoutRound } from '../card/types'
import { RoundMetrics } from './RoundMetrics'
import { readRounds } from './readRounds'
import { stageScoreLimit } from './stageLimits'
import { stageElapsedSeconds, type StageScore } from './workoutExecutionApi'

const fields = {
  AMRAP: { completedRounds: 'Полные раунды', additionalRepetitions: 'Дополнительные повторения' },
  EMOM: { completedMinutes: 'Выполненные минуты' },
  TABATA: { totalRepetitions: 'Всего повторений' },
  FREE: {},
  FOR_TIME: {},
}

export function StageForm({ rounds = [], format, timerOrigin, limit, pending, failed, last, onSubmit }: {
  rounds?: WorkoutRound[]
  format: string
  timerOrigin: number
  limit?: number | null
  pending: boolean
  failed: boolean
  last: boolean
  onSubmit: (score: Omit<StageScore, 'complexId'>) => void
}) {
  const finishedSeconds = useRef<number | null>(null)
  if (!Object.hasOwn(fields, format)) return <p>Неизвестный формат этапа.</p>
  const inputs = Object.entries(fields[format as keyof typeof fields])
  const showRx = format === 'AMRAP' || format === 'FOR_TIME'
  return (
    <form className="space-y-3 border-t border-stone-200 pt-4" onSubmit={event => {
      event.preventDefault()
      if (pending) return
      const values = new FormData(event.currentTarget)
      // Повтор после ошибки сети не должен увеличивать время результата.
      finishedSeconds.current ??= stageElapsedSeconds(timerOrigin, performance.now())
      const elapsed = finishedSeconds.current
      const scores = readRounds(values, rounds)
      onSubmit({
        ...(scores.length && { rounds: scores }),
        ...Object.fromEntries(inputs.map(([key]) => [key, Number(values.get(key))])),
        ...(showRx && { rx: values.has('rx') }),
        ...(format === 'FOR_TIME' && {
          elapsedSeconds: Math.min(elapsed, limit ?? elapsed),
        }),
      })
    }}>
      <fieldset disabled={pending} className="space-y-3">
        <legend className="font-bold">Показатели этапа</legend>
        {rounds.map(round => <RoundMetrics key={round.id} round={round} />)}
        {inputs.map(([name, label]) => (
          <label key={name} className="block">{label}
            <input required name={name} type="number" inputMode="numeric" min="0" step="1"
              max={stageScoreLimit(name, limit) ?? 2147483647}
              className="mt-1 block w-full rounded-lg border border-stone-400 p-2" />
          </label>
        ))}
        {showRx && <label className="block"><input type="checkbox" name="rx" /> По заданию без изменений (RX)</label>}
      </fieldset>
      {failed && <Alert type="error" title="Не удалось завершить этап. Проверьте показатели и повторите попытку." />}
      <Button block type="primary" htmlType="submit" loading={pending}>
        {last ? 'Завершить этап и открыть результат' : 'Завершить этап и начать следующий'}
      </Button>
    </form>
  )
}
