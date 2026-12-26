import { RESPONSE } from "../config/global.js";
import { AppError } from "../helper/appError.js";

export const fieldError = (field, message) =>
  new AppError(RESPONSE.VALIDATION_FAILED, null, { errors: [{ field, message }] });

export const badRequest = (message) =>
  new AppError({ ...RESPONSE.VALIDATION_FAILED, message });

export const conflict = (message) => new AppError({ ...RESPONSE.CONFLICT, message });

export const forbidden = () => new AppError(RESPONSE.ACCESS_DENIED);

export const notFound = (name) => new AppError(RESPONSE.NOT_FOUND, name);

export const unauthorized = (message) =>
  new AppError(message ? { ...RESPONSE.UNAUTHORIZED, message } : RESPONSE.UNAUTHORIZED);
