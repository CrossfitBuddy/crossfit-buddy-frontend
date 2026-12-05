export type SubscriptionRole = 'ATHLETE' | 'TRAINER'
export type SubscriptionStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'CANCELLED'

export type SubscriptionPerson = {
  id: string
  name: string
  description?: string
}

export type Subscription = {
  id: string
  athlete: SubscriptionPerson
  trainer: SubscriptionPerson
  status: SubscriptionStatus
}

export type SubscriptionsApi = {
  searchTrainers: (query: string, signal?: AbortSignal) => Promise<SubscriptionPerson[]>
  list: (signal?: AbortSignal) => Promise<Subscription[]>
  request: (trainerId: string) => Promise<void>
  respond: (subscriptionId: string, decision: 'accept' | 'reject') => Promise<void>
  end: (subscriptionId: string) => Promise<void>
}
