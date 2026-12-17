import { Button, InputNumber, Modal } from 'antd'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { exercises } from './catalog'
import { canConfigureMetric, metricParameterError, metricParameterKey, metricParameterValue, roundMetricValues } from './metricParameters'
import { Illustration } from './Illustration'
import { removeRoundExercise, resetSelection, updateRoundParameter, useSelection, type RoundExercise } from './selection'
import { RoundEquipmentFields } from './RoundEquipmentFields'
import { cloneEquipmentValues, toEquipmentRequest } from './equipmentValues'

type RoundFormProps = {
  onConfirm?: (round: RoundExercise[]) => void
}

export function RoundForm({ onConfirm }: RoundFormProps) {
  const navigate = useNavigate()
  const { round } = useSelection()
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const items = round.flatMap((item) => {
    const exercise = item.exercise ?? exercises.find((entry) => entry.id === item.exerciseId)
    return exercise ? [{ ...item, exercise }] : []
  })
  const editing = items.find((item) => item.key === editingKey)
  const hasInvalidParameters = items.some(item => {
    try { roundMetricValues(item); toEquipmentRequest(item.equipmentValues); return false } catch { return true }
  })
  const closeSettings = () => setEditingKey(null)

  const confirmRound = () => {
    if (!onConfirm || !items.length || hasInvalidParameters) return
    onConfirm(items.map(item => ({ ...item, parameters: roundMetricValues(item), equipmentValues: cloneEquipmentValues(item.equipmentValues) })))
    resetSelection()
  }

  return (
    <div className="bg-[#f7f7f5] text-[#171c18]">
      <header className="bg-[#101914] px-6 pb-8 pt-12 text-white">
        <p className="text-sm font-bold uppercase tracking-[0.24em] text-[#a3e635]">CrossfitBuddy</p>
        <h1 className="mt-3 text-4xl font-black">Раунд</h1>
      </header>
      <div className="space-y-4 p-6">
        {items.length === 0 ? <p className="text-stone-500">Упражнений пока нет</p> : (
          <ol className="space-y-3" aria-label="Упражнения раунда">
            {items.map((item, index) => (
              <li key={item.key} className="flex items-center gap-3 rounded-2xl bg-white p-3">
                <Illustration exercise={item.exercise} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{index + 1}. {item.exercise.name}</p>
                  <div className="mt-2 flex flex-wrap gap-3 text-sm font-bold">
                    <button
                      type="button"
                      className="text-lime-800"
                      aria-label={`Настроить ${index + 1} ${item.exercise.name}`}
                      onClick={() => setEditingKey(item.key)}
                    >
                      Настроить
                    </button>
                    <button
                      type="button"
                      className="text-red-700"
                      aria-label={`Удалить ${index + 1} ${item.exercise.name}`}
                      onClick={() => removeRoundExercise(item.key)}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
        <Button block size="large" onClick={() => navigate('/exercises')}>Добавить упражнения</Button>
        {hasInvalidParameters && <p role="alert" className="text-sm text-red-700">Проверьте значения в настройках упражнений.</p>}
        <Button type="primary" block size="large" disabled={!items.length || !onConfirm || hasInvalidParameters} onClick={confirmRound}>
          Готово
        </Button>
      </div>
      {editing && (
        <Modal
          open
          title={editing.exercise.name}
          onCancel={closeSettings}
          footer={<Button type="primary" onClick={closeSettings}>Закрыть</Button>}
        >
          <div className="space-y-4">
            <RoundEquipmentFields item={editing} />
            {!editing.exercise.parameters?.length && <p>Для этого упражнения нет параметров.</p>}
            {editing.exercise.parameters?.map((parameter) => {
              const error = metricParameterError(editing, parameter)
              const unavailable = !canConfigureMetric(parameter)
              const fieldId = `round-${editing.key}-${parameter.id}`
              return (
                <div key={parameter.id} className="space-y-1">
                  <label className="block font-semibold" htmlFor={fieldId}>
                    {parameter.name}{parameter.unit ? `, ${parameter.unit}` : ''}
                  </label>
                  <InputNumber
                    id={fieldId}
                    className="!w-full"
                    value={metricParameterValue(editing, parameter) ?? null}
                    disabled={unavailable}
                    controls={false}
                    changeOnBlur={false}
                    decimalSeparator=","
                    step={parameter.valueType === 'INTEGER' ? 1 : 0.1}
                    status={error ? 'error' : undefined}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${fieldId}-error` : unavailable ? `${fieldId}-hint` : undefined}
                    onChange={(value) => updateRoundParameter(editing.key, metricParameterKey(parameter), value)}
                  />
                  {error && <p id={`${fieldId}-error`} className="text-sm text-red-700">{error}</p>}
                  {unavailable && <p id={`${fieldId}-hint`} className="text-sm text-stone-500">Этот параметр пока недоступен для настройки.</p>}
                  {unavailable && metricParameterValue(editing, parameter) !== undefined && (
                    <Button onClick={() => updateRoundParameter(editing.key, metricParameterKey(parameter), null)}>Очистить значение</Button>
                  )}
                </div>
              )
            })}
          </div>
        </Modal>
      )}
    </div>
  )
}
