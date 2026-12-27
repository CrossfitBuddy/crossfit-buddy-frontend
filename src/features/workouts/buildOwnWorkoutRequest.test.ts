import { expect, it, beforeEach } from 'vitest'
import { buildOwnWorkoutRequest } from './buildOwnWorkoutRequest'
import { getWorkoutDraft, patchWorkoutDraft, patchWorkoutStage, resetWorkoutDraft } from './workoutDraft'
import { defaultParamsForCatalogItem, findCatalogItem } from './workoutFormatCatalog'
import type { WorkoutFormatType } from './ownWorkoutTypes'
import { WOD_STAGE_INDEX } from './workoutStageParams'
import { workoutMetricIds, workoutMetricValues } from '../../test/ownWorkoutFixture'

const formats: WorkoutFormatType[] = ['AMRAP', 'FOR_TIME', 'EMOM', 'FREE']

beforeEach(() => resetWorkoutDraft())

const fillWod = (format: WorkoutFormatType) => {
  const catalog = findCatalogItem(format)!
  patchWorkoutDraft({ datetime: '2026-11-19T10:00:00+07:00' })
  patchWorkoutStage(WOD_STAGE_INDEX, {
    format,
    params: defaultParamsForCatalogItem(catalog),
    round: [{ key: '1', exerciseId: '60fdbba6-0f4a-4dda-9332-f10a5e35ea55', parameters: {} }],
  })
}

formats.forEach((format) => {
  it(`собирает DTO для формата ${format}`, () => {
    fillWod(format)
    const request = buildOwnWorkoutRequest(getWorkoutDraft())

    expect(request).not.toBeNull()
    expect(request!.stages).toHaveLength(1)
    expect(request!.stages[0].format).toBe(format)
    expect(request!.stages[0].workoutStageId).toBe(WOD_STAGE_INDEX + 1)
    expect(request!.stages[0].rounds[0].exercises[0].exerciseId).toMatch(/^[0-9a-f-]{36}$/i)
    if (format === 'FOR_TIME') expect(request!.stages[0].targetRounds).toBe(1)
    if (format === 'AMRAP') expect(request!.stages[0].timeLimitSeconds).toBeGreaterThan(0)
    if (format === 'EMOM') {
      expect(request!.stages[0].timeLimitSeconds).toBeGreaterThan(0)
      expect(request!.stages[0].intervalSeconds).toBeGreaterThan(0)
    }
    if (format === 'FREE') {
      expect(request!.stages[0].timeLimitSeconds).toBeUndefined()
      expect(request!.stages[0].targetRounds).toBeUndefined()
    }
  })
})

it('не пропускает ошибочный For Time при наличии другого заполненного этапа', () => {
  fillWod('AMRAP')
  const round = getWorkoutDraft().stages[WOD_STAGE_INDEX].round
  patchWorkoutStage(1, {
    format: 'FOR_TIME', round, roundRepeatCount: 3, additionalRounds: [{ repeatCount: 2, round }],
  })
  const request = buildOwnWorkoutRequest(getWorkoutDraft())!
  expect(request.stages.map((stage) => stage.targetRounds)).toEqual([5, undefined])

  patchWorkoutStage(1, { roundRepeatCount: NaN })
  expect(buildOwnWorkoutRequest(getWorkoutDraft())).toBeNull()
})

it('передаёт уникальные ID выбранных атлетов только при активной роли тренера', () => {
  fillWod('AMRAP')
  patchWorkoutDraft({ assignees: [{ id: 'first', name: 'Первый' }, { id: 'first', name: 'Первый' }, { id: 'second', name: 'Второй' }] })
  expect(buildOwnWorkoutRequest(getWorkoutDraft(), 'TRAINER')?.athleteIds).toEqual(['first', 'second'])
  expect(buildOwnWorkoutRequest(getWorkoutDraft(), 'ATHLETE')).not.toHaveProperty('athleteIds')
  expect(getWorkoutDraft().assignees).toHaveLength(3)
})

it('не включает пустые этапы в stages', () => {
  fillWod('AMRAP')
  const request = buildOwnWorkoutRequest(getWorkoutDraft())
  expect(request!.stages).toHaveLength(1)
})

it('не меняет workoutStageId в DTO при смене формата этапа', () => {
  const amrap = findCatalogItem('AMRAP')!
  const emom = findCatalogItem('EMOM')!
  patchWorkoutDraft({ datetime: '2026-11-19T10:00:00+07:00' })
  patchWorkoutStage(0, {
    format: 'AMRAP',
    params: defaultParamsForCatalogItem(amrap),
    round: [{ key: '1', exerciseId: 'burpee', parameters: {} }],
  })
  patchWorkoutStage(0, {
    format: 'EMOM',
    params: defaultParamsForCatalogItem(emom),
  })
  const request = buildOwnWorkoutRequest(getWorkoutDraft())
  expect(request!.stages[0].workoutStageId).toBe(1)
  expect(request!.stages[0].format).toBe('EMOM')
})

it('отдаёт name null если название пустое', () => {
  patchWorkoutDraft({ datetime: '2026-11-19T10:00:00+07:00', name: '  ' })
  fillWod('AMRAP')
  const request = buildOwnWorkoutRequest(getWorkoutDraft())
  expect(request!.name).toBeNull()
})

it('переводит durationMinutes в durationSeconds', () => {
  patchWorkoutDraft({ datetime: '2026-11-19T10:00:00+07:00', durationMinutes: 45 })
  fillWod('AMRAP')
  const request = buildOwnWorkoutRequest(getWorkoutDraft())
  expect(request!.durationSeconds).toBe(45 * 60)
})

it('сохраняет UUID, порядок и параметры каждого вхождения упражнения из каталога', () => {
  fillWod('AMRAP')
  const exerciseId = '60fdbba6-0f4a-4dda-9332-f10a5e35ea55'
  const metricId = '919022a0-ff7c-4136-b881-fa08706df7b5'
  const exercise = {
    id: exerciseId, name: 'Упражнение из API', category: 'Силовые', equipment: '', description: '',
    parameters: [
      { id: metricId, name: 'Повторения', metricCode: 'repetitions', valueType: 'INTEGER' as const, unit: 'раз' },
      ...Object.entries(workoutMetricIds).map(([field, id]) => ({ id, name: field, metricCode: field, valueType: 'DECIMAL' as const, unit: '' })),
    ],
  }
  patchWorkoutStage(WOD_STAGE_INDEX, {
    round: [
      { key: '1', exerciseId, exercise, parameters: { [metricId]: 8, weightKg: 20.25 } },
      { key: '2', exerciseId, exercise, parameters: { repetitions: 12, weightKg: 0, distanceMeters: 500, durationSeconds: 90, heightCm: 40 } },
    ],
  })

  expect(buildOwnWorkoutRequest(getWorkoutDraft())?.stages[0].rounds[0].exercises).toEqual([
    { exerciseId, repetitions: 8, equipmentValues: [], metricValues: workoutMetricValues({ weightKg: 20.25 }) },
    { exerciseId, repetitions: 12, equipmentValues: [], metricValues: workoutMetricValues({ weightKg: 0, distanceMeters: 500, durationSeconds: 90, heightCm: 40 }) },
  ])
})

it('не собирает DTO с потерей неподдержанного параметра упражнения', () => {
  fillWod('AMRAP')
  patchWorkoutStage(WOD_STAGE_INDEX, {
    round: [{ key: '1', exerciseId: '60fdbba6-0f4a-4dda-9332-f10a5e35ea55', parameters: { custom: 10 } }],
  })
  expect(buildOwnWorkoutRequest(getWorkoutDraft())).toBeNull()
})
