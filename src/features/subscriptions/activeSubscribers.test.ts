import { beforeEach, expect, it, vi } from 'vitest'
import { api } from '../../api/http'
import { fetchActiveSubscribers } from './subscriptionsApi'

vi.mock('../../api/http', () => ({ api: { get: vi.fn() } }))
const id = '883d7e98-ea5f-45a1-b3aa-555134764321'
const secondId = '883d7e98-ea5f-45a1-b3aa-555134764322'
const subscription = (athleteId: string, status = 'ACTIVE') => ({
  id: '883d7e98-ea5f-45a1-b3aa-555134764323', status,
  athlete: { id: athleteId, displayName: '  Атлет  ', description: 'Описание' }, trainer: { id, displayName: 'Тренер' },
})
beforeEach(() => vi.resetAllMocks())

it('получает все страницы активных подписчиков и использует ID атлета, а не подписки', async () => {
  vi.mocked(api.get).mockResolvedValueOnce({ data: { items: [subscription(id)], totalPages: 2 } })
    .mockResolvedValueOnce({ data: { items: [subscription(secondId), subscription(id), subscription(secondId, 'PENDING')], totalPages: 2 } })
  const signal = new AbortController().signal
  expect(await fetchActiveSubscribers(signal)).toEqual([
    { id, name: 'Атлет', description: 'Описание' }, { id: secondId, name: 'Атлет', description: 'Описание' },
  ])
  expect(api.get).toHaveBeenNthCalledWith(1, '/v1/trainer-subscriptions/active', { params: { q: undefined, page: 0, size: 100 }, signal })
  expect(api.get).toHaveBeenNthCalledWith(2, '/v1/trainer-subscriptions/active', { params: { q: undefined, page: 1, size: 100 }, signal })
})

it('принимает пустой список и отклоняет ответ без серверных ID', async () => {
  vi.mocked(api.get).mockResolvedValueOnce({ data: { items: [], totalPages: 0 } })
  expect(await fetchActiveSubscribers()).toEqual([])
  vi.mocked(api.get).mockResolvedValueOnce({ data: { items: [subscription('invalid')], totalPages: 1 } })
  await expect(fetchActiveSubscribers()).rejects.toThrow()
})

it('передаёт ошибку API вызывающему компоненту', async () => {
  const error = { isAxiosError: true, response: { status: 401 } }
  vi.mocked(api.get).mockRejectedValue(error)
  await expect(fetchActiveSubscribers()).rejects.toBe(error)
})
