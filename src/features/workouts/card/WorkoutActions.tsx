import { canAthleteEditWorkout } from './canEditWorkout'
import { discardWorkoutEditDraft } from '../workoutDraft'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Modal } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { getApiErrorCode, getApiErrorStatus } from '../../../api/session'
import { deleteWorkoutApi, deleteWorkoutErrorMessage, type DeleteWorkoutApi } from '../deleteWorkoutApi'
import { workoutsListQueryKey } from '../workoutsQueryKeys'
import type { WorkoutDetails } from './types'

type WorkoutActionsProps = {
  workout: WorkoutDetails
  accountKey: string
  onEdit?: () => void
  onDeleted?: () => void
  onSessionExpired: () => void
  onRefresh: () => Promise<unknown>
  api?: DeleteWorkoutApi
  disabled?: boolean
}

export function WorkoutActions({ workout, accountKey, onEdit, onDeleted, onSessionExpired, onRefresh, api = deleteWorkoutApi, disabled }: WorkoutActionsProps) {
  const queryClient = useQueryClient()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [removed, setRemoved] = useState(false)
  const [error, setError] = useState('')
  const [sharedConfirmationRequired, setSharedConfirmationRequired] = useState(false)
  const busy = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const mutableType = workout.type === 'OWN' || workout.type === 'SHARED'
  const canEdit = !disabled && !removed && onEdit && canAthleteEditWorkout(workout)
  const deletableStatus = workout.status == null || workout.status === 'DRAFT' || workout.status === 'READY'
  const canDelete = !disabled && !removed && mutableType && deletableStatus && workout.actions?.canDelete && onDeleted
  const shared = workout.type === 'SHARED' || sharedConfirmationRequired

  const confirmDelete = async () => {
    if (busy.current || !canDelete) return
    busy.current = true
    setDeleting(true)
    setError('')
    try {
      await api.deleteWorkout(workout.id, shared)
      discardWorkoutEditDraft(`${accountKey}:${workout.id}`)
      const cardKey = ['workout-card', accountKey, workout.id]
      const editKey = ['workout-edit', workout.id]
      await Promise.all([
        queryClient.cancelQueries({ queryKey: cardKey }),
        queryClient.cancelQueries({ queryKey: editKey }),
      ])
      if (mounted.current) {
        setRemoved(true)
        setConfirmOpen(false)
        onDeleted?.()
      }
      queryClient.removeQueries({ queryKey: cardKey, exact: true })
      queryClient.removeQueries({ queryKey: editKey })
      await queryClient.invalidateQueries({ queryKey: workoutsListQueryKey })
    } catch (reason) {
      if (!mounted.current) return
      const status = getApiErrorStatus(reason)
      if (status === 401) { onSessionExpired(); return }
      setError(deleteWorkoutErrorMessage(reason))
      if (getApiErrorCode(reason) === 'SHARED_DELETE_CONFIRM_REQUIRED') {
        setSharedConfirmationRequired(true)
      } else if ([403, 404, 409].includes(status ?? 0)) {
        setConfirmOpen(false)
        await Promise.all([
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
            <Button type="primary" danger loading={deleting} disabled={deleting || !canDelete} onClick={() => void confirmDelete()}>
              {shared ? 'Удалить для всех' : 'Удалить тренировку'}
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
