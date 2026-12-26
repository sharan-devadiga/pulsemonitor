import { z } from "zod";
import { INVITE_ROLES, ROLES } from "../config/constants.js";
import { displayName, email } from "./authValidators.js";

const intInRange = (min, max, label) =>
  z.number({ error: `${label} must be a number` }).int().min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`);

export const createOrganizationSchema = {
  body: z.object({ name: displayName }),
};

export const switchOrganizationSchema = {
  body: z.object({ organizationId: z.uuid("Organization id is invalid") }),
};

export const updateOrganizationSchema = {
  body: z
    .object({
      name: displayName.optional(),
      failureThreshold: intInRange(1, 10, "Failure threshold").optional(),
      recoveryThreshold: intInRange(1, 10, "Recovery threshold").optional(),
      retentionDays: intInRange(7, 365, "Retention days").optional(),
    })
    .refine((value) => Object.keys(value).length > 0, "At least one field is required"),
};

export const deleteOrganizationSchema = {
  body: z.object({ confirmName: z.string().trim().min(1, "Confirmation name is required").max(100) }),
};

export const memberParamsSchema = {
  params: z.object({ userId: z.uuid("User id is invalid") }),
};

export const updateMemberSchema = {
  params: memberParamsSchema.params,
  body: z.object({ role: z.enum(ROLES.ALL, { error: "Role is invalid" }) }),
};

export const createInvitationSchema = {
  body: z.object({ email, role: z.enum(INVITE_ROLES, { error: "Role is invalid" }) }),
};

export const invitationParamsSchema = {
  params: z.object({ id: z.uuid("Invitation id is invalid") }),
};

export const acceptInvitationSchema = {
  body: z.object({ token: z.string().min(20, "Token is invalid").max(200, "Token is invalid") }),
};
