import { Router } from "express";
import { ROLES } from "../../config/constants.js";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { orgContext } from "../../middlewares/orgContext.js";
import { validate } from "../../middlewares/validate.js";
import {
  acceptInvitationSchema,
  createInvitationSchema,
  createOrganizationSchema,
  deleteOrganizationSchema,
  invitationParamsSchema,
  memberParamsSchema,
  switchOrganizationSchema,
  updateMemberSchema,
  updateOrganizationSchema,
} from "../../validators/organizationValidators.js";
import { acceptInvitation } from "./acceptInvitation.js";
import { createInvitation } from "./createInvitation.js";
import { createOrganization } from "./createOrganization.js";
import { deleteOrganization } from "./deleteOrganization.js";
import { getCurrentOrganization } from "./getCurrentOrganization.js";
import { leaveOrganization } from "./leaveOrganization.js";
import { listInvitations } from "./listInvitations.js";
import { listMembers } from "./listMembers.js";
import { listOrganizations } from "./listOrganizations.js";
import { removeMember } from "./removeMember.js";
import { revokeInvitation } from "./revokeInvitation.js";
import { switchOrganization } from "./switchOrganization.js";
import { updateMember } from "./updateMember.js";
import { updateOrganization } from "./updateOrganization.js";

export const organizationRouter = Router();
export const invitationRouter = Router();

organizationRouter.use(authenticate);

organizationRouter.get("/", listOrganizations);
organizationRouter.post("/", validate(createOrganizationSchema), createOrganization);
organizationRouter.post("/switch", validate(switchOrganizationSchema), switchOrganization);

organizationRouter.use("/current", orgContext);
organizationRouter.get("/current", getCurrentOrganization);
organizationRouter.patch("/current", authorize(ROLES.MANAGERS), validate(updateOrganizationSchema), updateOrganization);
organizationRouter.delete("/current", authorize(ROLES.OWNER_ONLY), validate(deleteOrganizationSchema), deleteOrganization);
organizationRouter.post("/current/leave", leaveOrganization);

organizationRouter.get("/current/members", listMembers);
organizationRouter.patch("/current/members/:userId", authorize(ROLES.MANAGERS), validate(updateMemberSchema), updateMember);
organizationRouter.delete("/current/members/:userId", authorize(ROLES.MANAGERS), validate(memberParamsSchema), removeMember);

organizationRouter.get("/current/invitations", authorize(ROLES.MANAGERS), listInvitations);
organizationRouter.post("/current/invitations", authorize(ROLES.MANAGERS), validate(createInvitationSchema), createInvitation);
organizationRouter.delete("/current/invitations/:id", authorize(ROLES.MANAGERS), validate(invitationParamsSchema), revokeInvitation);

invitationRouter.post("/accept", authenticate, validate(acceptInvitationSchema), acceptInvitation);
