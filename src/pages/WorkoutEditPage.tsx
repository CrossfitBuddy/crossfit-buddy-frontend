import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Spin, message } from 'antd'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getApiErrorStatus } from '../api/session'
import { useAuth } from '../app/auth/useAuth'
import { CreateWorkoutError } from '../features/workouts/createWorkoutTypes'
import { fetchOwnWorkoutApi, type FetchOwnWorkoutApi } from '../features/workouts/fetchOwnWorkoutApi'
import { activateWorkoutDraft, hasWorkoutDraft, getWorkoutDraft, getWorkoutDraftSource, replaceWorkoutDraft, useWorkoutDraft } from '../features/workouts/workoutDraft'
import { updateOwnWorkoutApi, type UpdateOwnWorkoutApi } from '../features/workouts/updateOwnWorkoutApi'
import { WorkoutFormPage } from './WorkoutFormPage'

type WorkoutEditPageProps = {
  fetchApi?: FetchOwnWorkoutApi
  updateApi?: UpdateOwnWorkoutApi
}

export function WorkoutEditPage({ fetchApi = fetchOwnWorkoutApi, updateApi = updateOwnWorkoutApi }: WorkoutEditPageProps) {
  const { workoutId } = useParams()
  const { signOut, user, activeRole } = useAuth()
  const id = workoutId ?? ''
  const accountKey = `${user?.id}:${activeRole}`
  const sourceKey = `${accountKey}:${id}`
  useWorkoutDraft()
  useLayoutEffect(() => { activateWorkoutDraft(sourceKey) }, [sourceKey])
  const loaded = getWorkoutDraftSource() === sourceKey
  const initializedSource = useRef<string | null>(loaded ? sourceKey : null)
  const [formVersion, setFormVersion] = useState(0)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const workout = useQuery({
    queryKey: ['workout-edit', id, accountKey],
    queryFn: ({ signal }) => fetchApi.fetchOwnWorkout(id, signal, user?.id),
    enabled: Boolean(id && user) && !hasWorkoutDraft(sourceKey),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const status = workout.error instanceof CreateWorkoutError ? workout.error.status : getApiErrorStatus(workout.error)

  useEffect(() => {
    if (status === 401) signOut()
  }, [status, signOut])

  useEffect(() => {
    if (workout.data && !workout.isFetching && !workout.isError && !loaded && initializedSource.current !== sourceKey) {
      initializedSource.current = sourceKey
      replaceWorkoutDraft(workout.data, sourceKey)
    }
  }, [workout.data, workout.isFetching, workout.isError, loaded, sourceKey])

  const reload = async () => {
    const current = getWorkoutDraft()
    const result = await workout.refetch()
    if (!mounted.current || getWorkoutDraft() !== current) return
    if (result.isError || !result.data) {
      message.error('Не удалось загрузить актуальные данные. Ваши правки сохранены в форме.')
      return
    }
    replaceWorkoutDraft(result.data, sourceKey)
    setFormVersion((current) => current + 1)
  }

  if (!id) return <Alert type="warning" showIcon title="Некорректная ссылка на тренировку" />
  if (!loaded && workout.isError) {
    return (
      <div className="space-y-4 p-6" role="alert">
        <Alert type="error" showIcon title={status === 404 ? 'Тренировка не найдена' : status === 403 ? 'Нет доступа к редактированию' : 'Не удалось загрузить тренировку'} />
        <Button onClick={() => void workout.refetch()}>Повторить загрузку</Button>
        <Link className="font-bold text-lime-800" to={`/workouts/${id}`}>К тренировке</Link>
      </div>
    )
  }
  if (!loaded) return <div role="status" className="flex items-center gap-3 p-6"><Spin />Загрузка тренировки…</div>
  return (
    <WorkoutFormPage key={`${sourceKey}:${formVersion}`} mode="edit" workoutId={id} heading="Редактирование"
      updateApi={updateApi} cancelTo={`/workouts/${id}`} onReloadFromServer={reload} />
  )
}
