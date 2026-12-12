import type { User } from '../../app/auth/types'
import type { Subscription, SubscriptionPerson, SubscriptionRole, SubscriptionsApi } from './types'

export const subscriptionsPreviewEnabled = import.meta.env.DEV && import.meta.env.VITE_SUBSCRIPTIONS_PREVIEW === 'true'

const coaches: SubscriptionPerson[] = [
  { id: 'coach-anna', name: 'Анна Волкова', description: 'Техника упражнений и первый старт в кроссфите' },
  { id: 'coach-maxim', name: 'Максим Орлов', description: 'Силовая подготовка и тяжёлая атлетика' },
  { id: 'coach-daria', name: 'Дарья Лебедева', description: 'Функциональные тренировки и выносливость' },
]

function seedSubscriptions(person: SubscriptionPerson): Subscription[] {
  return [
    { id: 'athlete-active', athlete: person, trainer: coaches[0], status: 'ACTIVE' },
    { id: 'athlete-rejected', athlete: person, trainer: coaches[2], status: 'REJECTED' },
    { id: 'trainer-pending-1', athlete: { id: 'athlete-ivan', name: 'Иван Мельников' }, trainer: person, status: 'PENDING' },
    { id: 'trainer-pending-2', athlete: { id: 'athlete-ulia', name: 'Юлия Морозова' }, trainer: person, status: 'PENDING' },
    { id: 'trainer-active', athlete: { id: 'athlete-egor', name: 'Егор Кузнецов' }, trainer: person, status: 'ACTIVE' },
  ]
}

// One in-memory demo per account. Switching roles in the same account shows changes on both sides.
const previewSessions = new Map<string, Subscription[]>()

export function createSubscriptionsPreview(account: User, role: SubscriptionRole): SubscriptionsApi {
  const person: SubscriptionPerson = { id: account.id, name: account.displayName }
  const list = () => {
    const existing = previewSessions.get(account.id)
    if (existing) return existing
    const entries = seedSubscriptions(person)
    previewSessions.set(account.id, entries)
    return entries
  }
  const trainers = account.roles.includes('TRAINER') ? [...coaches, person] : coaches
  const own = (item: Subscription) => role === 'ATHLETE' ? item.athlete.id === account.id : item.trainer.id === account.id

  function changeStatus(
    id: string,
    currentStatus: Subscription['status'],
    nextStatus: Subscription['status'],
  ) {
    const entries = list()
    const index = entries.findIndex(item => item.id === id && own(item) && item.status === currentStatus)
    if (index < 0) throw new Error('Статус подписки изменился')
    entries[index] = { ...entries[index], status: nextStatus }
  }

  return {
    searchTrainers: async (query) => {
      const words = query.toLocaleLowerCase('ru').trim().split(/\s+/)
      return trainers.filter((trainer) => {
        const text = `${trainer.name} ${trainer.description ?? ''}`.toLocaleLowerCase('ru')
        return words.every(word => text.includes(word))
      })
    },
    list: async () => list().filter(own),
    request: async (trainerId) => {
      const trainer = trainers.find(item => item.id === trainerId)
      if (role !== 'ATHLETE' || !trainer) throw new Error('Тренер недоступен')
      const entries = list()
      const index = entries.findIndex(item => own(item) && item.trainer.id === trainerId)
      if (index < 0) {
        entries.push({ id: crypto.randomUUID(), athlete: person, trainer, status: 'PENDING' })
      } else {
        const existing = entries[index]
        if (existing.status === 'PENDING' || existing.status === 'ACTIVE') throw new Error('Подписка уже существует')
        entries[index] = { ...existing, status: 'PENDING' }
      }
    },
    respond: async (id, decision) => {
      if (role !== 'TRAINER') throw new Error('Запрос доступен тренеру')
      changeStatus(id, 'PENDING', decision === 'accept' ? 'ACTIVE' : 'REJECTED')
    },
    end: async (id) => changeStatus(id, 'ACTIVE', 'CANCELLED'),
  }
}
