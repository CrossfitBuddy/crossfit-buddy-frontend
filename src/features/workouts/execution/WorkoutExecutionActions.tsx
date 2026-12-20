import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Popconfirm } from 'antd'
import { useNavigate } from 'react-router-dom'
import { getApiErrorCode, getApiErrorStatus } from '../../../api/session'
import { workoutsListQueryKey } from '../workoutsQueryKeys'
import type { WorkoutDetails } from '../card/types'
import { workoutExecutionApi } from './workoutExecutionApi'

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
    mutationFn: async (operation: 'start' | 'cancel' | 'copy') => {
      if (operation === 'copy') return workoutExecutionApi.copy(workout.id)
      await workoutExecutionApi[operation](workout.id)
    },
    onSuccess: async (copiedId, operation) => {
      if (operation !== 'copy') {
        queryClient.removeQueries({ queryKey: ['workout-execution', accountKey, workout.id] })
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: workoutsListQueryKey }),
        queryClient.invalidateQueries({ queryKey: ['workout-card', accountKey, workout.id] }),
      ])
      if (copiedId) navigate(`/workouts/${encodeURIComponent(copiedId)}`)
      if (operation === 'start') navigate(executionPath)
    },
    onError: (error) => {
      if (getApiErrorStatus(error) === 401) onSessionExpired()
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
