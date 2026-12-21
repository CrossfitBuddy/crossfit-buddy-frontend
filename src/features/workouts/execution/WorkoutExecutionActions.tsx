import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Popconfirm } from 'antd'
import { useNavigate } from 'react-router-dom'
import { getApiErrorCode, getApiErrorStatus } from '../../../api/session'
import { workoutsListQueryKey } from '../workoutsQueryKeys'
import type { WorkoutDetails } from '../card/types'
import { workoutExecutionApi } from './workoutExecutionApi'
import { useWorkoutRequestGuard } from './useWorkoutRequestGuard'

export function WorkoutExecutionActions({ workout, accountKey, onSessionExpired }: {
  workout: WorkoutDetails
  accountKey: string
  onSessionExpired: () => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const cardPath = `/workouts/${encodeURIComponent(workout.id)}`
  const executionPath = `${cardPath}/execution`

  const action = useMutation({
    onMutate: useWorkoutRequestGuard(accountKey, workout.id),
    mutationFn: async (operation: 'start' | 'cancel' | 'copy') => {
      if (operation === 'start') return { operation, execution: await workoutExecutionApi.start(workout.id) }
      if (operation === 'copy') return { operation, copiedId: await workoutExecutionApi.copy(workout.id) }
      await workoutExecutionApi.cancel(workout.id)
      return { operation }
    },
    onSuccess: async (result, _, isCurrent) => {
      if (!isCurrent()) return
      const executionKey = ['workout-execution', accountKey, workout.id]
      const cardKey = ['workout-card', accountKey, workout.id]
      if (result.operation === 'start') {
        queryClient.setQueryData(executionKey, result.execution)
        queryClient.setQueryData(cardKey, { ...workout, instanceStatus: 'IN_PROGRESS' })
        // Экран сразу использует ответ старта и сам обновляет карточку в фоне.
        navigate(executionPath)
        void queryClient.invalidateQueries({ queryKey: workoutsListQueryKey })
        return
      }
      if (result.operation === 'cancel') queryClient.removeQueries({ queryKey: executionKey })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: workoutsListQueryKey }),
        queryClient.invalidateQueries({ queryKey: cardKey }),
      ])
      if (result.operation === 'copy' && isCurrent()) navigate(`/workouts/${encodeURIComponent(result.copiedId)}`)
    },
    onError: (error, _, isCurrent) => {
      if (isCurrent?.() && getApiErrorStatus(error) === 401) onSessionExpired()
    },
  })

  const inProgress = workout.instanceStatus === 'IN_PROGRESS'
  const canStart = workout.instanceStatus === 'NEW' && workout.status === 'READY' && workout.stages.length > 0

  return (
    <section aria-label="Действия с тренировкой" className="space-y-3 rounded-2xl bg-white p-4">
      {(canStart || inProgress) && (
        <Button type="primary" block disabled={action.isPending}
          onClick={() => inProgress ? navigate(executionPath) : action.mutate('start')}>
          {inProgress ? 'Продолжить тренировку' : 'Начать тренировку'}
        </Button>
      )}
      {inProgress && (
        <Popconfirm title="Отменить выполнение тренировки?" okText="Отменить тренировку" cancelText="Назад"
          onConfirm={() => action.mutate('cancel')} disabled={action.isPending}>
          <Button danger block disabled={action.isPending}>Отменить тренировку</Button>
        </Popconfirm>
      )}
      <Button block disabled={action.isPending} onClick={() => action.mutate('copy')}>Скопировать тренировку</Button>
      {action.isError && (
        <Alert type="error" showIcon title={getApiErrorCode(action.error) === 'ACTIVE_WORKOUT_EXISTS'
          ? 'У вас уже есть тренировка в процессе. Сохраните её итоговый результат или отмените выполнение перед новым стартом.'
          : 'Не удалось выполнить действие. Проверьте статус тренировки и попробуйте ещё раз.'} />
      )}
    </section>
  )
}
