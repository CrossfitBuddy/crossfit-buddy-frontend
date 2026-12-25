import { exerciseParams, formatDuration, isSafeUrl, stageParams } from './workoutCardFormat'
import { StageResult } from '../result/StageResult'
import { instanceStatusLabels } from '../execution/instanceStatus'
import type { WorkoutDetails } from './types'
import { WorkoutEquipmentDetails } from './WorkoutEquipmentDetails'
import { WorkoutMetricDetails } from './WorkoutMetricDetails'

const formatNames: Record<string, string> = {
  EMOM: 'EMOM',
  FOR_TIME: 'For Time',
  AMRAP: 'AMRAP',
  FREE: 'Free Format',
}

function materialLabel(type: string) {
  switch (type) {
    case 'VIDEO': return 'Видео'
    case 'LINK': return 'Ссылка'
    case 'FILE': return 'Файл'
    default: return 'Материал'
  }
}

export function WorkoutCard({ workout, isAthlete = false }: { workout: WorkoutDetails; isAthlete?: boolean }) {
  const result = isAthlete && workout.instanceStatus === 'DONE' && workout.result?.status === 'COMPLETED'
    && workout.result.executionStatus === 'DONE'
    ? workout.result : null
  const formats = [...new Set(workout.stages.map((stage) => formatNames[stage.complexFormat] ?? stage.complexFormat))]

  return (
    <article className="space-y-6">
      <section className="rounded-2xl bg-white p-4">
        <h2 className="text-2xl font-black">{workout.title}</h2>
        {workout.instanceStatus && (
          <span className="mt-2 inline-block rounded-full bg-lime-100 px-3 py-1 text-sm font-bold">
            {instanceStatusLabels[workout.instanceStatus]}
          </span>
        )}
        {workout.description && <p className="mt-2 whitespace-pre-wrap text-stone-700">{workout.description}</p>}
        <dl className="mt-4 grid gap-2 text-sm">
          {formats.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <dt className="font-bold">Формат комплекса:</dt>
              <dd>{formats.join(', ')}</dd>
            </div>
          )}
          {workout.durationSeconds !== null && (
            <div className="flex flex-wrap gap-2">
              <dt className="font-bold">Длительность:</dt>
              <dd>{formatDuration(workout.durationSeconds)}</dd>
            </div>
          )}
        </dl>
      </section>

      {workout.stages.length === 0 && <p className="text-stone-500">В тренировке пока нет этапов</p>}
      {workout.stages.map((stage) => {
        const params = stageParams(stage)
        const score = result?.stages.find(item => item.complexId === stage.id)
        return (
          <section key={stage.id} aria-label={stage.format} className="rounded-2xl bg-white p-4">
            <h3 className="text-lg font-black">{stage.format}</h3>
            <p className="text-sm text-stone-500">{[formatNames[stage.complexFormat] ?? stage.complexFormat, ...params].join(' · ')}</p>
            {score && <StageResult stage={stage} score={score} />}
            <div className="mt-4 space-y-4">
              {stage.rounds.map((round) => (
                <div key={round.id}>
                  <h4 className="font-bold">
                    Раунд {round.position}
                    {round.repeatCount > 1 && <span className="font-normal text-stone-500"> · повторений раунда: {round.repeatCount}</span>}
                  </h4>
                  <ol className="mt-2 space-y-2">
                    {round.exercises.map((exercise, index) => (
                      <li key={`${exercise.id}-${exercise.position}`} className="rounded-xl bg-stone-50 px-3 py-2">
                        <p className="font-semibold">{index + 1}. {exercise.name}</p>
                        {exerciseParams(exercise).length > 0 && <p className="text-sm text-stone-600">{exerciseParams(exercise).join(' · ')}</p>}
                        {Boolean(exercise.metricValues?.length) && <WorkoutMetricDetails exerciseId={exercise.id} values={exercise.metricValues!} />}
                        {exercise.notes && <p className="text-sm italic text-stone-500">{exercise.notes}</p>}
                        {Boolean(exercise.equipmentValues?.length) && <WorkoutEquipmentDetails exerciseId={exercise.id} values={exercise.equipmentValues!} />}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </section>
        )
      })}

      {result?.comment && (
        <section className="rounded-2xl bg-white p-4">
          <h3 className="font-bold">Комментарий к результату</h3>
          <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{result.comment}</p>
        </section>
      )}

      {workout.materials.length > 0 && (
        <section aria-label="Дополнительные материалы" className="rounded-2xl bg-white p-4">
          <h3 className="text-lg font-black">Дополнительные материалы</h3>
          <ul className="mt-3 space-y-2">
            {workout.materials.map((material) => (
              <li key={`${material.type}-${material.url}`}>
                <span className="mr-2 text-sm text-stone-500">{materialLabel(material.type)}</span>
                {isSafeUrl(material.url)
                  ? <a href={material.url} target="_blank" rel="noopener noreferrer" className="font-bold !text-lime-700">{material.title}</a>
                  : <span>{material.title}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}
