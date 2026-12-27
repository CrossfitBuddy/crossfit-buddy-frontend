import { expect, it } from 'vitest'
import type { WorkoutStage } from '../card/types'
import { displayValue, readResult } from './resultFields'

const stage: WorkoutStage = {
  id: 'wod', format: 'WOD', complexFormat: 'AMRAP',
  timeLimitSeconds: null, targetRounds: null, intervalSeconds: null, rounds: [],
}

function read(format: string, values: Record<string, string>, complete = true) {
  const form = new FormData()
  for (const [field, value] of Object.entries(values)) form.set('wod.' + field, value)
  return readResult(form, [{ ...stage, complexFormat: format }], complete)
}

it.each([
  ['AMRAP', { completedRounds: '0', additionalRepetitions: '0', rx: 'no' }, { completedRounds: 0, additionalRepetitions: 0, rx: false }],
  ['FOR_TIME', { elapsedSeconds: '102:05', rx: 'yes' }, { elapsedSeconds: 6125, rx: true }],
  ['EMOM', { completedMinutes: '12' }, { completedMinutes: 12 }],
  ['TABATA', { totalRepetitions: '24' }, { totalRepetitions: 24 }],
  ['FREE', {}, {}],
] as const)('передаёт только показатели формата %s', (format, values, fields) => {
  const { request, errors } = read(format, values)
  expect(errors).toEqual({})
  expect(request.stages).toEqual([{ complexId: 'wod', rounds: [], ...fields }])
})

it.each(['02:60', '5', '-1:30', '12:5', '12:3.5', '999999999:00'])('отклоняет время %s', elapsedSeconds => {
  expect(read('FOR_TIME', { elapsedSeconds, rx: 'yes' }).errors['wod.elapsedSeconds']).toBeTruthy()
})

it.each(['-3', '1.2', '1e3', '2147483648'])('отклоняет недопустимое количество %s', completedMinutes => {
  expect(read('EMOM', { completedMinutes }).errors['wod.completedMinutes']).toBeTruthy()
})

it('показывает секунды с ведущим нулём и не подменяет отсутствие значения нулём', () => {
  expect(displayValue({ complexId: 'wod', elapsedSeconds: 65 }, 'elapsedSeconds')).toBe('01:05')
  expect(displayValue({ complexId: 'wod', elapsedSeconds: 0 }, 'elapsedSeconds')).toBe('00:00')
  expect(displayValue({ complexId: 'wod' }, 'elapsedSeconds')).toBe('')
})

it('разрешает неполный черновик, но при завершении указывает каждое обязательное поле', () => {
  expect(read('AMRAP', {}, false).errors).toEqual({})
  expect(Object.keys(read('AMRAP', {}).errors)).toEqual(['wod.completedRounds', 'wod.additionalRepetitions', 'wod.rx'])
})

it('ограничивает полные минуты для каждого EMOM отдельно и разрешает неполный черновик', () => {
  const stages = [59, 600, 635, null].map((timeLimitSeconds, index) => ({
    ...stage, id: String(index), complexFormat: 'EMOM', timeLimitSeconds,
  }))
  const form = new FormData()
  form.set('0.completedMinutes', '0')
  form.set('1.completedMinutes', '10')
  form.set('3.completedMinutes', '60')
  expect(readResult(form, stages, false).errors).toEqual({})

  form.set('0.completedMinutes', '1')
  form.set('2.completedMinutes', '11')
  expect(Object.keys(readResult(form, stages, true).errors)).toEqual(['0.completedMinutes', '2.completedMinutes'])
})
