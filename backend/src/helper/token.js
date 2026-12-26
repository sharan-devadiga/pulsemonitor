import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const signAccessToken = (userId) =>
  jwt.sign({ sub: userId }, env.jwtAccessSecret, {
    algorithm: "HS256",
    expiresIn: env.accessTokenTtl,
  });
