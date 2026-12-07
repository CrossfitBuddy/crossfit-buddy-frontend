import { beforeEach, expect, it, vi } from 'vitest'
import { api } from '../../api/http'
import { deleteWorkoutApi } from './deleteWorkoutApi'

vi.mock('../../api/http', () => ({ api: { delete: vi.fn() } }))
beforeEach(() => vi.resetAllMocks())

it.each([false, true])('передаёт подтверждение shared только после явного согласия: %s', async (confirmed) => {
  vi.mocked(api.delete).mockResolvedValue({ status: 204 })
  await expect(deleteWorkoutApi.deleteWorkout('workout-id', confirmed)).resolves.toBeUndefined()
  expect(api.delete).toHaveBeenCalledWith('/v1/workouts/workout-id', {
    params: confirmed ? { confirmSharedDeletion: true } : undefined,
  })
})

it.each([200, 201])('не сообщает об удалении при неожиданном ответе %s', async (status) => {
  vi.mocked(api.delete).mockResolvedValue({ status, data: '<html>fallback</html>' })
  await expect(deleteWorkoutApi.deleteWorkout('id', false)).rejects.toThrow('не подтвердил удаление')
})

it('передаёт отказ сервера форме без подмены успехом', async () => {
  const reason = { isAxiosError: true, response: { status: 409, data: { code: 'WORKOUT_NOT_DELETABLE' } } }
  vi.mocked(api.delete).mockRejectedValue(reason)
  await expect(deleteWorkoutApi.deleteWorkout('id', false)).rejects.toBe(reason)
})
