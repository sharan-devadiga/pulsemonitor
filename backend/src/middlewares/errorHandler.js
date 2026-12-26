import { RESPONSE } from "../config/global.js";
import { AppError } from "../helper/appError.js";
import { logger } from "../helper/logger.js";
import { send } from "../helper/responseHelper.js";

export const notFoundHandler = (req, res) =>
  send(res, { ...RESPONSE.NOT_FOUND, message: "Route not found" });

export const errorHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof AppError) {
    return send(res, error.response, error.data);
  }

  if (error.type === "entity.parse.failed") {
    return send(res, { ...RESPONSE.VALIDATION_FAILED, message: "Malformed JSON body" });
  }

  if (error.type === "entity.too.large") {
    return send(res, { ...RESPONSE.VALIDATION_FAILED, message: "Request body is too large" });
  }

  if (error.name === "SequelizeUniqueConstraintError") {
    return send(res, RESPONSE.CONFLICT);
  }

  logger.error({ err: error, requestId: req.id, path: req.path }, "Unhandled error");
  return send(res, RESPONSE.UNKNOWN_ERROR);
};
