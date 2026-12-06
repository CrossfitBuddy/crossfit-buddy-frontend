import { useQuery } from '@tanstack/react-query'
import { Alert, Button } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../../app/auth/useAuth'
import { getApiErrorStatus } from '../../../api/session'
import { exerciseParams, formatClock } from '../card/workoutCardFormat'
import { workoutCardApi } from '../card/workoutCardApi'
import { workoutExecutionApi } from './workoutExecutionApi'

function StageClock({ startedAt, limit, interval }: {
  startedAt: string
  limit?: number | null
  interval?: number | null
}) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [])

  const elapsed = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000))
  const remaining = limit == null ? null : Math.max(0, limit - elapsed)
  const intervalRemaining = interval && interval > 0 && remaining !== 0
    ? Math.min(interval - elapsed % interval, remaining ?? interval)
    : null

  return (
    <div className="space-y-1">
      <p>{remaining === null ? 'Прошло' : 'Осталось'} <strong className="text-2xl tabular-nums">{formatClock(remaining ?? elapsed)}</strong></p>
      {intervalRemaining !== null && <p>До конца интервала: {formatClock(intervalRemaining)}</p>}
      {remaining === 0 && <p role="status">Время этапа вышло</p>}
    </div>
  )
}

export function WorkoutExecutionPage() {
  const { workoutId = '' } = useParams()
  const { user, activeRole, signOut } = useAuth()
  const accountKey = `${user?.id}:${activeRole}`
  const enabled = Boolean(workoutId && user && activeRole === 'ATHLETE')
  const workout = useQuery({
    queryKey: ['workout-card', accountKey, workoutId],
    queryFn: ({ signal }) => workoutCardApi.getWorkout(workoutId, signal),
    enabled, retry: false,
  })
  const execution = useQuery({
    queryKey: ['workout-execution', accountKey, workoutId],
    queryFn: ({ signal }) => workoutExecutionApi.get(workoutId, signal),
    enabled, retry: false,
  })
  const unauthorized = [execution.error, workout.error].some(error => getApiErrorStatus(error) === 401)

  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])

  const current = execution.data?.complexes.find(complex => complex.complexId === execution.data?.currentComplexId)
  const stage = workout.data?.stages.find(item => item.id === current?.complexId)
  const cardPath = `/workouts/${encodeURIComponent(workoutId)}`

  return (
    <main className="space-y-4 p-6">
      <Link to={cardPath} className="font-bold text-lime-800">К карточке тренировки</Link>
      <h1 className="text-2xl font-black">Выполнение тренировки</h1>
      {workout.isPending || execution.isPending ? (
        <p role="status">Загрузка выполнения…</p>
      ) : workout.isError || execution.isError ? (
        <Alert type="error" showIcon title="Не удалось загрузить выполнение тренировки"
          action={<Button onClick={() => { void workout.refetch(); void execution.refetch() }}>Повторить</Button>} />
      ) : stage && current?.startedAt ? (
        <section className="space-y-3 rounded-2xl bg-white p-4">
          <h2 className="text-xl font-bold">{stage.format} · {stage.complexFormat}</h2>
          <StageClock key={current.complexId} startedAt={current.startedAt}
            limit={current.timeLimitSeconds ?? stage.timeLimitSeconds}
            interval={stage.complexFormat === 'EMOM' ? stage.intervalSeconds : null} />
          {stage.rounds.map(round => (
            <div key={round.id}>
              <h3 className="font-bold">Раунд {round.position}</h3>
              <ol className="list-decimal pl-5">
                {round.exercises.map(exercise => (
                  <li key={`${exercise.id}-${exercise.position}`}>
                    {[exercise.name, ...exerciseParams(exercise)].join(' · ')}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>
      ) : (
        <p>У тренировки нет текущего этапа.</p>
      )}
    </main>
  )
}
