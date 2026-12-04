import { expect, it } from 'vitest'
import { formatWorkoutFieldErrors, stageIndexesFromFieldErrors } from './workoutFieldErrorLabels'

it('форматирует пути этапов и выделяет индексы', () => {
  const errors = [
    { field: 'stages[2].params.duration', code: 'REQUIRED_PARAMETER', message: 'Duration is required' },
    { field: 'stages[2].rounds[0].exercises[0].exerciseId', code: 'UNKNOWN_REFERENCE', message: 'No exercise' },
  ]
  expect(formatWorkoutFieldErrors(errors)).toEqual([
    'WOD: длительность: Duration is required',
    'WOD: упражнение: No exercise',
  ])
  expect(stageIndexesFromFieldErrors(errors)).toEqual([2])
})

it('сопоставляет серверный индекс с этапом, когда незаполненные этапы пропущены', () => {
  const errors = [
    { field: 'stages[0].timeLimitSeconds', code: 'REQUIRED_PARAMETER', message: 'Нужна длительность' },
    { field: 'stages[1].rounds[0].exercises[0].exerciseId', code: 'UNKNOWN_REFERENCE', message: 'Нет упражнения' },
  ]
  expect(formatWorkoutFieldErrors(errors, [3, 4])).toEqual([
    'WOD: длительность: Нужна длительность',
    'Заминка: упражнение: Нет упражнения',
  ])
  expect(stageIndexesFromFieldErrors(errors, [3, 4])).toEqual([2, 3])
})
