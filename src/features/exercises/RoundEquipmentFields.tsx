import { useQuery } from '@tanstack/react-query'
import { Button, Checkbox, InputNumber, Spin } from 'antd'
import { useEffect } from 'react'
import { equipmentApi, equipmentQueryKey } from './equipmentApi'
import { equipmentPropertyError, equipmentSelectionError } from './equipmentValues'
import { getSelection, updateRoundEquipment, updateRoundEquipmentProperty, type RoundExercise } from './selection'

export function RoundEquipmentFields({ item }: { item: RoundExercise }) {
  const query = useQuery({
    queryKey: equipmentQueryKey(item.exerciseId),
    queryFn: ({ signal }) => equipmentApi.getForExercise(item.exerciseId, signal), retry: false, staleTime: 30000,
  })
  const selected = item.equipmentValues ?? []
  useEffect(() => {
    if (!query.data) return
    const current = getSelection().round.find(entry => entry.key === item.key)
    if (!current?.equipmentValues?.length) return
    const next = current.equipmentValues.map(value => {
      const definition = query.data.find(entry => entry.id === value.equipmentId)
      return { ...value, definition: definition ?? value.definition, unavailable: !definition }
    })
    if (next.some((value, index) => value.definition !== current.equipmentValues![index].definition || value.unavailable !== current.equipmentValues![index].unavailable)) {
      updateRoundEquipment(item.key, next)
    }
  }, [query.data, item.key])

  const change = (ids: string[]) => updateRoundEquipment(item.key, ids.map(id =>
    selected.find(value => value.equipmentId === id) ?? { equipmentId: id, propertyValues: [], definition: query.data?.find(entry => entry.id === id) },
  ))
  const options = [
    ...(query.data ?? []).map(equipment => ({ value: equipment.id, label: equipment.name })),
    ...selected.filter(value => !query.data?.some(equipment => equipment.id === value.equipmentId))
      .map(value => ({ value: value.equipmentId, label: `${value.definition?.name ?? 'Инвентарь'} (недоступен)` })),
  ]

  return <section className="space-y-3" aria-label="Настройки инвентаря">
    <h3 className="font-bold">Инвентарь</h3>
    {query.isPending && <div role="status" className="flex items-center gap-2"><Spin size="small" />Загрузка инвентаря…</div>}
    {query.isError && <div role="alert" className="space-y-2">
      <p>Не удалось загрузить инвентарь. Выбранные значения сохранены.</p>
      <Button onClick={() => void query.refetch()} loading={query.isFetching}>Повторить загрузку инвентаря</Button>
    </div>}
    {query.isSuccess && !query.data.length && <p>Для этого упражнения нет доступного инвентаря.</p>}
    {options.length > 0 && <Checkbox.Group<string> className="!grid gap-2" aria-label="Выбрать инвентарь"
      value={selected.map(value => value.equipmentId)} options={options}
      onChange={change} disabled={query.isFetching || query.isError} />}
    {selected.map(value => <fieldset key={value.equipmentId} className="space-y-3 rounded-xl border border-stone-200 p-3">
      <legend className="px-1 font-semibold">{value.definition?.name ?? 'Выбранный инвентарь'}</legend>
      <Button type="link" danger className="!px-0" onClick={() => updateRoundEquipment(item.key, selected.filter(entry => entry.equipmentId !== value.equipmentId))}>Убрать инвентарь</Button>
      {equipmentSelectionError(value) && <p role="alert" className="text-sm text-red-700">{equipmentSelectionError(value)}</p>}
      {!value.unavailable && value.definition?.parameters.map(parameter => {
        const fieldId = `equipment-${item.key}-${value.equipmentId}-${parameter.id}`
        const number = value.propertyValues.find(property => property.propertyId === parameter.id)?.value
        const error = number === undefined && value.savedPropertyIds?.includes(parameter.id) === false
          ? undefined : equipmentPropertyError(parameter, number)
        return <div key={parameter.id} className="space-y-1">
          <label htmlFor={fieldId} className="block font-semibold">{parameter.name}{parameter.unit ? `, ${parameter.unit}` : ''}</label>
          <InputNumber id={fieldId} className="!w-full" controls={false} changeOnBlur={false} decimalSeparator=","
            value={number ?? null} step={parameter.valueType === 'INTEGER' ? 1 : 0.1}
            status={error ? 'error' : undefined} aria-invalid={Boolean(error)} aria-describedby={error ? `${fieldId}-error` : undefined}
            onChange={number => updateRoundEquipmentProperty(item.key, value.equipmentId, parameter.id, number)} />
          {error && <p id={`${fieldId}-error`} className="text-sm text-red-700">{error}</p>}
        </div>
      })}
    </fieldset>)}
  </section>
}
