import type { OwnWorkoutResponse } from '../features/workouts/ownWorkoutResponse'

export const ownWorkoutId = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
export const workoutOwnerId = '1c2a36f8-07dc-49fc-bc9f-b450537f4453'
export const workoutExerciseId = '60fdbba6-0f4a-4dda-9332-f10a5e35ea55'

export const ownWorkoutFixture = (): OwnWorkoutResponse => ({
  id: ownWorkoutId, name: 'Из API', description: 'Описание', coach: 'Тренер',
  datetime: '2026-12-04T10:00:00+07:00', durationSeconds: 2700,
  createdBy: workoutOwnerId, type: 'OWN', status: 'READY',
  stages: [{
    position: 1, workoutStageId: 3, format: 'AMRAP', timeLimitSeconds: 720,
    intervalSeconds: null, targetRounds: null,
    rounds: [{ repeatCount: 2, exercises: [
      { position: 2, parameters: { exerciseId: workoutExerciseId, repetitions: 8, weightKg: 20.25, notes: 'Медленно' } },
      { position: 1, parameters: { exerciseId: workoutExerciseId, repetitions: 12, weightKg: 0, durationSeconds: 90, heightCm: 40, distanceMeters: null, notes: null } },
    ] }],
  }],
})
