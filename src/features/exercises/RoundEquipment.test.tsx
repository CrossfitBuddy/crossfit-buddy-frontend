import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { equipmentApi } from './equipmentApi'
import { RoundForm } from './RoundForm'
import { getSelection, loadRoundIntoSelection, resetSelection, type RoundExercise } from './selection'
import { equipmentDefinitions, equipmentExercise, kettlebellSelection, kettlebellId, boxId } from '../../test/equipmentFixture'
import { restoreEquipmentValues } from './equipmentValues'
import { toWorkoutExerciseRequest } from './metricParameters'

vi.mock('./equipmentApi', async importOriginal => ({
  ...await importOriginal<typeof import('./equipmentApi')>(), equipmentApi: { getForExercise: vi.fn() },
}))
beforeEach(() => { resetSelection(); vi.resetAllMocks(); vi.mocked(equipmentApi.getForExercise).mockResolvedValue(equipmentDefinitions) })

const entry = (key = '1'): RoundExercise => ({ key, exerciseId: equipmentExercise.id, exercise: equipmentExercise, parameters: {} })
function setup(round = [entry()]) {
  loadRoundIntoSelection(round)
  const onConfirm = vi.fn()
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><RoundForm onConfirm={onConfirm} /></MemoryRouter>
  </QueryClientProvider>)
  return { user: userEvent.setup(), onConfirm }
}
async function open(user: ReturnType<typeof userEvent.setup>, position = 1) {
  await user.click(screen.getByRole('button', { name: `Настроить ${position} ${equipmentExercise.name}` }))
  const dialog = within(screen.getByRole('dialog', { name: equipmentExercise.name }))
  await dialog.findByRole('checkbox', { name: 'Гиря' })
  return dialog
}

it('два одинаковых упражнения сохраняют разный вес после закрытия настроек и подтверждения', async () => {
  const { user, onConfirm } = setup([entry('1'), entry('2')])
  for (const [position, weight] of [[1, '16.5'], [2, '24']]) {
    const dialog = await open(user, Number(position))
    await user.click(dialog.getByRole('checkbox', { name: 'Гиря' }))
    await user.type(dialog.getByRole('spinbutton', { name: 'Вес гири, кг' }), String(weight))
    await user.click(dialog.getByRole('button', { name: 'Закрыть' }))
  }
  const reopened = await open(user)
  expect(reopened.getByRole('spinbutton', { name: 'Вес гири, кг' })).toHaveValue('16,5')
  await user.click(reopened.getByRole('button', { name: 'Закрыть' }))
  await user.click(screen.getByRole('button', { name: 'Готово' }))
  const saved = onConfirm.mock.calls[0][0] as RoundExercise[]
  expect(saved.map(item => toWorkoutExerciseRequest(item).equipmentValues![0].propertyValues[0].value)).toEqual([16.5, 24])
})

it('после смены инвентаря показывает его поля и единицы, старые значения не отправляет', async () => {
  const { user } = setup([{ ...entry(), equipmentValues: [kettlebellSelection(16)] }])
  const dialog = await open(user)
  expect(dialog.getByRole('checkbox', { name: 'Гиря' })).toBeChecked()
  await user.click(dialog.getByRole('checkbox', { name: 'Гиря' }))
  await user.click(dialog.getByRole('checkbox', { name: 'Тумба' }))
  expect(dialog.queryByRole('spinbutton', { name: 'Вес гири, кг' })).not.toBeInTheDocument()
  await user.type(dialog.getByRole('spinbutton', { name: 'Высота тумбы, см' }), '50')
  expect(toWorkoutExerciseRequest(getSelection().round[0]).equipmentValues?.map(value => value.equipmentId)).toEqual([boxId])
  await user.click(dialog.getByRole('button', { name: 'Убрать инвентарь' }))
  expect(toWorkoutExerciseRequest(getSelection().round[0]).equipmentValues).toEqual([])
})

it('пустые сохранённые свойства допустимы, при повторном выборе инвентаря нужно заполнить новые значения', async () => {
  const equipmentValues = restoreEquipmentValues([{ equipmentId: kettlebellId, propertyValues: [] }], equipmentDefinitions)
  const { user } = setup([{ ...entry(), equipmentValues }])
  let dialog = await open(user)
  expect(dialog.getByRole('spinbutton', { name: 'Вес гири, кг' })).toHaveAttribute('aria-invalid', 'false')
  await user.click(dialog.getByRole('button', { name: 'Закрыть' }))
  expect(screen.getByRole('button', { name: 'Готово' })).toBeEnabled()
  dialog = await open(user)
  await user.click(dialog.getByRole('checkbox', { name: 'Гиря' }))
  await user.click(dialog.getByRole('checkbox', { name: 'Гиря' }))
  expect(dialog.getByRole('spinbutton', { name: 'Вес гири, кг' })).toHaveAttribute('aria-invalid', 'true')
  await user.click(dialog.getByRole('button', { name: 'Закрыть' }))
  expect(screen.getByRole('button', { name: 'Готово' })).toBeDisabled()
  dialog = await open(user)
  await user.type(dialog.getByRole('spinbutton', { name: 'Вес гири, кг' }), '16')
  await user.click(dialog.getByRole('button', { name: 'Закрыть' }))
  expect(screen.getByRole('button', { name: 'Готово' })).toBeEnabled()
  expect(toWorkoutExerciseRequest(getSelection().round[0]).equipmentValues[0].propertyValues[0].value).toBe(16)
})

it('не округляет дробную высоту и блокирует подтверждение до исправления', async () => {
  const { user } = setup()
  const dialog = await open(user)
  await user.click(dialog.getByRole('checkbox', { name: 'Тумба' }))
  await user.type(dialog.getByRole('spinbutton', { name: 'Высота тумбы, см' }), '50.5')
  expect(dialog.getByRole('spinbutton', { name: 'Высота тумбы, см' })).toHaveAttribute('aria-invalid', 'true')
  await user.click(dialog.getByRole('button', { name: 'Закрыть' }))
  expect(screen.getByRole('button', { name: 'Готово' })).toBeDisabled()
  const reopened = await open(user)
  await user.clear(reopened.getByRole('spinbutton', { name: 'Высота тумбы, см' }))
  await user.type(reopened.getByRole('spinbutton', { name: 'Высота тумбы, см' }), '50')
  await user.click(reopened.getByRole('button', { name: 'Закрыть' }))
  expect(screen.getByRole('button', { name: 'Готово' })).toBeEnabled()
})

it('при ошибке справочника оставляет выбор и значения, повторная загрузка работает', async () => {
  vi.mocked(equipmentApi.getForExercise).mockRejectedValueOnce(new Error('offline'))
  const { user } = setup([{ ...entry(), equipmentValues: [kettlebellSelection(16)] }])
  await user.click(screen.getByRole('button', { name: `Настроить 1 ${equipmentExercise.name}` }))
  const dialog = within(screen.getByRole('dialog', { name: equipmentExercise.name }))
  await user.click(await dialog.findByRole('button', { name: 'Повторить загрузку инвентаря' }))
  expect(await dialog.findByRole('checkbox', { name: 'Гиря' })).toBeChecked()
  expect(Number((dialog.getByRole('spinbutton', { name: 'Вес гири, кг' }) as HTMLInputElement).value.replace(',', '.'))).toBe(16)
})

it('не теряет удалённый из справочника инвентарь молча, предлагает изменить выбор', async () => {
  vi.mocked(equipmentApi.getForExercise).mockResolvedValue([])
  const { user } = setup([{ ...entry(), equipmentValues: [kettlebellSelection(16)] }])
  await user.click(screen.getByRole('button', { name: `Настроить 1 ${equipmentExercise.name}` }))
  const dialog = within(screen.getByRole('dialog', { name: equipmentExercise.name }))
  expect(await dialog.findByText('Выбранный инвентарь недоступен. Обновите список или измените выбор.')).toBeInTheDocument()
  expect(getSelection().round[0].equipmentValues![0].propertyValues[0].value).toBe(16)
  await user.click(dialog.getByRole('button', { name: 'Убрать инвентарь' }))
  await user.click(dialog.getByRole('button', { name: 'Закрыть' }))
  expect(screen.getByRole('button', { name: 'Готово' })).toBeEnabled()
})
