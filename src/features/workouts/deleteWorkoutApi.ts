import { api } from '../../api/http'
import { getApiErrorCode, getApiErrorStatus } from '../../api/session'

export type DeleteWorkoutApi = {
  deleteWorkout: (id: string, confirmSharedDeletion: boolean) => Promise<void>
}

export const deleteWorkoutApi: DeleteWorkoutApi = {
  async deleteWorkout(id, confirmSharedDeletion) {
    const response = await api.delete(`/v1/workouts/${encodeURIComponent(id)}`, {
      params: confirmSharedDeletion ? { confirmSharedDeletion: true } : undefined,
    })
    if (response.status !== 204) throw new Error('Сервер не подтвердил удаление тренировки')
  },
}

export function deleteWorkoutErrorMessage(error: unknown): string {
  if (getApiErrorCode(error) === 'SHARED_DELETE_CONFIRM_REQUIRED') {
    return 'Тренировка стала общей. Подтвердите её удаление для всех участников.'
  }
  switch (getApiErrorStatus(error)) {
    case 403: return 'Нет права удалять эту тренировку.'
    case 404: return 'Тренировка уже удалена или недоступна.'
    case 409: return 'Состояние тренировки изменилось. Удаление недоступно.'
    default: return 'Не удалось удалить тренировку. Попробуйте ещё раз.'
  }
}
