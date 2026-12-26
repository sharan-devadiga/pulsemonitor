import { TOKEN } from "../config/constants.js";
import { RESPONSE } from "../config/global.js";
import { safeEqual } from "../helper/crypto.js";
import { send } from "../helper/responseHelper.js";

export const csrf = (req, res, next) => {
  const cookieToken = req.cookies?.[TOKEN.CSRF_COOKIE];
  const headerToken = req.headers[TOKEN.CSRF_HEADER];

  if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
    return send(res, RESPONSE.ACCESS_DENIED);
  }
  next();
};
