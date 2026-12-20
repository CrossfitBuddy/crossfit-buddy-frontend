import type { WorkoutRound } from '../card/types'

export function readRounds(form: FormData, rounds: WorkoutRound[]) {
  const entries = Array.from(form.entries())
  return rounds.flatMap(round => form.getAll(round.id).flatMap(value => {
    const iteration = Number(value)
    const exercises = round.exercises.flatMap(({ roundExerciseId }) => {
      if (!roundExerciseId) return []
      const prefix = `${roundExerciseId}.${iteration}.`
      const metricValues = entries.flatMap(([key, raw]) =>
        key.startsWith(prefix) && raw !== '' ? [{ metricId: key.slice(prefix.length), value: Number(raw) }] : [],
      )
      return metricValues.length ? [{ roundExerciseId, metricValues }] : []
    })
    return exercises.length ? [{ roundId: round.id, iteration, exercises }] : []
  }))
}
