import { RESPONSE } from "../../config/global.js";
import { send } from "../../helper/responseHelper.js";

export const sendOrganization = (res, organization, response = RESPONSE.SUCCESS) =>
  send(res, response, { organization });
