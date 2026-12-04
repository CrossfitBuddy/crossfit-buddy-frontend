import { z } from 'zod'
import type { CatalogEquipment } from './catalog'

export const equipmentResponseSchema = z.object({
  id: z.uuid(), name: z.string(), imageFileId: z.uuid().nullish(),
  equipmentProperties: z.array(z.object({
    id: z.uuid(), name: z.string(), metricsValueType: z.enum(['INTEGER', 'FLOAT']), unit: z.string(),
  })).nullish(),
})

export function mapEquipment(value: z.infer<typeof equipmentResponseSchema>): CatalogEquipment {
  return {
    id: value.id, name: value.name,
    parameters: (value.equipmentProperties ?? []).map(property => ({
      id: property.id, name: property.name, unit: property.unit,
      valueType: property.metricsValueType === 'FLOAT' ? 'DECIMAL' : 'INTEGER',
    })),
  }
}
