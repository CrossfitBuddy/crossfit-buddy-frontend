import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { equipmentApi } from '../../exercises/equipmentApi'
import { WorkoutEquipmentDetails } from './WorkoutEquipmentDetails'
import { equipmentDefinitions, equipmentExerciseId, kettlebellSelection } from '../../../test/equipmentFixture'
import { toEquipmentRequest } from '../../exercises/equipmentValues'
vi.mock('../../exercises/equipmentApi', async importOriginal => ({
  ...await importOriginal<typeof import('../../exercises/equipmentApi')>(), equipmentApi: { getForExercise: vi.fn() },
}))
beforeEach(() => { vi.resetAllMocks(); vi.mocked(equipmentApi.getForExercise).mockResolvedValue(equipmentDefinitions) })
function setup() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <WorkoutEquipmentDetails exerciseId={equipmentExerciseId} values={toEquipmentRequest([kettlebellSelection(16.5)])} />
  </QueryClientProvider>)
}
it('показывает название инвентаря, значения и единицы по серверным ID', async () => {
  setup()
  expect(await screen.findByText('Гиря')).toBeInTheDocument()
  expect(screen.getByText('Вес гири: 16,5 кг')).toBeInTheDocument()
  expect(screen.queryByText(equipmentDefinitions[0].id)).not.toBeInTheDocument()
})
it('повторяет загрузку названий после ошибки', async () => {
  vi.mocked(equipmentApi.getForExercise).mockRejectedValueOnce(new Error('offline'))
  setup()
  await userEvent.click(await screen.findByRole('button', { name: 'Повторить загрузку инвентаря' }))
  expect(await screen.findByText('Вес гири: 16,5 кг')).toBeInTheDocument()
})
