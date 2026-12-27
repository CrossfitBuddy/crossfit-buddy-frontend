import { recordedResultText } from './resultFormat'
import type { StageResult } from './types'

export function StageResultValue({ result, format }: { result: StageResult; format: string }) {
  if (result.status === 'not-supported' || format === 'FREE') {
    return <p className="text-sm text-stone-600">Формат комплекса не предполагает фиксацию результатов</p>
  }
  if (result.status === 'missing') return <p className="text-stone-500">Результат не указан</p>
  if (result.value.format !== format) return <p role="alert">Не удалось отобразить результат</p>

  const value = result.value
  const rx = value.format === 'AMRAP' || value.format === 'FOR_TIME' ? value.rx : undefined
  return (
    <div className="space-y-2">
      <p className="font-semibold">{recordedResultText(value)}</p>
      {rx !== undefined && (
        <p className="text-sm font-bold text-lime-800">{rx === null ? 'RX не указан' : rx ? 'RX' : 'Не RX'}</p>
      )}
    </div>
  )
}
