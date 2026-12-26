import { RESPONSE } from "../config/global.js";
import { send } from "../helper/responseHelper.js";

export const validate = (schemas) => (req, res, next) => {
  const validated = {};
  const errors = [];

  for (const source of ["params", "query", "body"]) {
    const schema = schemas[source];
    if (!schema) continue;
    const result = schema.safeParse(req[source] ?? {});
    if (result.success) {
      validated[source] = result.data;
    } else {
      for (const issue of result.error.issues) {
        errors.push({
          field: [source === "body" ? null : source, ...issue.path].filter((part) => part !== null).join("."),
          message: issue.message,
        });
      }
    }
  }

  if (errors.length) {
    return send(res, RESPONSE.VALIDATION_FAILED, { errors });
  }

  req.validated = validated;
  next();
};
