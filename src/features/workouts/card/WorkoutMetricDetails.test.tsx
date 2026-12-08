import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { catalogApi } from '../../exercises/catalogApi'
import { WorkoutMetricDetails } from './WorkoutMetricDetails'

vi.mock('../../exercises/catalogApi', () => ({ catalogApi: { getExercise: vi.fn() } }))

it('показывает значение с названием и единицей метрики из каталога по ID', async () => {
  const id = '99123456-1234-4234-8234-123456789001'
  vi.mocked(catalogApi.getExercise).mockResolvedValueOnce({ id: 'exercise', name: 'Упражнение', category: '', equipment: '', description: '',
    parameters: [{ id, name: 'Дистанция', valueType: 'DECIMAL', unit: 'м' }],
  })
  render(<QueryClientProvider client={new QueryClient()}><WorkoutMetricDetails exerciseId="exercise" values={[{ metricId: id, value: 12.5 }]} /></QueryClientProvider>)
  expect(await screen.findByText('Дистанция: 12,5 м')).toBeInTheDocument()
})
