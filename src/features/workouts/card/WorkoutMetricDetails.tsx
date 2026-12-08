import { useQuery } from '@tanstack/react-query'
import { Button } from 'antd'
import { catalogApi } from '../../exercises/catalogApi'
import type { MetricValueDTO } from '../../exercises/metricValues'

export function WorkoutMetricDetails({ exerciseId, values }: { exerciseId: string; values: MetricValueDTO[] }) {
  const query = useQuery({
    queryKey: ['exercise-details', exerciseId],
    queryFn: ({ signal }) => catalogApi.getExercise(exerciseId, signal), retry: false, staleTime: 30000,
  })
  if (query.isPending) return <p role="status">Загрузка параметров упражнения…</p>
  if (query.isError) return <div role="alert">
    <p>Не удалось загрузить названия и единицы параметров.</p>
    <Button size="small" onClick={() => void query.refetch()} loading={query.isFetching}>Повторить загрузку параметров</Button>
  </div>
  return <ul aria-label="Параметры упражнения" className="text-sm text-stone-600">
    {values.map(metric => {
      const definition = query.data.parameters?.find(parameter => parameter.id === metric.metricId)
      return <li key={metric.metricId}>{definition?.name ?? 'Параметр недоступен'}: {metric.value.toLocaleString('ru-RU')}{definition?.unit ? ` ${definition.unit}` : ''}</li>
    })}
  </ul>
}
