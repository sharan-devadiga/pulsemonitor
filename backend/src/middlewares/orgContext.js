import { ORG_HEADER } from "../config/constants.js";
import { RESPONSE } from "../config/global.js";
import { isUuid } from "../helper/validators.js";
import { send } from "../helper/responseHelper.js";
import { OrganizationMember } from "../model/index.js";

export const orgContext = async (req, res, next) => {
  const organizationId = req.headers[ORG_HEADER];

  if (!isUuid(organizationId)) {
    return send(res, RESPONSE.VALIDATION_FAILED, {
      errors: [{ field: "X-Organization-Id", message: "A valid organization id is required" }],
    });
  }

  const membership = await OrganizationMember.findOne({
    where: { organizationId, userId: req.user.id },
    attributes: ["role"],
  });

  if (!membership) {
    return send(res, RESPONSE.ACCESS_DENIED);
  }

  req.org = { id: organizationId, role: membership.role };
  next();
};
