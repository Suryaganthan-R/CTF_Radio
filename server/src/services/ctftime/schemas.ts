import { z } from 'zod';

// Validates the documented shape of GET /api/v1/events/. Unknown fields are ignored;
// required fields missing => the single record is rejected (and counted), never guessed.
export const ctftimeEventSchema = z.object({
  id: z.number().int(),
  ctf_id: z.number().int().nullish(),
  title: z.string().min(1),
  description: z.string().nullish(),
  start: z.string().datetime({ offset: true }),
  finish: z.string().datetime({ offset: true }),
  format: z.string().nullish(),
  format_id: z.number().int().nullish(),
  onsite: z.boolean(),
  location: z.string().nullish(),
  organizers: z.array(z.object({ id: z.number().int(), name: z.string() })).nullish(),
  url: z.string().nullish(),
  ctftime_url: z.string().min(1),
  logo: z.string().nullish(),
  weight: z.number().nullish(),
  participants: z.number().int().nullish(),
  restrictions: z.string().nullish(),
  prizes: z.string().nullish(),
  live_feed: z.string().nullish(),
});
export type CtftimeEvent = z.infer<typeof ctftimeEventSchema>;
export const ctftimeEventListSchema = z.array(z.unknown());
