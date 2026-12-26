import { z } from "zod";
import { NOTIFICATION_EVENT, NOTIFICATION_STATUS } from "../config/constants.js";

export const updatePreferencesBody = z
  .object({
    emailEnabled: z.boolean().optional(),
    onDown: z.boolean().optional(),
    onRecovery: z.boolean().optional(),
    onIncidentCreated: z.boolean().optional(),
    onIncidentResolved: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "At least one preference is required" });

export const listLogsQuery = z.object({
  status: z.enum(Object.values(NOTIFICATION_STATUS)).optional(),
  eventType: z.enum(Object.values(NOTIFICATION_EVENT)).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
