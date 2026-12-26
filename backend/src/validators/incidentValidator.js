import { z } from "zod";
import { INCIDENT_STATUS } from "../config/constants.js";

export const incidentIdParams = z.object({ id: z.uuid() });

export const listIncidentsQuery = z
  .object({
    status: z.enum(Object.values(INCIDENT_STATUS)).optional(),
    monitorId: z.uuid().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((value) => !value.from || !value.to || value.from < value.to, {
    message: "from must be before to",
    path: ["from"],
  });

export const resolveIncidentBody = z
  .object({ note: z.string().trim().min(1).max(2000).optional() })
  .strict();
