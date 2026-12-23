import { activateWorkoutDraft, createEmptyWorkoutDraft, hasWorkoutDraft, replaceWorkoutDraft } from '../workoutDraft'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { WorkoutActions } from './WorkoutActions'
import type { WorkoutDetails } from './types'

const workout: WorkoutDetails = {
  id: 'w1', title: 'План', description: null, durationSeconds: null, stages: [], materials: [],
  type: 'OWN', actions: { canEdit: true, canDelete: true },
}
const deleteWorkout = vi.fn()
const onEdit = vi.fn(), onDeleted = vi.fn(), onSessionExpired = vi.fn(), onRefresh = vi.fn()
const error = (status: number, code?: string) => ({ isAxiosError: true, response: { status, data: { code } } })

beforeEach(() => {
  vi.clearAllMocks()
  deleteWorkout.mockReset().mockResolvedValue(undefined)
  onRefresh.mockReset()
})

function renderActions(value = workout) {
  onRefresh.mockResolvedValue(value)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  const cardKey = ['workout-card', 'user:ATHLETE', 'w1']
  const editKey = ['workout-edit', 'w1', 'user:ATHLETE']
  const listKey = ['workouts', 'user', 'ATHLETE']
  client.setQueryData(cardKey, workout)
  client.setQueryData(editKey, { name: 'План' })
  client.setQueryData(listKey, { items: [{ id: 'w1' }] })
  const view = render(<QueryClientProvider client={client}>
    <WorkoutActions workout={value} accountKey="user:ATHLETE" api={{ deleteWorkout }}
      onEdit={onEdit} onDeleted={onDeleted} onSessionExpired={onSessionExpired} onRefresh={onRefresh} />
  </QueryClientProvider>)
  return { ...view, client, cardKey, editKey, listKey }
}

it('использует серверные права и передаёт переход к редактированию', async () => {
  const user = userEvent.setup()
  renderActions()
  await user.click(screen.getByRole('button', { name: 'Редактировать' }))
  expect(onEdit).toHaveBeenCalledOnce()
  expect(deleteWorkout).not.toHaveBeenCalled()
})

it.each([
  { type: 'OWN' as const, actions: undefined },
  { type: 'SHARED' as const, status: 'READY', instanceStatus: 'NEW' as const, actions: undefined },
  { type: 'ASSIGNED' as const, status: 'READY', instanceStatus: 'NEW' as const, actions: undefined },
  { type: 'ASSIGNED' as const, actions: { canEdit: false, canDelete: false } },
  { type: 'SHARED' as const, actions: { canEdit: false, canDelete: false } },
  { type: null, actions: { canEdit: true, canDelete: true } },
  ...['IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map(status => ({ status, actions: { canEdit: true, canDelete: true } })),
])('право просмотра не включает действия: %j', async (patch) => {
  renderActions({ ...workout, ...patch })
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

it('отмена закрывает диалог без DELETE и без изменения кэшей', async () => {
  const user = userEvent.setup()
  const { client, cardKey } = renderActions()
  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Отмена' }))
  expect(deleteWorkout).not.toHaveBeenCalled()
  expect(client.getQueryData(cardKey)).toEqual(workout)
  expect(onDeleted).not.toHaveBeenCalled()
})

it('во время DELETE блокирует повтор, изменение и закрытие; успех очищает карточку/edit и обновляет список', async () => {
  replaceWorkoutDraft(createEmptyWorkoutDraft(), 'user:ATHLETE:w1')
  activateWorkoutDraft(null)
  let finish: () => void = () => {}
  deleteWorkout.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
  const user = userEvent.setup()
  const { client, cardKey, editKey, listKey } = renderActions()
  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: /Удалить тренировку/ }))
  expect(dialog.getByRole('button', { name: /Удалить тренировку/ })).toBeDisabled()
  expect(dialog.getByRole('button', { name: 'Отмена' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Редактировать' })).toBeDisabled()
  await user.click(dialog.getByRole('button', { name: /Удалить тренировку/ }))
  expect(deleteWorkout).toHaveBeenCalledExactlyOnceWith('w1', false)
  expect(onDeleted).not.toHaveBeenCalled()
  await act(async () => finish())
  expect(onDeleted).toHaveBeenCalledOnce()
  expect(client.getQueryData(cardKey)).toBeUndefined()
  expect(client.getQueryData(editKey)).toBeUndefined()
  expect(hasWorkoutDraft('user:ATHLETE:w1')).toBe(false)
  expect(client.getQueryState(listKey)?.isInvalidated).toBe(true)
})

it('удаление shared предупреждает о всех участниках и передаёт явное подтверждение', async () => {
  const user = userEvent.setup()
  renderActions({ ...workout, type: 'SHARED' })
  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText('Тренировка будет удалена для всех участников.')).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: /Удалить для всех/ }))
  expect(deleteWorkout).toHaveBeenCalledExactlyOnceWith('w1', true)
})

it('если тренировка стала shared, требует второй явный клик с предупреждением вместо автоматического повтора', async () => {
  const user = userEvent.setup()
  deleteWorkout.mockRejectedValueOnce(error(409, 'SHARED_DELETE_CONFIRM_REQUIRED'))
  renderActions()
  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: /Удалить тренировку/ }))
  expect(await dialog.findByText('Тренировка будет удалена для всех участников.')).toBeInTheDocument()
  expect(deleteWorkout).toHaveBeenCalledExactlyOnceWith('w1', false)
  expect(onDeleted).not.toHaveBeenCalled()
  await user.click(dialog.getByRole('button', { name: /Удалить для всех/ }))
  expect(deleteWorkout).toHaveBeenLastCalledWith('w1', true)
  expect(onDeleted).toHaveBeenCalledOnce()
})

it.each([403, 404, 409])('при отказе %s обновляет права и список, сохраняя карточку без ложного успеха', async (status) => {
  deleteWorkout.mockRejectedValueOnce(error(status))
  const user = userEvent.setup()
  const { client, cardKey, listKey } = renderActions()
  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Удалить тренировку/ }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(onRefresh).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('button', { name: 'Удалить' })).not.toBeInTheDocument()
  expect(client.getQueryState(listKey)?.isInvalidated).toBe(true)
  expect(client.getQueryData(cardKey)).toEqual(workout)
  expect(onDeleted).not.toHaveBeenCalled()
})

it('при сетевой ошибке оставляет диалог и позволяет повторить', async () => {
  deleteWorkout.mockRejectedValueOnce(new Error('offline'))
  const user = userEvent.setup()
  renderActions()
  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: /Удалить тренировку/ }))
  expect(await dialog.findByRole('alert')).toHaveTextContent('Не удалось удалить тренировку')
  await user.click(dialog.getByRole('button', { name: /Удалить тренировку/ }))
  expect(onDeleted).toHaveBeenCalledOnce()
})

it.each(['success', 'unauthorized'])('поздний ответ %s после ухода не меняет страницу и новую сессию', async (outcome) => {
  let finish: () => void = () => {}, fail: (reason: unknown) => void = () => {}
  deleteWorkout.mockImplementationOnce(() => new Promise<void>((resolve, reject) => { finish = resolve; fail = reject }))
  const user = userEvent.setup()
  const view = renderActions()
  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Удалить тренировку/ }))
  view.unmount()
  await act(async () => { if (outcome === 'success') finish(); else fail(error(401)) })
  expect(onDeleted).not.toHaveBeenCalled()
  expect(onSessionExpired).not.toHaveBeenCalled()
})

it('401 текущего запроса завершает сессию', async () => {
  deleteWorkout.mockRejectedValueOnce(error(401))
  const user = userEvent.setup()
  renderActions()
  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Удалить тренировку/ }))
  expect(onSessionExpired).toHaveBeenCalledOnce()
  expect(onDeleted).not.toHaveBeenCalled()
})

it('не отправляет DELETE после ухода со страницы во время повторной проверки', async () => {
  const user = userEvent.setup()
  const view = renderActions()
  let finish: (value: WorkoutDetails) => void = () => {}
  onRefresh.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  await user.click(screen.getByRole('button', { name: 'Удалить' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Удалить тренировку' }))
  view.unmount()
  await act(async () => finish(workout))
  expect(deleteWorkout).not.toHaveBeenCalled()
  expect(onDeleted).not.toHaveBeenCalled()
})
