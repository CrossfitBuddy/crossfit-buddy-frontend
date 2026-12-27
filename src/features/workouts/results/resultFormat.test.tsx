import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StageResultValue } from './StageResultValue'
import { ageLabel, athleteInitials, formatResultTime } from './resultFormat'
import type { RecordedResult } from './types'

describe('Отображение результата', () => {
  it.each<{ value: RecordedResult; text: string; rx?: string }>([
    { value: { format: 'AMRAP', completedRounds: 5, additionalReps: 8, rx: true }, text: 'Выполнено раундов: 5 · Дополнительных повторений: 8', rx: 'RX' },
    { value: { format: 'FOR_TIME', elapsedSeconds: 905, rx: false }, text: 'Время: 15:05', rx: 'Не RX' },
    { value: { format: 'EMOM', completedMinutes: 0 }, text: 'Полностью выполнено минут: 0' },
    { value: { format: 'TABATA', totalReps: 0 }, text: 'Всего повторений: 0' },
  ])('показывает $value.format и применимый RX', ({ value, text, rx }) => {
    render(<StageResultValue format={value.format} result={{ status: 'recorded', value }} />)
    expect(screen.getByText(text)).toBeInTheDocument()
    if (rx) expect(screen.getByText(rx, { exact: true })).toBeInTheDocument()
    else expect(screen.queryByText(/RX/)).not.toBeInTheDocument()
    expect(screen.queryByText('Результат не указан')).not.toBeInTheDocument()
  })

  it('не превращает неизвестный RX в «Не RX»', () => {
    render(<StageResultValue format="FOR_TIME" result={{ status: 'recorded', value: { format: 'FOR_TIME', elapsedSeconds: 0, rx: null } }} />)
    expect(screen.getByText('RX не указан')).toBeInTheDocument()
    expect(screen.getByText('Время: 00:00')).toBeInTheDocument()
  })

  it('различает отсутствие результата и формат без фиксации', () => {
    const view = render(<StageResultValue format="EMOM" result={{ status: 'missing' }} />)
    expect(screen.getByText('Результат не указан')).toBeInTheDocument()
    view.rerender(<StageResultValue format="FREE" result={{ status: 'not-supported' }} />)
    expect(screen.getByText('Формат комплекса не предполагает фиксацию результатов')).toBeInTheDocument()
    expect(screen.queryByText('Результат не указан')).not.toBeInTheDocument()
  })

  it('не показывает результат другого формата как корректный', () => {
    render(<StageResultValue format="EMOM" result={{ status: 'recorded', value: { format: 'TABATA', totalReps: 10 } }} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось отобразить результат')
    expect(screen.queryByText('Всего повторений: 10')).not.toBeInTheDocument()
  })
})

it('показывает минуты и секунды с ведущим нулём и не обрезает длительность', () => {
  expect(formatResultTime(65)).toBe('01:05')
  expect(formatResultTime(3605)).toBe('60:05')
})

it('форматирует инициалы и возраст, включая неизвестное имя', () => {
  expect(athleteInitials('  Иван   Иванов ')).toBe('ИИ')
  expect(athleteInitials('')).toBe('—')
  expect([21, 22, 24, 25, 11, 12, 14].map(ageLabel)).toEqual(['21 год', '22 года', '24 года', '25 лет', '11 лет', '12 лет', '14 лет'])
})
