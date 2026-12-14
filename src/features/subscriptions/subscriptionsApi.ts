import { z } from 'zod'
import { api } from '../../api/http'
import type { Subscription, SubscriptionPerson, SubscriptionRole, SubscriptionsApi } from './types'

const statusSchema = z.enum(['PENDING', 'ACTIVE', 'REJECTED', 'CANCELLED'])
const personSchema = z.object({
  id: z.uuid(),
  displayName: z.string().nullish(),
  description: z.string().nullish(),
})
const trainerSchema = personSchema.extend({
  subscriptionId: z.uuid().nullish(),
  subscriptionStatus: statusSchema.nullish(),
})
const subscriptionSchema = z.object({
  id: z.uuid(),
  athlete: personSchema,
  trainer: personSchema,
  status: statusSchema,
})

const trainersPath = '/v1/trainers'
const subscriptionsPath = '/v1/trainer-subscriptions'

function toPerson(person: z.infer<typeof personSchema>): SubscriptionPerson {
  return {
    id: person.id,
    name: person.displayName?.trim() || 'Имя не указано',
    description: person.description ?? undefined,
  }
}

async function listPages<Item>(
  path: string, itemSchema: z.ZodType<Item>, signal?: AbortSignal, q?: string,
): Promise<Item[]> {
  const schema = z.object({
    items: z.array(itemSchema),
    totalPages: z.number().int().nonnegative(),
  })
  const items: Item[] = []
  let page = 0
  let totalPages: number
  do {
    const { data } = await api.get(path, { params: { q: q || undefined, page, size: 100 }, signal })
    const response = schema.parse(data)
    items.push(...response.items)
    totalPages = response.totalPages
    page += 1
  } while (page < totalPages)
  return items
}

export function createSubscriptionsApi(athlete: SubscriptionPerson, role: SubscriptionRole): SubscriptionsApi {
  return {
    searchTrainers: async (query, signal) =>
      (await listPages(trainersPath, trainerSchema, signal, query)).map(toPerson),
    list: async (signal) => {
      if (role === 'ATHLETE') {
        // Trainer search includes the current athlete's subscription for each trainer.
        const trainers = await listPages(trainersPath, trainerSchema, signal)
        return trainers.flatMap((trainer): Subscription[] =>
          trainer.subscriptionId && trainer.subscriptionStatus
            ? [{ id: trainer.subscriptionId, status: trainer.subscriptionStatus, athlete, trainer: toPerson(trainer) }]
            : [],
        )
      }

      const [incoming, active] = await Promise.all([
        listPages(subscriptionsPath + '/incoming', subscriptionSchema, signal),
        listPages(subscriptionsPath + '/active', subscriptionSchema, signal),
      ])
      return Array.from(new Map([...incoming, ...active].map(item => [item.id, {
        ...item, athlete: toPerson(item.athlete), trainer: toPerson(item.trainer),
      }])).values())
    },
    request: async (trainerId) => {
      await api.post(`${trainersPath}/${trainerId}/subscriptions`)
    },
    respond: async (id, decision) => {
      await api.patch(`${subscriptionsPath}/${id}/${decision}`)
    },
    end: async (id) => {
      await api.delete(`${subscriptionsPath}/${id}`)
    },
  }
}

export async function fetchActiveSubscribers(signal?: AbortSignal): Promise<SubscriptionPerson[]> {
  const subscriptions = await listPages(subscriptionsPath + '/active', subscriptionSchema, signal)
  return Array.from(new Map(subscriptions
    .filter(subscription => subscription.status === 'ACTIVE')
    .map(subscription => [subscription.athlete.id, toPerson(subscription.athlete)])).values())
}
