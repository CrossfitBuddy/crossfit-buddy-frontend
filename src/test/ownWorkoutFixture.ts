import type { WorkoutEditResponse } from '../features/workouts/ownWorkoutResponse'

export const ownWorkoutId = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
export const workoutOwnerId = '1c2a36f8-07dc-49fc-bc9f-b450537f4453'
export const workoutExerciseId = '60fdbba6-0f4a-4dda-9332-f10a5e35ea55'
export const workoutMetricIds = {
  weightKg: '99123456-1234-4234-8234-123456789001',
  durationSeconds: '99123456-1234-4234-8234-123456789002',
  heightCm: '99123456-1234-4234-8234-123456789003',
  distanceMeters: '99123456-1234-4234-8234-123456789004',
}
export const workoutMetricValues = (values: Partial<Record<keyof typeof workoutMetricIds, number>>) =>
  Object.entries(values).map(([field, value]) => ({ metricId: workoutMetricIds[field as keyof typeof workoutMetricIds], value }))

export const ownWorkoutFixture = (): WorkoutEditResponse => ({
  name: 'Из API', description: 'Описание', coach: 'Тренер',
  datetime: '2026-12-04T10:00:00+07:00', durationSeconds: 2700,
  stages: [{
    workoutStageId: 3, format: 'AMRAP', timeLimitSeconds: 720,
    intervalSeconds: null, targetRounds: null,
    rounds: [{ repeatCount: 2, exercises: [
      { exerciseId: workoutExerciseId, repetitions: 12, metricValues: workoutMetricValues({ weightKg: 0, durationSeconds: 90, heightCm: 40 }), notes: null },
      { exerciseId: workoutExerciseId, repetitions: 8, metricValues: workoutMetricValues({ weightKg: 20.25 }), notes: 'Медленно' },
    ] }],
  }],
})
