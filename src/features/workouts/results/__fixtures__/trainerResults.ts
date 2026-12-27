import type { WorkoutCardApi, WorkoutDetails, WorkoutStage } from '../../card/types'
import type { AthleteResults, ResultAthlete, StageResults, TrainerResultsApi } from '../types'

// Synthetic data for tests and the separate dev entry point. Never imported by the application.
export const demoAthletes: ResultAthlete[] = [
  { id: 'athlete-ivan', displayName: 'Иван Иванов', gender: 'MALE', age: 27 },
  { id: 'athlete-anna', displayName: 'Анна Петрова', gender: 'FEMALE', age: 24 },
]

const stage = (id: string, format: string, complexFormat: string, timeLimitSeconds: number | null): WorkoutStage => ({
  id, format, complexFormat, timeLimitSeconds,
  intervalSeconds: complexFormat === 'EMOM' ? 60 : null,
  targetRounds: null,
  rounds: [{
    id: `${id}-round`, position: 1, repeatCount: 3,
    exercises: [{
      id: `${id}-exercise`, name: 'Приседания', position: 1, repetitions: 10, weightKg: 20,
      distanceMeters: null, heightCm: null, durationSeconds: null, notes: null,
    }],
  }],
})

export const demoWorkout: WorkoutDetails = {
  id: 'trainer-workout', title: 'Силовая и выносливость', description: 'Назначенная тренером тренировка', durationSeconds: null,
  stages: [
    stage('warmup', 'Разминка', 'AMRAP', 600),
    stage('strength', 'Сила и навык', 'EMOM', 720),
    stage('wod', 'WOD', 'FOR_TIME', null),
    stage('tabata', 'Финишер', 'TABATA', 240),
    stage('cooldown', 'Заминка', 'FREE', null),
  ],
  materials: [],
}

export const demoAthleteResults: AthleteResults = {
  workoutId: demoWorkout.id, workoutTitle: demoWorkout.title, athlete: demoAthletes[0],
  stages: demoWorkout.stages.map((stage, index) => ({
    stage,
    result: [
      { status: 'recorded', value: { format: 'AMRAP', completedRounds: 5, additionalReps: 8, rx: true } },
      { status: 'recorded', value: { format: 'EMOM', completedMinutes: 10 } },
      { status: 'recorded', value: { format: 'FOR_TIME', elapsedSeconds: 905, rx: false } },
      { status: 'recorded', value: { format: 'TABATA', totalReps: 72 } },
      { status: 'not-supported' },
    ][index] as AthleteResults['stages'][number]['result'],
  })),
}

export const demoStageResults: StageResults = {
  workoutId: demoWorkout.id, workoutTitle: demoWorkout.title, stage: demoWorkout.stages[0], supportsResults: true,
  athletes: [
    { athlete: demoAthletes[0], result: demoAthleteResults.stages[0].result },
    { athlete: demoAthletes[1], result: { status: 'missing' } },
  ],
}

function assertWorkout(workoutId: string, signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (workoutId !== demoWorkout.id) throw new Error('Unknown demo workout')
}

export const demoCardApi: WorkoutCardApi = {
  async getWorkout(workoutId, signal) {
    assertWorkout(workoutId, signal)
    return structuredClone(demoWorkout)
  },
}

export const demoTrainerResultsApi: TrainerResultsApi = {
  async getAthletes(workoutId, _stageId, signal) {
    assertWorkout(workoutId, signal)
    return structuredClone(demoAthletes)
  },
  async getByAthlete(workoutId, athleteId, signal) {
    assertWorkout(workoutId, signal)
    const athlete = demoAthletes.find(item => item.id === athleteId)
    if (!athlete) throw new Error('Unknown demo athlete')
    return structuredClone({
      ...demoAthleteResults, athlete,
      stages: demoAthleteResults.stages.map(entry => athlete.id === demoAthletes[0].id || entry.result.status === 'not-supported'
        ? entry : { ...entry, result: { status: 'missing' as const } }),
    })
  },
  async getByStage(workoutId, stageId, signal) {
    assertWorkout(workoutId, signal)
    const entry = demoAthleteResults.stages.find(item => item.stage.id === stageId)
    if (!entry) throw new Error('Unknown demo stage')
    return structuredClone({
      ...demoStageResults, stage: entry.stage, supportsResults: entry.result.status !== 'not-supported',
      athletes: [{ athlete: demoAthletes[0], result: entry.result }, demoStageResults.athletes[1]],
    })
  },
}
