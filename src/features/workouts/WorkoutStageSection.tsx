import { InputNumber, Select } from 'antd'
import { WorkoutStageRounds } from './WorkoutStageRounds'
import { defaultParamsForCatalogItem, STAGE_FORMAT_CATALOG } from './workoutFormatCatalog'
import { getStageParams, invalidStageParamFields, stageParamFields, formatStageParamsSummary } from './workoutStageParams'
import type { WorkoutFormatType } from './ownWorkoutTypes'
import { patchWorkoutStage, type WorkoutStageDraft } from './workoutDraft'

type WorkoutStageSectionProps = {
  title: string
  stageIndex: number
  stage: WorkoutStageDraft
  onStartRound: (stageIndex: number, roundIndex?: number) => void
  required?: boolean
  disabled?: boolean
}

export function WorkoutStageSection({
  title,
  stageIndex,
  stage,
  onStartRound,
  required,
  disabled,
}: WorkoutStageSectionProps) {
  const params = getStageParams(stage)
  const paramFields = stage.format ? stageParamFields(stage.format) : []
  const invalidParams = stage.format ? invalidStageParamFields(stage.format, params) : []

  return (
    <section id={`stage-card-${stageIndex}`} className="workout-stage-card" aria-labelledby={`stage-${stageIndex}`}>
      <div className="workout-stage-card-header">
        <h2 id={`stage-${stageIndex}`} className="workout-stage-card-title">
          {title}
          {required ? <span className="text-sm font-bold text-[#dc2626]"> *</span> : null}
        </h2>
        {stage.format ? (
          <span className="workout-stage-format-badge">
            {STAGE_FORMAT_CATALOG.find((item) => item.format === stage.format)?.label ?? stage.format}
          </span>
        ) : null}
      </div>

      <Select
        disabled={disabled}
        className="workout-stage-select"
        size="large"
        placeholder="Формат этапа"
        aria-label={`Формат: ${title}`}
        value={stage.format}
        options={STAGE_FORMAT_CATALOG.map(({ format, label }) => ({ value: format, label }))}
        onChange={(format: WorkoutFormatType) => {
          const catalog = STAGE_FORMAT_CATALOG.find((item) => item.format === format)
          if (!catalog) return
          patchWorkoutStage(stageIndex, {
            format,
            params: defaultParamsForCatalogItem(catalog),
          })
        }}
        onClear={() => {
          patchWorkoutStage(stageIndex, {
            format: null,
            params: {},
            round: [],
            roundRepeatCount: 1,
            additionalRounds: [],
          })
        }}
        allowClear
      />

      {stage.format ? (
        <div className="workout-stage-params mt-4">
          {paramFields.length === 0 ? (
            <p className="text-sm text-stone-500">Для этого формата параметры этапа не задаются</p>
          ) : null}
          {paramFields.map((field) => {
            const readOnly = field.key === 'targetRounds'
            const value = params[field.key]
            const invalid = readOnly ? value > field.max : invalidParams.some((entry) => entry.key === field.key)
            const inputId = `stage-param-${stageIndex}-${field.key}`
            const errorId = `param-error-${stageIndex}-${field.key}`
            return (
              <div key={field.key} className="workout-stage-param-row">
                <label className="workout-stage-param-label" htmlFor={inputId}>{field.label}</label>
                <div className="workout-stage-param-control">
                  <InputNumber
                    disabled={disabled}
                    id={inputId}
                    className="workout-stage-param-input"
                    size="large"
                    min={readOnly ? undefined : field.min}
                    max={field.max}
                    step={field.step ?? 1}
                    controls={false}
                    changeOnBlur={false}
                    inputMode={field.integer ? 'numeric' : 'decimal'}
                    status={invalid ? 'error' : undefined}
                    aria-invalid={invalid}
                    aria-describedby={invalid ? errorId : undefined}
                    readOnly={readOnly}
                    variant={readOnly ? 'borderless' : undefined}
                    value={value ?? null}
                    onChange={readOnly ? undefined : (nextValue) => {
                      const nextParams = { ...params }
                      if (typeof nextValue === 'number') nextParams[field.key] = nextValue
                      else delete nextParams[field.key]
                      patchWorkoutStage(stageIndex, { params: nextParams })
                    }}
                  />
                  <span className="workout-stage-param-suffix">{field.suffix}</span>
                </div>
                {invalid ? (
                  <p id={errorId} className="col-span-2 text-sm text-red-600" role="alert">
                    {readOnly
                      ? `Сумма повторений раундов не должна превышать ${field.max}.`
                      : `Введите значение от ${field.min} до ${field.max}.`}
                  </p>
                ) : null}
              </div>
            )
          })}
          {paramFields.length > 1 ? (
            <p className="pt-1 text-xs font-bold uppercase tracking-wide text-[#65a30d]">
              {formatStageParamsSummary(stage.format, params)}
            </p>
          ) : null}
        </div>
      ) : null}

      <WorkoutStageRounds title={title} stageIndex={stageIndex} stage={stage} disabled={disabled} onStartRound={onStartRound} />
    </section>
  )
}
