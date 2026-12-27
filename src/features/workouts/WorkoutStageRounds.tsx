import { Button, InputNumber } from 'antd'
import { isValidRoundCount, MAX_ROUND_COUNT } from './workoutFormatCatalog'
import { exercises } from '../exercises/catalog'
import { getStageRounds, patchWorkoutStage, type WorkoutRoundDraft, type WorkoutStageDraft } from './workoutDraft'

type WorkoutStageRoundsProps = {
  title: string
  stageIndex: number
  stage: WorkoutStageDraft
  disabled?: boolean
  onStartRound: (stageIndex: number, roundIndex?: number) => void
}

export function WorkoutStageRounds({ title, stageIndex, stage, disabled, onStartRound }: WorkoutStageRoundsProps) {
  const rounds = getStageRounds(stage)
  const updateRounds = (next: WorkoutRoundDraft[]) => {
    patchWorkoutStage(stageIndex, {
      round: next[0].round,
      roundRepeatCount: next[0].repeatCount,
      additionalRounds: next.slice(1),
    })
  }

  return (
    <div id={`stage-round-${stageIndex}`} className="workout-stage-round-block mt-5 space-y-5">
      {rounds.map((group, roundIndex) => {
        const validCount = isValidRoundCount(group.repeatCount)
        const inputId = `round-repeat-${stageIndex}-${roundIndex}`
        return (
          <div key={roundIndex} className="flex flex-col gap-3">
            <h3 className="font-bold">Раунд {roundIndex + 1}</h3>
            {group.round.length > 0 ? (
              <>
                <label className="flex items-center justify-between gap-3 text-sm" htmlFor={inputId}>
                  Повторений раунда {roundIndex + 1}
                  {/* С min и max InputNumber не вызывает onChange при вставке числа вне диапазона. */}
                  <InputNumber id={inputId} aria-valuemin={1} aria-valuemax={MAX_ROUND_COUNT} controls={false} changeOnBlur={false}
                    disabled={disabled} inputMode="numeric" value={Number.isFinite(group.repeatCount) ? group.repeatCount : null}
                    status={validCount ? undefined : 'error'} aria-invalid={!validCount}
                    aria-describedby={validCount ? undefined : `${inputId}-error`}
                    onChange={(value) => updateRounds(rounds.map((round, index) =>
                      index === roundIndex ? { ...round, repeatCount: typeof value === 'number' ? value : NaN } : round))} />
                </label>
                {!validCount ? <p id={`${inputId}-error`} role="alert" className="text-sm text-red-600">Введите целое число повторений раунда от 1 до {MAX_ROUND_COUNT}.</p> : null}
                {validCount && group.repeatCount > 1 ? <p className="text-sm text-stone-500">Повторений раунда: {group.repeatCount}</p> : null}
                <ol className="space-y-2" aria-label={`Упражнения этапа ${title}${roundIndex ? `, раунд ${roundIndex + 1}` : ''}`}>
                  {group.round.map((item, index) => {
                    const exercise = item.exercise ?? exercises.find((entry) => entry.id === item.exerciseId)
                    return exercise ? (
                      <li key={item.key} className="workout-stage-round-item">
                        <span className="workout-stage-round-index">{index + 1}</span>
                        <span className="font-bold">{exercise.name}</span>
                      </li>
                    ) : null
                  })}
                </ol>
              </>
            ) : <p className="workout-stage-empty-round">Раунд не собран</p>}
            <Button className="workout-stage-action" block size="large" disabled={disabled} onClick={() => onStartRound(stageIndex, roundIndex)}>
              {group.round.length ? 'Изменить раунд' : 'Собрать раунд'}{roundIndex ? ` ${roundIndex + 1}` : ''}
            </Button>
            {rounds.length > 1 ? (
              <Button danger block disabled={disabled} onClick={() => updateRounds(rounds.filter((_, index) => index !== roundIndex))}>
                Удалить раунд {roundIndex + 1}
              </Button>
            ) : null}
          </div>
        )
      })}
      {stage.round.length > 0 ? (
        <Button block disabled={disabled} onClick={() => onStartRound(stageIndex, rounds.length)}>
          Добавить раунд
        </Button>
      ) : null}
    </div>
  )
}
