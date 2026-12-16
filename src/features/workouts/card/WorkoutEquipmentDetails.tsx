import { useQuery } from '@tanstack/react-query'
import { Button } from 'antd'
import { equipmentApi, equipmentQueryKey } from '../../exercises/equipmentApi'
import type { EquipmentValueDTO } from '../../exercises/equipmentValues'

export function WorkoutEquipmentDetails({ exerciseId, values }: { exerciseId: string; values: EquipmentValueDTO[] }) {
  const query = useQuery({
    queryKey: equipmentQueryKey(exerciseId), queryFn: ({ signal }) => equipmentApi.getForExercise(exerciseId, signal),
    retry: false, staleTime: 30000,
  })
  if (query.isPending) return <p role="status" className="text-sm text-stone-500">Загрузка настроек инвентаря…</p>
  if (query.isError) return <div role="alert" className="text-sm">
    <p>Не удалось загрузить названия и единицы инвентаря.</p>
    <Button size="small" onClick={() => void query.refetch()} loading={query.isFetching}>Повторить загрузку инвентаря</Button>
  </div>
  return <ul aria-label="Инвентарь упражнения" className="mt-2 space-y-2 text-sm text-stone-600">
    {values.map(value => {
      const equipment = query.data.find(entry => entry.id === value.equipmentId)
      return <li key={value.equipmentId}>
        <p className="font-semibold">{equipment?.name ?? 'Инвентарь недоступен'}</p>
        {value.propertyValues.map(property => {
          const definition = equipment?.parameters.find(parameter => parameter.id === property.propertyId)
          return <p key={property.propertyId}>{definition?.name ?? 'Параметр недоступен'}: {property.value.toLocaleString('ru-RU')}{definition?.unit ? ` ${definition.unit}` : ''}</p>
        })}
      </li>
    })}
  </ul>
}
