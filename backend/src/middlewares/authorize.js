import { RESPONSE } from "../config/global.js";
import { send } from "../helper/responseHelper.js";

export const authorize = (allowedRoles) => (req, res, next) => {
  if (!req.org || !allowedRoles.includes(req.org.role)) {
    return send(res, RESPONSE.ACCESS_DENIED);
  }
  next();
};
