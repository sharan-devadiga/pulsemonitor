import { z } from "zod";
import { PERIODS } from "../config/constants.js";

const MAX_RANGE_MS = 90 * 24 * 60 * 60 * 1000;

export const rangeQuery = z
  .object({
    period: z.enum(Object.keys(PERIODS)).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .superRefine((value, ctx) => {
    const hasRange = value.from !== undefined || value.to !== undefined;

    if (value.period && hasRange) {
      ctx.addIssue({ code: "custom", path: ["period"], message: "Use either period or from and to" });
      return;
    }
    if (!hasRange) return;

    if (!value.from || !value.to) {
      ctx.addIssue({ code: "custom", path: ["from"], message: "from and to must be sent together" });
      return;
    }
    if (value.from >= value.to) {
      ctx.addIssue({ code: "custom", path: ["from"], message: "from must be before to" });
      return;
    }
    if (value.to - value.from > MAX_RANGE_MS) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "The range cannot exceed 90 days" });
    }
  });

export const monitorIdParams = z.object({ id: z.uuid() });
