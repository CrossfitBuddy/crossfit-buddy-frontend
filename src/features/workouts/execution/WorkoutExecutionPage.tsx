import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query'
import { Alert, Button } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../../app/auth/useAuth'
import { getApiErrorStatus } from '../../../api/session'
import { formatClock } from '../card/workoutCardFormat'
import { workoutCardApi } from '../card/workoutCardApi'
import { WorkoutResultForm } from '../result/WorkoutResultForm'
import { StageForm } from './StageForm'
import { useWorkoutRequestGuard } from './useWorkoutRequestGuard'
import { stageElapsedSeconds, workoutExecutionApi, type StageScore } from './workoutExecutionApi'

function StageClock({ timerOrigin, limit, interval }: {
  timerOrigin: number
  limit?: number | null
  interval?: number | null
}) {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(performance.now()), 250)
    return () => window.clearInterval(timer)
  }, [])

  const elapsed = stageElapsedSeconds(timerOrigin, now)
  const remaining = limit == null ? null : Math.max(0, limit - elapsed)
  const intervalRemaining = interval && interval > 0 && remaining !== 0
    ? Math.min(interval - elapsed % interval, remaining ?? interval)
    : null

  return (
    <div className="space-y-1">
      <p>{remaining === null ? 'Прошло' : 'Осталось'} <strong className="text-2xl tabular-nums">{formatClock(remaining ?? elapsed)}</strong></p>
      {intervalRemaining !== null && <p>До конца интервала: {formatClock(intervalRemaining)}</p>}
      {remaining === 0 && <p role="status">Время этапа вышло. Проверьте показатели и завершите этап.</p>}
    </div>
  )
}

function isTemporaryError(error: unknown) {
  const status = getApiErrorStatus(error)
  return status == null || status >= 500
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
  const client = useQueryClient()
  const executionKey = ['workout-execution', accountKey, workoutId]
  const execution = useQuery({
    queryKey: executionKey,
    queryFn: ({ signal }) => workoutExecutionApi.get(workoutId, signal),
    enabled, retry: false,
  })
  const complete = useMutation({
    onMutate: useWorkoutRequestGuard(accountKey, workoutId),
    mutationFn: ({ resultId, score }: { resultId: string, score: StageScore }) =>
      workoutExecutionApi.completeStage(workoutId, resultId, score),
    onSuccess: async (data, _, isCurrent) => {
      if (!isCurrent()) return
      await client.cancelQueries({ queryKey: executionKey })
      if (isCurrent()) client.setQueryData(executionKey, data)
    },
    onError: (error, _, isCurrent) => {
      if (!isCurrent?.()) return
      if (getApiErrorStatus(error) === 401) signOut()
      if (getApiErrorStatus(error) === 409) void execution.refetch()
    },
    retry: false,
  })
  const unauthorized = [execution.error, workout.error].some(error => getApiErrorStatus(error) === 401)

  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])

  const blockingError = [workout, execution].some(query => query.isError && !isTemporaryError(query.error))
  const refreshFailed = workout.isRefetchError || execution.isRefetchError
  const retry = (
    <Button loading={workout.isFetching || execution.isFetching}
      onClick={() => { void workout.refetch(); void execution.refetch() }}>Повторить</Button>
  )

  const current = execution.data?.complexes.find(complex => complex.complexId === execution.data?.currentComplexId)
  const stage = workout.data?.stages.find(item => item.id === current?.complexId)
  const resultId = execution.data?.draft?.resultId
  const limit = current?.timeLimitSeconds ?? stage?.timeLimitSeconds
  const cardPath = `/workouts/${encodeURIComponent(workoutId)}`

  return (
    <main className="space-y-4 p-6">
      <Link to={cardPath} className="font-bold text-lime-800">К карточке тренировки</Link>
      <h1 className="text-2xl font-black">Выполнение тренировки</h1>
      {refreshFailed && workout.data && execution.data && !blockingError && (
        <Alert type="warning" showIcon title="Не удалось обновить данные. Показаны последние полученные данные."
          action={retry} />
      )}
      {workout.isPending || execution.isPending ? (
        <p role="status">Загрузка выполнения…</p>
      ) : !workout.data || !execution.data || blockingError ? (
        <Alert type="error" showIcon title="Не удалось загрузить выполнение тренировки" action={retry} />
      ) : execution.data.executionFinished ? (
        execution.data.draft && workout.data.instanceStatus !== 'DONE' ? (
          <WorkoutResultForm key={`${accountKey}:${execution.data.draft.resultId}`} workoutId={workoutId}
            refreshing={execution.isFetching || workout.isFetching || refreshFailed}
            accountKey={accountKey} draft={execution.data.draft} onSessionExpired={signOut}
            stages={workout.data.stages.map(item => ({
              ...item,
              timeLimitSeconds: execution.data.complexes.find(complex => complex.complexId === item.id)?.timeLimitSeconds
                ?? item.timeLimitSeconds,
            }))} />
        ) : (
          <Alert type="warning" title="Черновик недоступен. Проверьте результат в карточке тренировки." />
        )
      ) : stage && current?.startedAt ? (
        <section className="space-y-3 rounded-2xl bg-white p-4">
          <h2 className="text-xl font-bold">{stage.format} · {stage.complexFormat}</h2>
          <StageClock key={current.timerOrigin} timerOrigin={current.timerOrigin}
            limit={limit}
            interval={stage.complexFormat === 'EMOM' ? stage.intervalSeconds : null} />
          {stage.targetRounds != null && <p>Цель по раундам: {stage.targetRounds}</p>}
          {resultId && execution.data.executionFinished === false ? (
            <StageForm key={`score-${resultId}-${current.complexId}-${current.startedAt}`} format={stage.complexFormat} rounds={stage.rounds}
              timerOrigin={current.timerOrigin} limit={limit}
              last={execution.data.complexes.at(-1)?.complexId === current.complexId}
              pending={complete.isPending} failed={complete.isError && complete.variables.score.complexId === current.complexId}
              onSubmit={score => complete.mutate({
                resultId, score: { ...score, complexId: current.complexId },
              })} />
          ) : (
            <Alert type="warning" title="Черновик недоступен. Обновите страницу для продолжения." />
          )}
        </section>
      ) : (
        <p>У тренировки нет текущего этапа.</p>
      )}
    </main>
  )
}
