import { z } from 'zod';

const month = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/).nullable();
export const rentalIncomeDraftSchema = z.object({
  kind: z.literal('report.rental-income'),
  propertyName: z.string().trim().max(200).nullable(),
  startMonth: month,
  endMonth: month,
}).strict();
export type RentalIncomeDraft = z.infer<typeof rentalIncomeDraftSchema>;
