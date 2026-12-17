import { z } from 'zod'

export const instanceStatusSchema = z.enum(['NEW', 'IN_PROGRESS', 'DONE'])

export const instanceStatusLabels: Record<z.infer<typeof instanceStatusSchema>, string> = {
  NEW: 'Запланирована',
  IN_PROGRESS: 'В процессе',
  DONE: 'Завершена',
}
