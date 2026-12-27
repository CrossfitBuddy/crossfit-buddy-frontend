import { useWorkoutSave } from '../features/workouts/useWorkoutSave'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Button, DatePicker, Form, Input, InputNumber, message } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getApiErrorStatus } from '../api/session'
import { useAuth } from '../app/auth/useAuth'
import { buildOwnWorkoutRequest } from '../features/workouts/buildOwnWorkoutRequest'
import { createOwnWorkoutApi, type CreateOwnWorkoutApi } from '../features/workouts/createOwnWorkoutApi'
import { CreateWorkoutError } from '../features/workouts/createWorkoutTypes'
import { getCreateWorkoutErrorMessage, getCreateWorkoutFieldErrors, isWorkoutAssignmentConflict } from '../features/workouts/createOwnWorkoutErrors'
import {
  formatWorkoutFieldErrors,
  stageIndexesFromFieldErrors,
} from '../features/workouts/workoutFieldErrorLabels'
import { updateOwnWorkoutApi, type UpdateOwnWorkoutApi } from '../features/workouts/updateOwnWorkoutApi'
import { WorkoutAssignees } from '../features/workouts/WorkoutAssignees'
import { workoutsListQueryKey, workoutAssigneesQueryKey } from '../features/workouts/workoutsQueryKeys'
import { loadRoundIntoSelection } from '../features/exercises/selection'
import { beginRoundForStage, consumeWorkoutCreateScrollStage, setWorkoutFormReturnPath } from '../features/workouts/roundFlow'
import { scrollToWorkoutStage } from '../features/workouts/scrollToWorkoutStage'
import { WorkoutStageSection } from '../features/workouts/WorkoutStageSection'
import { canSaveWorkoutDraft, validateWorkoutDraft } from '../features/workouts/workoutDraftValidation'
import { WOD_STAGE_INDEX } from '../features/workouts/workoutStageParams'
import {
  WORKOUT_STAGE_TITLES,
  getWorkoutDraft,
  getStageRounds,
  patchWorkoutDraft,
  discardWorkoutDraft,
  discardOtherWorkoutEditDrafts,
  useWorkoutDraft,
} from '../features/workouts/workoutDraft'

type HeaderFields = {
  name: string
  description?: string
  datetime: Dayjs
  durationMinutes?: number
}

type WorkoutCreateLocationState = {
  scrollToStage?: number
}

export type WorkoutFormPageProps = {
  mode: 'create' | 'edit'
  heading: string
  workoutId?: string
  cancelTo?: string
  createApi?: CreateOwnWorkoutApi
  updateApi?: UpdateOwnWorkoutApi
  onReloadFromServer?: () => Promise<void> | void
}

export function WorkoutFormPage({
  mode,
  heading,
  workoutId,
  cancelTo,
  createApi = createOwnWorkoutApi,
  updateApi = updateOwnWorkoutApi,
  onReloadFromServer,
}: WorkoutFormPageProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { signOut, user, activeRole } = useAuth()
  const draft = useWorkoutDraft()
  const [form] = Form.useForm<HeaderFields>()
  const [serverFieldIssues, setServerFieldIssues] = useState<string[]>([])
  const [assignmentIssue, setAssignmentIssue] = useState<string | null>(null)
  const canAssign = mode === 'create' && activeRole === 'TRAINER'
  const mounted = useRef(false)
  const [staleOnServer, setStaleOnServer] = useState(false)
  const [reloading, setReloading] = useState(false)
  const { saving, save } = useWorkoutSave(draft, {
    onSuccess(id) {
      const created = canAssign && draft.assignees.length ? 'Тренировка назначена' : 'Тренировка создана'
      message.success(mode === 'edit' ? 'Тренировка обновлена' : created)
      navigate(`/workouts/${id}`, { replace: true })
    },
    onError(error, stageIds) {
      const status = error instanceof CreateWorkoutError ? error.status : getApiErrorStatus(error)
      if (status === 401) {
        signOut()
        return
      }
      if (mode === 'edit' && [403, 404, 409].includes(status ?? 0)) setStaleOnServer(true)
      if (canAssign && isWorkoutAssignmentConflict(error)) {
        setAssignmentIssue(getCreateWorkoutErrorMessage(error))
        void queryClient.invalidateQueries({ queryKey: workoutAssigneesQueryKey })
      }
      const fieldErrors = getCreateWorkoutFieldErrors(error)
      if (fieldErrors.length > 0) {
        setServerFieldIssues(formatWorkoutFieldErrors(fieldErrors, stageIds))
        const firstStage = stageIndexesFromFieldErrors(fieldErrors, stageIds)[0]
        if (firstStage !== undefined) {
          requestAnimationFrame(() => scrollToWorkoutStage(firstStage))
        }
      }
      message.error(getCreateWorkoutErrorMessage(error))
    },
  })
  const canSave = canSaveWorkoutDraft(draft) && !saving && !reloading && !staleOnServer

  useEffect(() => {
    if (!canAssign && getWorkoutDraft().assignees.length) patchWorkoutDraft({ assignees: [] })
  }, [canAssign])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    setWorkoutFormReturnPath(mode === 'edit' && workoutId ? `/workouts/${workoutId}/edit` : '/workouts/new')
  }, [mode, workoutId])

  useEffect(() => {
    if (mode === 'create' && !getWorkoutDraft().datetime) {
      const now = dayjs().toISOString()
      patchWorkoutDraft({ datetime: now })
      form.setFieldValue('datetime', dayjs(now))
    }
  }, [form, mode])

  useEffect(() => {
    const state = location.state as WorkoutCreateLocationState | null
    const stageIndex = state?.scrollToStage ?? consumeWorkoutCreateScrollStage()
    if (stageIndex === null || stageIndex === undefined) return

    let attempts = 0
    const tryScroll = () => {
      if (scrollToWorkoutStage(stageIndex) || attempts >= 8) return
      attempts += 1
      requestAnimationFrame(tryScroll)
    }

    requestAnimationFrame(tryScroll)

    if (state?.scrollToStage !== undefined) {
      window.history.replaceState({}, '', `${location.pathname}${location.search}${location.hash}`)
    }
  }, [location.key, location.pathname, location.search, location.hash, location.state])

  const startRound = (stageIndex: number, roundIndex = 0) => {
    if (saving || reloading) return
    const rounds = getStageRounds(getWorkoutDraft().stages[stageIndex])
    beginRoundForStage(stageIndex, roundIndex)
    loadRoundIntoSelection(rounds[roundIndex]?.round ?? [])
    navigate('/exercises')
  }

  const onHeaderChange = () => {
    const values = form.getFieldsValue()
    patchWorkoutDraft({
      name: values.name?.trim() ?? '',
      description: values.description?.trim() ?? '',
      datetime: values.datetime ? values.datetime.toISOString() : '',
      durationMinutes: values.durationMinutes ?? null,
    })
  }

  const onSave = async () => {
    if (saving || reloading || staleOnServer) return
    const current = getWorkoutDraft()
    const result = validateWorkoutDraft(current)
    if (!result.ok) {
      message.error(result.issues[0])
      return
    }
    const request = buildOwnWorkoutRequest(current, mode === 'create' ? activeRole : undefined)
    if (!request) {
      message.error('Не удалось собрать данные тренировки')
      return
    }
    setServerFieldIssues([])
    setAssignmentIssue(null)
    await save(request.stages.map((stage) => stage.workoutStageId), async () => {
      if (mode === 'edit') {
        if (!workoutId) throw new Error('Не удалось определить тренировку')
        await updateApi.updateOwnWorkout(workoutId, request)
        const keys = [
          ['workout-edit', workoutId],
          ...['ATHLETE', 'TRAINER'].flatMap(role => [
            ['workout-card', `${user?.id}:${role}`, workoutId],
            ['workout-edit-access', `${user?.id}:${role}`, workoutId],
          ]),
        ]
        await Promise.all(keys.map(queryKey => queryClient.cancelQueries({ queryKey })))
        if (user) discardOtherWorkoutEditDrafts(user.id, workoutId, draft)
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: workoutsListQueryKey }),
          ...keys.map(queryKey => queryClient.invalidateQueries({ queryKey })),
        ])
        return workoutId
      }
      const { id } = await createApi.createOwnWorkout(request)
      await queryClient.invalidateQueries({ queryKey: workoutsListQueryKey })
      return id
    })
  }

  return (
    <div className="workout-create-page bg-[#f7f7f5] pb-8 text-[#171c18]">
      <header className="bg-[#101914] px-6 pb-8 pt-12 text-white">
        <p className="text-sm font-bold uppercase tracking-[0.24em] text-[#a3e635]">CrossfitBuddy</p>
        <h1 className="mt-3 text-4xl font-black">{heading}</h1>
      </header>

      <div className="flex flex-col gap-5 p-6">
        {canAssign && user && (
          <WorkoutAssignees accountId={user.id} value={draft.assignees} disabled={saving} onSessionExpired={signOut}
            onChange={(assignees) => { patchWorkoutDraft({ assignees }); setAssignmentIssue(null) }} />
        )}
        {canAssign && draft.assignees.length > 0 && assignmentIssue && (
          <Alert type="error" showIcon title="Не удалось назначить тренировку" description={assignmentIssue} />
        )}
        {staleOnServer ? (
          <div role="alert">
            <Alert type="warning" showIcon title="Не удалось сохранить изменения"
              description={(
                <div className="mt-2 space-y-2">
                  <p>Тренировка могла измениться или редактирование больше недоступно. Ваши правки сохранены в форме.</p>
                  {onReloadFromServer ? (
                    <Button loading={reloading} onClick={async () => {
                      setReloading(true)
                      try { await onReloadFromServer() } finally { if (mounted.current) setReloading(false) }
                    }}>Загрузить актуальные данные</Button>
                  ) : null}
                </div>
              )} />
          </div>
        ) : null}
        {serverFieldIssues.length > 0 ? (
          <div role="alert">
            <Alert
              type="error"
              showIcon
              title="Исправьте данные тренировки"
              description={(
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {serverFieldIssues.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}
                </ul>
              )}
            />
          </div>
        ) : null}
        <section className="workout-create-header-card" aria-labelledby="workout-header">
          <h2 id="workout-header" className="sr-only">
            Параметры тренировки
          </h2>
          <Form
            disabled={saving || reloading}
            form={form}
            layout="vertical"
            requiredMark={false}
            className="workout-create-form w-full"
            initialValues={{
              name: draft.name,
              description: draft.description,
              datetime: draft.datetime ? dayjs(draft.datetime) : undefined,
              durationMinutes: draft.durationMinutes ?? undefined,
            }}
            onValuesChange={onHeaderChange}
          >
            <Form.Item name="name" label="Название">
              <Input size="large" placeholder="Утренняя тренировка (необязательно)" />
            </Form.Item>
            <Form.Item name="description" label="Описание">
              <Input.TextArea rows={3} placeholder="Комментарий для атлетов" />
            </Form.Item>
            <Form.Item name="datetime" label="Дата и время" rules={[{ required: true, message: 'Укажите дату' }]}>
              <DatePicker showTime size="large" format="DD.MM.YYYY HH:mm" style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="durationMinutes" label="Длительность, мин">
              <InputNumber
                size="large"
                min={1}
                max={600}
                controls={false}
                inputMode="numeric"
                placeholder="60"
                style={{ width: '100%' }}
              />
            </Form.Item>
          </Form>
        </section>
        {WORKOUT_STAGE_TITLES.map((title, stageIndex) => (
          <WorkoutStageSection
            key={title}
            title={title}
            stageIndex={stageIndex}
            stage={draft.stages[stageIndex]}
            onStartRound={startRound}
            required={stageIndex === WOD_STAGE_INDEX}
            disabled={saving || reloading}
          />
        ))}
        <Button type="primary" block size="large" aria-label="Сохранить" disabled={!canSave} loading={saving} onClick={() => void onSave()}>
          Сохранить
        </Button>
        {cancelTo ? (
          <Link className="text-center text-sm font-bold text-lime-800" to={cancelTo} aria-disabled={saving || reloading}
            onClick={(event) => {
              if (saving || reloading) event.preventDefault()
              else discardWorkoutDraft(draft)
            }}>Отменить</Link>
        ) : null}
        {!canSaveWorkoutDraft(draft) && !saving ? (
          <p className="text-center text-sm text-stone-500">
            Заполните дату и этап WOD: формат, параметры и раунд
          </p>
        ) : null}
      </div>
    </div>
  )
}
