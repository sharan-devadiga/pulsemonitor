import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { RESPONSE } from "../config/global.js";
import { send } from "../helper/responseHelper.js";
import { User } from "../model/index.js";

export const authenticate = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return send(res, RESPONSE.UNAUTHORIZED);
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: ["HS256"] });
  } catch {
    return send(res, RESPONSE.UNAUTHORIZED);
  }

  const user = await User.findByPk(payload.sub, {
    attributes: ["id", "name", "email", "isActive"],
  });

  if (!user || !user.isActive) {
    return send(res, RESPONSE.UNAUTHORIZED);
  }

  req.user = user;
  next();
};
