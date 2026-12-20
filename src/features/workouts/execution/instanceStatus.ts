import { z } from 'zod'

const status = z.enum(['NEW', 'IN_PROGRESS', 'DONE'])
export const instanceStatusSchema = status.nullable()

export const instanceStatusLabels: Record<z.infer<typeof status>, string> = {
  NEW: 'Запланирована',
  IN_PROGRESS: 'В процессе',
  DONE: 'Завершена',
}
