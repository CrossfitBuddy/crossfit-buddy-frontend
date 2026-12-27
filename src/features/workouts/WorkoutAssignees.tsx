import { useQuery } from '@tanstack/react-query'
import { Button, Checkbox, Spin } from 'antd'
import { useEffect } from 'react'
import { getApiErrorStatus } from '../../api/session'
import { fetchActiveSubscribers } from '../subscriptions/subscriptionsApi'
import type { SubscriptionPerson } from '../subscriptions/types'
import { workoutAssigneesQueryKey } from './workoutsQueryKeys'

export function WorkoutAssignees({ accountId, value, disabled, onChange, onSessionExpired }: {
  accountId: string
  value: SubscriptionPerson[]
  disabled: boolean
  onChange: (value: SubscriptionPerson[]) => void
  onSessionExpired: () => void
}) {
  const subscribers = useQuery({
    queryKey: [...workoutAssigneesQueryKey, accountId],
    queryFn: ({ signal }) => fetchActiveSubscribers(signal), retry: false, staleTime: 30000,
  })
  const status = getApiErrorStatus(subscribers.error)
  useEffect(() => { if (status === 401) onSessionExpired() }, [status, onSessionExpired])
  const active = subscribers.data ?? []
  const options = [
    ...active.map(athlete => ({ value: athlete.id, label: athlete.name })),
    ...value.filter(athlete => !active.some(item => item.id === athlete.id)).map(athlete => ({
      value: athlete.id, label: subscribers.isSuccess ? `${athlete.name} (подписка неактивна)` : athlete.name,
    })),
  ]
  const select = (ids: string[]) => {
    const byId = new Map([...value, ...active].map(athlete => [athlete.id, athlete]))
    onChange(ids.flatMap(id => byId.has(id) ? [byId.get(id)!] : []))
  }
  return <section className="space-y-3 rounded-2xl bg-white p-4" aria-labelledby="workout-assignees">
    <h2 id="workout-assignees" className="text-lg font-bold">Назначить атлетам</h2>
    <p className="text-sm text-stone-600">Выберите подписчиков. Если никого не выбрать, тренировка сохранится у вас.</p>
    <fieldset disabled={disabled} className="flex flex-col gap-3">
      <legend className="sr-only">Атлеты для назначения</legend>
      {subscribers.isPending && <div role="status" className="flex items-center gap-2"><Spin size="small" />Загрузка подписчиков…</div>}
      {subscribers.isError && <div role="alert" className="space-y-2">
        <p>Не удалось загрузить подписчиков. Ваш выбор сохранён.</p>
        <Button onClick={() => void subscribers.refetch()} loading={subscribers.isFetching} disabled={disabled}>Повторить загрузку подписчиков</Button>
      </div>}
      {subscribers.isSuccess && !active.length && <p className="text-sm text-stone-500">Активных подписчиков пока нет. Можно сохранить тренировку для себя.</p>}
      {options.length > 0 && <Checkbox.Group<string> className="!grid gap-3" options={options}
        value={value.map(athlete => athlete.id)} onChange={select} disabled={disabled} />}
      <Button className="self-start" size="small" onClick={() => void subscribers.refetch()} loading={subscribers.isFetching} disabled={disabled}>
        Обновить список
      </Button>
    </fieldset>
  </section>
}
