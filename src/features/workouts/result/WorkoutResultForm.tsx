import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, message } from 'antd'
import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getApiErrorCode, getApiErrorStatus } from '../../../api/session'
import type { WorkoutStage } from '../card/types'
import { useWorkoutRequestGuard } from '../execution/useWorkoutRequestGuard'
import type { WorkoutExecution } from '../execution/workoutExecutionApi'
import { workoutsListQueryKey } from '../workoutsQueryKeys'
import { matchesPlan, readResult, scoreKeys } from './resultFields'
import { StageFields } from './StageFields'
import { saveWorkoutResult, type ResultDraft, type ResultRequest } from './workoutResultApi'

type Props = {
  workoutId: string
  accountKey: string
  stages: WorkoutStage[]
  draft: ResultDraft
  refreshing?: boolean
  onSessionExpired: () => void
}

function saveError(error: unknown) {
  switch (getApiErrorCode(error)) {
    case 'EXECUTION_NOT_FINISHED': return 'Завершите все этапы перед сохранением результата.'
  }
  switch (getApiErrorStatus(error)) {
    case 403: return 'Нет доступа к этому результату.'
    case 404: return 'Черновик больше недоступен. Проверьте состояние тренировки в карточке.'
    case 400: case 422: return 'Проверьте показатели этапов и детализацию раундов.'
    default: return 'Не удалось сохранить данные. Ввод сохранён в форме. Попробуйте ещё раз.'
  }
}

export function WorkoutResultForm({ workoutId, accountKey, stages, draft, refreshing = false, onSessionExpired }: Props) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const [errors, setErrors] = useState<Record<string, string>>({})
  // Обновления черновика заполняют только те поля, которые атлет ещё не изменил.
  const [edits, setEdits] = useState<Record<string, string>>({})
  const busy = useRef(false)
  const change = (name: string, value: string) => {
    setEdits(prev => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }))
  }
  const cardPath = `/workouts/${encodeURIComponent(workoutId)}`
  const save = useMutation({
    retry: false,
    onMutate: useWorkoutRequestGuard(accountKey, workoutId),
    mutationFn: ({ request, complete }: { request: ResultRequest; complete: boolean }) =>
      saveWorkoutResult(workoutId, draft.resultId, request, complete),
    onSettled: async (saved, error, _, isCurrent) => {
      busy.current = false
      if (!isCurrent?.()) return
      if (!saved && getApiErrorCode(error) !== 'RESULT_COMPLETED') return
      const cardKey = ['workout-card', accountKey, workoutId]
      const executionKey = ['workout-execution', accountKey, workoutId]
      await Promise.all([cardKey, executionKey].map(queryKey => client.cancelQueries({ queryKey })))
      if (!isCurrent()) return
      if (saved?.status === 'DRAFT') {
        const { resultId, status, comment, stages } = saved
        client.setQueryData<WorkoutExecution>(executionKey, execution => {
          if (execution?.draft?.resultId !== resultId) return undefined
          return { ...execution, draft: { resultId, status, comment, complexes: stages } }
        })
      }
      await Promise.all([cardKey, executionKey, workoutsListQueryKey].map(queryKey =>
        client.invalidateQueries({ queryKey, refetchType: 'none' })))
      if (saved?.status !== 'DRAFT') client.removeQueries({ queryKey: executionKey, type: 'inactive' })
    },
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy.current || save.isPending || refreshing) return
    const form = event.currentTarget
    const complete = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') !== 'draft'
    const result = readResult(new FormData(form), stages, complete)
    setErrors(result.errors)
    const first = Object.keys(result.errors)[0]
    if (first) {
      const field = Array.from(form.elements).find(item => item.getAttribute('name') === first)
      const details = field?.closest('details')
      if (details) details.open = true
      if (field instanceof HTMLElement) field.focus()
      return
    }
    busy.current = true
    save.mutate({ request: result.request, complete }, {
      onSuccess: (saved, _, isCurrent) => {
        if (!isCurrent?.()) return
        if (saved.status === 'COMPLETED') {
          void message.success('Результат сохранён')
          navigate(cardPath, { replace: true })
        } else {
          setEdits({})
          void message.success('Черновик сохранён')
        }
      },
      onError: (error, _, isCurrent) => {
        if (isCurrent?.() && getApiErrorStatus(error) === 401) onSessionExpired()
      },
    })
  }

  if (draft.status === 'COMPLETED' || getApiErrorCode(save.error) === 'RESULT_COMPLETED') {
    return <Link to={cardPath} className="font-bold text-lime-800">Посмотреть сохранённый результат</Link>
  }
  if (!stages.length || stages.some(stage => !scoreKeys(stage.complexFormat))
    || !matchesPlan(stages, draft.complexes)) {
    return <Alert type="error" title="Не удалось сопоставить этапы тренировки с черновиком. Обновите страницу." />
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
        <legend className="text-xl font-black">Результат тренировки</legend>
        <p className="text-sm text-stone-600">Все этапы завершены. Проверьте показатели перед сохранением.</p>
        {stages.map(stage => <StageFields key={stage.id} stage={stage} fields={{ edits, errors, change }}
          score={draft.complexes.find(score => score.complexId === stage.id)} />)}
        <div className="rounded-2xl bg-white p-4">
          <label htmlFor="result-comment" className="font-semibold">Комментарий</label>
          <textarea id="result-comment" name="comment" rows={3} maxLength={4000} value={edits.comment ?? draft.comment ?? ''}
            onChange={event => change('comment', event.target.value)}
            placeholder="Необязательно" className="mt-2 block w-full rounded-lg border border-stone-300 p-3 font-normal focus:outline-lime-700" />
        </div>
        {save.isError && <Alert role="alert" type="error" showIcon title={saveError(save.error)} />}
        <p className="text-sm text-stone-600">После сохранения итог нельзя изменить. Если хотите вернуться позже, сохраните черновик.</p>
        <Button type="primary" size="large" block htmlType="submit" aria-label="Сохранить результат"
          disabled={save.isPending || refreshing} loading={save.isPending && save.variables.complete}>
          Сохранить результат
        </Button>
        <Button block size="large" htmlType="submit" value="draft" aria-label="Сохранить черновик"
          disabled={save.isPending || refreshing} loading={save.isPending && !save.variables.complete}>
          Сохранить черновик
        </Button>
      </fieldset>
    </form>
  )
}
