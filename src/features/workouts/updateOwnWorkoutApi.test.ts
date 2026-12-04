import { beforeEach, expect, it, vi } from 'vitest'
import { api } from '../../api/http'
import { ownWorkoutFixture, ownWorkoutId } from '../../test/ownWorkoutFixture'
import { buildOwnWorkoutRequest } from './buildOwnWorkoutRequest'
import { mapWorkoutEditResponseToDraft } from './ownWorkoutResponse'
import { updateOwnWorkoutApi } from './updateOwnWorkoutApi'

vi.mock('../../api/http', () => ({ api: { put: vi.fn() } }))
beforeEach(() => vi.resetAllMocks())
const request = () => buildOwnWorkoutRequest(mapWorkoutEditResponseToDraft(ownWorkoutFixture()))!

it('отправляет PUT с тем же DTO, включая UUID, параметры и повторения', async () => {
  vi.mocked(api.put).mockResolvedValue({ status: 200, data: { id: ownWorkoutId } })
  const body = request()
  const signal = new AbortController().signal
  await expect(updateOwnWorkoutApi.updateOwnWorkout(ownWorkoutId, body, signal)).resolves.toEqual({ id: ownWorkoutId })
  expect(api.put).toHaveBeenCalledWith(`/v1/workouts/${ownWorkoutId}`, body, { signal })
})

it('принимает явный 204 без тела', async () => {
  vi.mocked(api.put).mockResolvedValue({ status: 204, data: '' })
  await expect(updateOwnWorkoutApi.updateOwnWorkout(ownWorkoutId, request())).resolves.toEqual({ id: ownWorkoutId })
})

it.each(['<html>fallback</html>', {}, { id: 'fa15ca7b-8f36-4f3e-b71b-3370c790be26' }])('не сообщает об успехе при некорректном ответе: %j', async (data) => {
  vi.mocked(api.put).mockResolvedValue({ status: 200, data })
  await expect(updateOwnWorkoutApi.updateOwnWorkout(ownWorkoutId, request())).rejects.toThrow('некорректный ответ')
})

it.each([403, 404, 409])('сохраняет статус отказа %i для формы', async (status) => {
  vi.mocked(api.put).mockRejectedValue({ isAxiosError: true, response: { status, data: { message: 'Отказ', code: 'WORKOUT_CHANGED' } } })
  await expect(updateOwnWorkoutApi.updateOwnWorkout(ownWorkoutId, request())).rejects.toMatchObject({ status, code: 'WORKOUT_CHANGED' })
})
