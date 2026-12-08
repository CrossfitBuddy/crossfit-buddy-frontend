import { z } from 'zod'

export const metricValuesSchema = z.array(z.object({
  id: z.uuid().nullish(),
  metricId: z.uuid(),
  value: z.number().finite(),
}))

export type MetricValueDTO = z.infer<typeof metricValuesSchema>[number]
