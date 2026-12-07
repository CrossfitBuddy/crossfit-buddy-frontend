import { useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Modal } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { getApiErrorCode, getApiErrorStatus } from '../../../api/session'
import { deleteWorkoutApi, deleteWorkoutErrorMessage, type DeleteWorkoutApi } from '../deleteWorkoutApi'
import { workoutsListQueryKey } from '../workoutsQueryKeys'
import { discardWorkoutEditDraft } from '../workoutDraft'
import { canAthleteEditWorkout, canDeleteWorkout } from './workoutPermissions'
import type { WorkoutDetails } from './types'

type WorkoutActionsProps = {
  workout: WorkoutDetails
  accountKey: string
  onEdit?: () => void
  onDeleted?: () => void
  onSessionExpired: () => void
  onRefresh: () => Promise<WorkoutDetails | undefined>
  sharedOwner?: boolean
  api?: DeleteWorkoutApi
  disabled?: boolean
}

export function WorkoutActions({ workout, accountKey, onEdit, onDeleted, onSessionExpired, onRefresh, sharedOwner = false, api = deleteWorkoutApi, disabled }: WorkoutActionsProps) {
  const queryClient = useQueryClient()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteDenied, setDeleteDenied] = useState(false)
  const [removed, setRemoved] = useState(false)
  const [error, setError] = useState('')
  const [sharedConfirmationRequired, setSharedConfirmationRequired] = useState(false)
  const busy = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const canEdit = !disabled && !removed && onEdit && (canAthleteEditWorkout(workout) ?? sharedOwner)
  const canDelete = !disabled && !removed && !deleteDenied && onDeleted && canDeleteWorkout(workout, sharedOwner)
  const shared = workout.type === 'SHARED' || sharedConfirmationRequired

  const confirmLabel = shared ? 'Удалить для всех' : 'Удалить тренировку'

  const confirmDelete = async () => {
    if (busy.current || !canDelete) return
    busy.current = true
    setDeleting(true)
    setError('')
    try {
      // За время подтверждения атлет мог начать тренировку в другом окне.
      const current = await onRefresh()
      if (!mounted.current) return
      if (current?.type === 'SHARED' && !shared) {
        setSharedConfirmationRequired(true)
        return
      }
      if (!current || current.id !== workout.id || !canDeleteWorkout(current, sharedOwner)) {
        setConfirmOpen(false)
        setError('Состояние тренировки изменилось. Удаление недоступно.')
        await queryClient.invalidateQueries({ queryKey: workoutsListQueryKey })
        return
      }
      await api.deleteWorkout(workout.id, shared)
      discardWorkoutEditDraft(`${accountKey}:${workout.id}`)
      const cardKey = ['workout-card', accountKey, workout.id]
      const editKey = ['workout-edit', workout.id]
      const accessKey = ['workout-edit-access', accountKey, workout.id]
      await Promise.all([
        queryClient.cancelQueries({ queryKey: cardKey }),
        queryClient.cancelQueries({ queryKey: editKey }),
        queryClient.cancelQueries({ queryKey: accessKey }),
      ])
      if (mounted.current) {
        setRemoved(true)
        setConfirmOpen(false)
        onDeleted?.()
      }
      queryClient.removeQueries({ queryKey: cardKey, exact: true })
      queryClient.removeQueries({ queryKey: editKey })
      queryClient.removeQueries({ queryKey: accessKey })
      await queryClient.invalidateQueries({ queryKey: workoutsListQueryKey })
    } catch (reason) {
      if (!mounted.current) return
      const status = getApiErrorStatus(reason)
      if (status === 401) { onSessionExpired(); return }
      setError(deleteWorkoutErrorMessage(reason))
      if (status === 409 && getApiErrorCode(reason) === 'SHARED_DELETE_CONFIRM_REQUIRED') {
        // Между проверкой и DELETE тренировка стала общей. Обновляем тип и проверяем автора до повторного согласия.
        setSharedConfirmationRequired(true)
        await onRefresh()
      } else if ([403, 404, 409].includes(status ?? 0)) {
        setConfirmOpen(false)
        setDeleteDenied(true)
        await Promise.allSettled([
          onRefresh(),
          queryClient.invalidateQueries({ queryKey: workoutsListQueryKey }),
        ])
      }
    } finally {
      busy.current = false
      if (mounted.current) setDeleting(false)
    }
  }

  return (
    <div className="space-y-3">
      {error && !confirmOpen ? <Alert type="error" showIcon title={error} /> : null}
      {canEdit || canDelete ? (
        <div className="flex gap-3" aria-label="Действия с тренировкой">
          {canEdit ? <Button block disabled={deleting} onClick={() => { if (!busy.current) onEdit?.() }}>Редактировать</Button> : null}
          {canDelete ? <Button block danger disabled={deleting} onClick={() => { setError(''); setConfirmOpen(true) }}>Удалить</Button> : null}
        </div>
      ) : null}
      <Modal open={confirmOpen} title="Удалить тренировку?" closable={!deleting} mask={{ closable: !deleting }} keyboard={!deleting}
        onCancel={() => { if (!busy.current) setConfirmOpen(false) }}
        footer={(
          <div className="flex justify-end gap-3">
            <Button disabled={deleting} onClick={() => { if (!busy.current) setConfirmOpen(false) }}>Отмена</Button>
            <Button type="primary" danger aria-label={confirmLabel} loading={deleting} disabled={deleting || !canDelete} onClick={() => void confirmDelete()}>
              {confirmLabel}
            </Button>
          </div>
        )}>
        <p>Тренировка «{workout.title}» будет удалена. Это действие нельзя отменить.</p>
        {shared ? <p className="mt-3 font-semibold">Тренировка будет удалена для всех участников.</p> : null}
        {error && confirmOpen ? <Alert className="mt-3" type="error" showIcon title={error} /> : null}
      </Modal>
    </div>
  )
}
