import { Alert, Button, Spin } from 'antd'
import { useEffect } from 'react'
import { getApiErrorStatus } from '../../../api/session'

type Props = {
  pending: boolean
  error: unknown
  fetching: boolean
  onRetry: () => void
  onSessionExpired: () => void
}

export function TrainerResultsFeedback({ pending, error, fetching, onRetry, onSessionExpired }: Props) {
  const status = getApiErrorStatus(error)
  useEffect(() => {
    if (status === 401) onSessionExpired()
  }, [status, onSessionExpired])

  if (pending) return <div role="status" className="flex items-center gap-3 text-stone-500"><Spin />Загрузка результатов…</div>
  if (!error) return null
  const title = status === 401 ? 'Сессия истекла. Войдите снова.'
    : status === 403 ? 'Нет доступа к результатам этой тренировки'
    : status === 404 ? 'Результаты не найдены или недоступны'
    : status === 400 ? 'Некорректная ссылка на результаты'
    : 'Не удалось загрузить результаты'
  const retryable = ![400, 401, 403, 404].includes(status ?? 0)
  return (
    <div className="space-y-3">
      <Alert type="warning" showIcon title={title} />
      {retryable && <Button block loading={fetching} onClick={onRetry}>Повторить загрузку</Button>}
    </div>
  )
}
