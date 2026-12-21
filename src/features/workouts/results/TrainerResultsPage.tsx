import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../../app/auth/useAuth'
import { ForbiddenPage } from '../../../pages/ErrorPages'
import { WorkoutStageCard } from '../card/WorkoutStageCard'
import { AthleteIdentity } from './AthleteIdentity'
import { StageResultValue } from './StageResultValue'
import { TrainerResultsFeedback } from './TrainerResultsFeedback'
import { athleteResultsPath, stageResultsPath, useTrainerResultsApi } from './trainerResultsApi'
import type { AthleteResults, StageResults } from './types'

function AthleteResultsView({ data }: { data: AthleteResults }) {
  return (
    <div className="space-y-5">
      <section aria-label="Выбранный атлет" className="rounded-2xl bg-white p-4"><AthleteIdentity athlete={data.athlete} /></section>
      {data.stages.length === 0 && <p>В тренировке пока нет этапов</p>}
      {data.stages.map(({ stage, result }) => (
        <WorkoutStageCard key={stage.id} stage={stage} action={(
          <Link className="font-bold text-lime-800 underline" to={stageResultsPath(data.workoutId, stage.id)}>Результаты по этапу</Link>
        )}>
          <div className="mt-4 border-t border-stone-100 pt-4"><StageResultValue result={result} format={stage.complexFormat} /></div>
        </WorkoutStageCard>
      ))}
    </div>
  )
}

function StageResultsView({ data }: { data: StageResults }) {
  const supported = data.supportsResults && data.stage.complexFormat !== 'FREE'
  const hasResults = data.athletes.some(({ result }) => result.status === 'recorded')
  return (
    <div className="space-y-5">
      <WorkoutStageCard stage={data.stage} />
      {!supported && <p>Формат комплекса не предполагает фиксацию результатов</p>}
      {supported && !hasResults && <p role="status">По данному этапу пока нет результатов</p>}
      {supported && data.athletes.length > 0 && (
        <section aria-label="Результаты атлетов">
          <ul className="space-y-4">
            {data.athletes.map(({ athlete, result }) => (
              <li key={athlete.id} className="space-y-4 rounded-2xl bg-white p-4">
                <AthleteIdentity athlete={athlete} />
                <StageResultValue result={result} format={data.stage.complexFormat} />
                <Link className="inline-block font-bold text-lime-800 underline" to={athleteResultsPath(data.workoutId, athlete.id)}>Все этапы атлета</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

export function TrainerResultsPage({ mode }: { mode: 'athlete' | 'stage' }) {
  const { workoutId = '', athleteId = '', stageId = '' } = useParams()
  const { user, activeRole, signOut } = useAuth()
  const api = useTrainerResultsApi()
  const targetId = mode === 'athlete' ? athleteId : stageId
  const allowed = Boolean(user && activeRole === 'TRAINER')
  const results = useQuery({
    queryKey: ['trainer-results', user?.id, activeRole, workoutId, mode, targetId],
    queryFn: async ({ signal }) => {
      if (mode === 'athlete') {
        const data = await api.getByAthlete(workoutId, targetId, signal)
        if (data.workoutId !== workoutId || data.athlete.id !== targetId) throw new Error('Unexpected athlete results')
        return { mode: 'athlete' as const, data }
      }
      const data = await api.getByStage(workoutId, targetId, signal)
      if (data.workoutId !== workoutId || data.stage.id !== targetId) throw new Error('Unexpected stage results')
      return { mode: 'stage' as const, data }
    },
    enabled: allowed && Boolean(workoutId && targetId),
    retry: false,
    gcTime: 0,
  })

  if (!allowed) return <ForbiddenPage />
  return (
    <div className="min-h-full bg-[#f7f7f5] text-[#171c18]">
      <header className="bg-[#101914] px-6 pb-8 pt-12 text-white">
        <p className="text-sm font-bold uppercase tracking-[0.24em] text-[#a3e635]">CrossfitBuddy</p>
        <h1 className="mt-3 text-3xl font-black">{mode === 'athlete' ? 'Результаты атлета' : 'Результаты этапа'}</h1>
      </header>
      <div className="space-y-5 p-6">
        <Link className="font-bold text-lime-800" to={`/workouts/${encodeURIComponent(workoutId)}`}>К тренировке</Link>
        {!workoutId || !targetId ? <p role="alert">Некорректная ссылка на результаты</p> : <>
          <TrainerResultsFeedback pending={results.isPending} error={results.error} fetching={results.isFetching} onRetry={() => void results.refetch()} onSessionExpired={signOut} />
          {results.isSuccess && <>
            <h2 className="break-words text-xl font-bold">{results.data.data.workoutTitle.trim() || 'Тренировка без названия'}</h2>
            {results.data.mode === 'athlete' ? <AthleteResultsView data={results.data.data} /> : <StageResultsView data={results.data.data} />}
          </>}
        </>}
      </div>
    </div>
  )
}
