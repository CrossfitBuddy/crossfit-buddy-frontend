import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Spin } from 'antd'
import { useEffect } from 'react'
import { WorkoutExecutionActions } from '../execution/WorkoutExecutionActions'
import { getApiErrorStatus } from '../../../api/session'
import { fetchWorkoutEditResponse } from '../fetchOwnWorkoutApi'
import { canAthleteEditWorkout } from './workoutPermissions'
import { WorkoutActions } from './WorkoutActions'
import { WorkoutCard } from './WorkoutCard'
import { getWorkoutErrorKind, workoutCardApi } from './workoutCardApi'
import type { WorkoutCardApi } from './types'
import { TrainerWorkoutCard } from '../results/TrainerWorkoutCard'

type WorkoutCardScreenProps = {
  id: string
  accountKey: string
  onSessionExpired: () => void
  onEdit?: () => void
  onDeleted?: () => void
  api?: WorkoutCardApi
  isTrainer?: boolean
  isAthlete?: boolean
}

export function WorkoutCardScreen({ id, accountKey, onSessionExpired, onEdit, onDeleted, isAthlete = false, isTrainer = false, api = workoutCardApi }: WorkoutCardScreenProps) {
  const workout = useQuery({
    queryKey: ['workout-card', accountKey, id],
    queryFn: ({ signal }) => api.getWorkout(id, signal),
    retry: false,
    gcTime: 0,
  })
  const kind = getWorkoutErrorKind(workout.error)
  const permission = onEdit && workout.isSuccess ? canAthleteEditWorkout(workout.data) : false
  const checkOwner = permission === null
  const access = useQuery({
    queryKey: ['workout-edit-access', accountKey, id],
    enabled: checkOwner,
    queryFn: async ({ signal }) => {
      try {
        await fetchWorkoutEditResponse(id, signal)
        return true
      } catch (error) {
        if ([403, 404, 409].includes(getApiErrorStatus(error) ?? 0)) return false
        throw error
      }
    },
    retry: false,
    gcTime: 0,
  })
  const accessError = checkOwner && access.isError ? getWorkoutErrorKind(access.error) : null

  useEffect(() => {
    if (kind === 'unauthorized' || accessError === 'unauthorized') onSessionExpired()
  }, [kind, accessError, onSessionExpired])

  if (workout.isPending) {
    return (
      <div role="status" className="flex items-center gap-3 text-stone-500">
        <Spin />
        Загрузка тренировки…
      </div>
    )
  }

  if (workout.isError) {
    if (kind === 'not-found') {
      return <div role="alert"><Alert type="warning" showIcon title="Тренировка не найдена или недоступна" /></div>
    }
    if (kind === 'forbidden') {
      return <div role="alert"><Alert type="error" showIcon title="Нет доступа к этой тренировке" description="Тренировка недоступна для вашей учётной записи" /></div>
    }
    if (kind === 'invalid-id') {
      return <div role="alert"><Alert type="warning" showIcon title="Некорректная ссылка на тренировку" /></div>
    }
    if (kind === 'unauthorized') {
      return <div role="alert"><Alert type="warning" showIcon title="Сессия истекла. Войдите снова." /></div>
    }
    return (
      <div role="alert">
        <Alert type="error" showIcon title="Не удалось загрузить тренировку" description="Проверьте подключение и попробуйте ещё раз" />
        <Button type="primary" block size="large" className="mt-4" loading={workout.isFetching} onClick={() => void workout.refetch()}>
          Повторить загрузку
        </Button>
      </div>
    )
  }

  const sharedOwner = checkOwner && access.isSuccess && !access.isFetching && access.data
  return <>
    {isAthlete && workout.data.instanceStatus && (
      <WorkoutExecutionActions key={`execution:${accountKey}:${id}`} workout={workout.data} accountKey={accountKey} onSessionExpired={onSessionExpired} />
    )}
    {isTrainer
      ? <TrainerWorkoutCard workout={workout.data} accountKey={accountKey} onSessionExpired={onSessionExpired} />
      : <WorkoutCard workout={workout.data} isAthlete={isAthlete} />}
    {accessError === 'unknown' && (
      <Button block loading={access.isFetching} onClick={() => void access.refetch()}>Повторить проверку доступа</Button>
    )}
    <WorkoutActions key={`${accountKey}:${id}`} workout={workout.data} accountKey={accountKey}
      sharedOwner={sharedOwner} onEdit={onEdit} onDeleted={onDeleted} onSessionExpired={onSessionExpired}
      onRefresh={async () => {
        const fresh = await workout.refetch()
        return fresh.isSuccess ? fresh.data : undefined
      }}
      disabled={workout.isFetching} />
  </>
}
