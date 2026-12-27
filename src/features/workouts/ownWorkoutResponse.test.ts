import { expect, it } from 'vitest'
import { ownWorkoutFixture, workoutExerciseId, workoutMetricIds, workoutMetricValues } from '../../test/ownWorkoutFixture'
import { buildOwnWorkoutRequest } from './buildOwnWorkoutRequest'
import { mapWorkoutEditResponseToDraft, workoutEditResponseSchema } from './ownWorkoutResponse'
import { getWorkoutDraft, getWorkoutDraftSource, replaceWorkoutDraft, resetWorkoutDraft } from './workoutDraft'

it('ставит WOD по workoutStageId, сохраняя реальные UUID, порядок и параметры повторных упражнений', () => {
  const draft = mapWorkoutEditResponseToDraft(ownWorkoutFixture())
  expect(draft.stages[0].format).toBeNull()
  expect(draft.stages[2].format).toBe('AMRAP')
  expect(draft.stages[2].params).toEqual({ duration: 12 })
  expect(draft.stages[2].round.map((item) => item.exerciseId)).toEqual([workoutExerciseId, workoutExerciseId])
  expect(draft.stages[2].round[0].parameters).toEqual({ repetitions: 12, [workoutMetricIds.weightKg]: 0, [workoutMetricIds.durationSeconds]: 90, [workoutMetricIds.heightCm]: 40 })
  expect(draft.stages[2].round[1].parameters).toEqual({ repetitions: 8, [workoutMetricIds.weightKg]: 20.25 })
})

it('при чтении и повторной сборке сохраняет coach, notes и повторения раунда', () => {
  const request = buildOwnWorkoutRequest(mapWorkoutEditResponseToDraft(ownWorkoutFixture()))!
  expect(request.coach).toBe('Тренер')
  expect(request.durationSeconds).toBe(2700)
  expect(request.stages[0].workoutStageId).toBe(3)
  expect(request.stages[0].rounds).toEqual([{ repeatCount: 2, exercises: [
    { exerciseId: workoutExerciseId, repetitions: 12, metricValues: workoutMetricValues({ weightKg: 0, durationSeconds: 90, heightCm: 40 }), equipmentValues: [], notes: null },
    { exerciseId: workoutExerciseId, repetitions: 8, metricValues: workoutMetricValues({ weightKg: 20.25 }), equipmentValues: [], notes: 'Медленно' },
  ] }])
})

it('сохраняет отдельные раунды с порядком, параметрами и повторениями', () => {
  const response = ownWorkoutFixture()
  response.stages[0].rounds.push({ repeatCount: 3, exercises: [
    { exerciseId: workoutExerciseId, repetitions: 25, notes: 'Второй раунд', equipmentValues: [], metricValues: [] },
  ] })
  const request = buildOwnWorkoutRequest(mapWorkoutEditResponseToDraft(response))!
  expect(request.stages[0].rounds).toHaveLength(2)
  expect(request.stages[0].rounds[0].repeatCount).toBe(2)
  expect(request.stages[0].rounds[1]).toEqual({ repeatCount: 3, exercises: [
    { exerciseId: workoutExerciseId, repetitions: 25, notes: 'Второй раунд', equipmentValues: [], metricValues: [] },
  ] })
})

it('пересчитывает устаревший итог For Time при редактировании и сохраняет его при повторном открытии', () => {
  const response = ownWorkoutFixture()
  const stage = response.stages[0]
  stage.format = 'FOR_TIME'
  stage.timeLimitSeconds = null
  stage.targetRounds = 1
  stage.rounds.unshift({ repeatCount: 3, exercises: [{ exerciseId: workoutExerciseId }] })

  const request = buildOwnWorkoutRequest(mapWorkoutEditResponseToDraft(response))!
  expect(request.stages[0].targetRounds).toBe(5)
  expect(request.stages[0].rounds.map((round) => round.repeatCount)).toEqual([3, 2])

  const reopened = mapWorkoutEditResponseToDraft(workoutEditResponseSchema.parse(request))
  expect(buildOwnWorkoutRequest(reopened)?.stages[0].targetRounds).toBe(5)
})

it('открывает тренировку без даты и ждёт ввода даты для сохранения', () => {
  const response = workoutEditResponseSchema.parse({ ...ownWorkoutFixture(), datetime: null })
  const draft = mapWorkoutEditResponseToDraft(response)
  expect(draft.datetime).toBe('')
  expect(buildOwnWorkoutRequest(draft)).toBeNull()
})

it('не перезаписывает повторный этап и не пропускает неизвестный', () => {
  const response = ownWorkoutFixture()
  response.stages.push(structuredClone(response.stages[0]))
  expect(workoutEditResponseSchema.safeParse(response).success).toBe(false)
  response.stages = [{ ...response.stages[0], workoutStageId: 5 }]
  expect(workoutEditResponseSchema.safeParse(response).success).toBe(false)
})

it('не принимает текущий DTO просмотра вместо полного DTO редактирования', () => {
  expect(workoutEditResponseSchema.safeParse({ title: 'Карточка', complexes: [] }).success).toBe(false)
})

it('связывает черновик с учёткой/тренировкой и сбрасывает связь при отмене', () => {
  const next = mapWorkoutEditResponseToDraft(ownWorkoutFixture())
  replaceWorkoutDraft(next, 'account:ATHLETE:workout')
  next.stages[2].round[0].parameters.repetitions = 100
  expect(getWorkoutDraft().stages[2].round[0].parameters.repetitions).toBe(12)
  expect(getWorkoutDraftSource()).toBe('account:ATHLETE:workout')
  resetWorkoutDraft()
  expect(getWorkoutDraftSource()).toBeNull()
})
