import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { WorkoutCard } from '../card/WorkoutCard'
import type { WorkoutDetails } from '../card/types'
import { AthleteIdentity } from './AthleteIdentity'
import { TrainerResultsFeedback } from './TrainerResultsFeedback'
import { athleteResultsPath, stageResultsPath, useTrainerResultsApi } from './trainerResultsApi'

export function TrainerWorkoutCard({ workout, accountKey, onSessionExpired }: {
  workout: WorkoutDetails
  accountKey: string
  onSessionExpired: () => void
}) {
  const api = useTrainerResultsApi()
  const firstStageId = workout.stages[0]?.id
  const athletes = useQuery({
    queryKey: ['trainer-results', accountKey, workout.id, 'athletes', firstStageId],
    queryFn: ({ signal }) => api.getAthletes(workout.id, firstStageId, signal),
    retry: false,
    gcTime: 0,
  })
  const hasAssignments = athletes.isSuccess && athletes.data.length > 0
  return (
    <div className="space-y-6">
      <WorkoutCard workout={workout} stageAction={hasAssignments ? stage => (
        <Link aria-label={`Результаты этапа ${stage.format}`} className="inline-block font-bold text-lime-800 underline" to={stageResultsPath(workout.id, stage.id)}>Результаты</Link>
      ) : undefined} />
      <section aria-label="Результаты по атлету" className="space-y-4 rounded-2xl bg-white p-4">
        <h2 className="text-xl font-bold">Результаты по атлету</h2>
        <TrainerResultsFeedback pending={athletes.isPending} error={athletes.error} fetching={athletes.isFetching} onRetry={() => void athletes.refetch()} onSessionExpired={onSessionExpired} />
        {athletes.isSuccess && (athletes.data.length === 0 ? <p>Нет атлетов с доступными результатами</p> : (
          <ul className="space-y-5">
            {athletes.data.map(athlete => <li key={athlete.id} className="space-y-3">
              <AthleteIdentity athlete={athlete} />
              <Link aria-label={`Результаты атлета ${athlete.displayName}`} className="inline-block font-bold text-lime-800 underline" to={athleteResultsPath(workout.id, athlete.id)}>Результаты</Link>
            </li>)}
          </ul>
        ))}
      </section>
    </div>
  )
}
