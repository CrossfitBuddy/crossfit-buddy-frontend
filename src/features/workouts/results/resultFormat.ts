import type { RecordedResult } from './types'

export function formatResultTime(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export function recordedResultText(result: RecordedResult): string {
  switch (result.format) {
    case 'AMRAP': return `Выполнено раундов: ${result.completedRounds} · Дополнительных повторений: ${result.additionalReps}`
    case 'FOR_TIME': return `Время: ${formatResultTime(result.elapsedSeconds)}`
    case 'EMOM': return `Полностью выполнено минут: ${result.completedMinutes}`
    case 'TABATA': return `Всего повторений: ${result.totalReps}`
  }
}

export function athleteInitials(name: string) {
  return name.trim().split(/\s+/u).filter(Boolean).slice(0, 2).map(part => [...part][0]).join('').toLocaleUpperCase('ru') || '—'
}

export function ageLabel(age: number) {
  const last = age % 10
  const lastTwo = age % 100
  const suffix = lastTwo >= 11 && lastTwo <= 14 ? 'лет' : last === 1 ? 'год' : last >= 2 && last <= 4 ? 'года' : 'лет'
  return `${age} ${suffix}`
}
