import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, Button, Input, Popconfirm, Tabs } from 'antd'
import { Search } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type {
  Subscription, SubscriptionPerson, SubscriptionRole, SubscriptionStatus, SubscriptionsApi,
} from './types'

const statusLabels = {
  PENDING: ['Запрос отправлен', 'bg-amber-50 text-amber-900'],
  ACTIVE: ['Активна', 'bg-lime-100 text-lime-900'],
  REJECTED: ['Отклонена', 'bg-stone-100 text-stone-700'],
  CANCELLED: ['Завершена', 'bg-stone-100 text-stone-700'],
} satisfies Record<SubscriptionStatus, [string, string]>

type Action = { type: 'request' | 'accept' | 'reject' | 'end'; id: string }

function PersonCard({ person, status, children }: {
  person: SubscriptionPerson
  status?: SubscriptionStatus
  children?: ReactNode
}) {
  const initials = person.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()

  return (
    <li className="rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <div aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#e7efdf] text-sm font-extrabold text-[#3a5b27]">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-extrabold">{person.name}</h3>
          {person.description && <p className="mt-0.5 break-words text-sm text-stone-600">{person.description}</p>}
          {status && <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${statusLabels[status][1]}`}>
            {statusLabels[status][0]}
          </span>}
        </div>
      </div>
      {children && <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div>}
    </li>
  )
}

function ListSection({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="text-lg font-extrabold">{title}</h2>
      {children.length > 0 ? <ul className="space-y-3">{children}</ul> : (
        <p className="rounded-2xl border border-dashed border-stone-300 p-4 text-sm text-stone-600">{empty}</p>
      )}
    </section>
  )
}

function LoadingError({ text, retry }: { text: string; retry: () => void }) {
  return <Alert type="error" showIcon title={text} action={<Button size="small" onClick={retry}>Повторить</Button>} />
}

export function SubscriptionsScreen({ role, sessionKey, api, preview = false }: {
  role: SubscriptionRole
  sessionKey: string
  api: SubscriptionsApi
  preview?: boolean
}) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const isAthlete = role === 'ATHLETE'
  const searchText = search.trim()

  useEffect(() => {
    if (searchText === query) return
    const timeout = window.setTimeout(() => setQuery(searchText), 250)
    return () => window.clearTimeout(timeout)
  }, [searchText, query])

  const subscriptions = useQuery({
    queryKey: ['subscriptions', sessionKey],
    queryFn: ({ signal }) => api.list(signal),
    gcTime: 0,
    retry: false,
  })
  const trainers = useQuery({
    queryKey: ['subscription-trainers', sessionKey, query],
    queryFn: ({ signal }) => api.searchTrainers(query, signal),
    enabled: isAthlete,
    gcTime: 0,
    retry: false,
  })
  const action = useMutation({
    mutationFn: ({ type, id }: Action) => {
      switch (type) {
        case 'request': return api.request(id)
        case 'end': return api.end(id)
        default: return api.respond(id, type)
      }
    },
    onSettled: async () => {
      await subscriptions.refetch()
    },
  })

  const pending = (type: Action['type'], id: string) =>
    action.isPending && action.variables.type === type && action.variables.id === id

  const requestButton = (trainerId: string, repeated = false) => (
    <Button type="primary" size="small" onClick={() => action.mutate({ type: 'request', id: trainerId })}
      disabled={!subscriptions.isSuccess || action.isPending} loading={pending('request', trainerId)}>
      {repeated ? 'Отправить повторно' : 'Отправить запрос'}
    </Button>
  )

  const endButton = (id: string) => (
    <Popconfirm title="Завершить подписку?" okText="Завершить" cancelText="Отмена"
      disabled={action.isPending} onConfirm={() => action.mutateAsync({ type: 'end', id }).catch(() => {})}>
      <Button size="small" danger disabled={action.isPending} loading={pending('end', id)}>Завершить подписку</Button>
    </Popconfirm>
  )

  const entries = subscriptions.data ?? []
  const byTrainer = new Map(entries.map(item => [item.trainer.id, item]))
  const title = isAthlete ? 'Тренеры' : 'Атлеты'

  function athleteCard(trainer: SubscriptionPerson, entry?: Subscription, showEnd = false) {
    const status = entry?.status
    const button = entry?.status === 'ACTIVE'
      ? showEnd && endButton(entry.id)
      : status !== 'PENDING' && requestButton(trainer.id, Boolean(entry))

    return (
      <PersonCard key={trainer.id} person={trainer} status={status}>{button}</PersonCard>
    )
  }

  const listStatus = subscriptions.isPending ? <p role="status" className="text-sm text-stone-600">Загружаем подписки…</p>
    : subscriptions.isError ? <LoadingError text="Не удалось загрузить подписки." retry={() => void subscriptions.refetch()} />
      : null

  return (
    <div className="min-h-full bg-[#f7f7f5] text-[#171c18]">
      <header className="bg-[#101914] px-6 pb-8 pt-12 text-white">
        <p className="text-sm font-bold uppercase tracking-[0.24em] text-[#a3e635]">CrossfitBuddy</p>
        <h1 className="mt-3 text-4xl font-black">{title}</h1>
      </header>

      <div className="space-y-6 p-6">
        {preview && <p className="rounded-xl bg-lime-100 px-3 py-2 text-xs font-bold text-lime-900">Предпросмотр · тестовые данные</p>}
        {action.isError && <Alert type="error" showIcon title="Не удалось выполнить действие. Попробуйте ещё раз." />}

        {isAthlete ? (
          <Tabs items={[
            {
              key: 'search',
              label: 'Поиск',
              children: (
                <div className="space-y-3">
                  <label className="grid gap-1.5 text-sm font-bold">
                    Поиск тренера
                    <Input type="search" value={search} maxLength={200} onChange={event => setSearch(event.target.value)}
                      placeholder="Имя или описание" prefix={<Search aria-hidden="true" size={17} />} />
                  </label>
                  {subscriptions.isError && listStatus}
                  {trainers.isPending || searchText !== query ? <p role="status" className="text-sm text-stone-600">Ищем тренеров…</p>
                    : trainers.isError ? <LoadingError text="Не удалось загрузить тренеров." retry={() => void trainers.refetch()} />
                      : <ListSection title="Доступные тренеры" empty={query ? 'По запросу ничего не найдено.' : 'Тренеров пока нет.'}>
                        {trainers.data.map(trainer => athleteCard(trainer, byTrainer.get(trainer.id)))}
                      </ListSection>}
                </div>
              ),
            },
            {
              key: 'subscriptions',
              label: 'Мои подписки',
              children: listStatus ?? (
                <ListSection title="Мои подписки" empty="У вас пока нет подписок.">
                  {entries.map(item => athleteCard(item.trainer, item, true))}
                </ListSection>
              ),
            },
          ]} />
        ) : listStatus ?? (
              <>
                <ListSection title="Входящие запросы" empty="Новых запросов пока нет.">
                  {entries.filter(item => item.status === 'PENDING').map(item => (
                    <PersonCard key={item.id} person={item.athlete}>
                      <Button type="primary" size="small" disabled={action.isPending} loading={pending('accept', item.id)}
                        onClick={() => action.mutate({ type: 'accept', id: item.id })}>Принять</Button>
                      <Button size="small" disabled={action.isPending} loading={pending('reject', item.id)}
                        onClick={() => action.mutate({ type: 'reject', id: item.id })}>Отклонить</Button>
                    </PersonCard>
                  ))}
                </ListSection>
                <ListSection title="Активные подписчики" empty="Активных подписчиков пока нет.">
                  {entries.filter(item => item.status === 'ACTIVE').map(item => (
                    <PersonCard key={item.id} person={item.athlete}>{endButton(item.id)}</PersonCard>
                  ))}
                </ListSection>
              </>
            )}
      </div>
    </div>
  )
}
