export class ApiError extends Error {
  constructor({ status, message, errors = [] }) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

export const errorMessage = (error) => {
  if (error instanceof ApiError) return error.message;
  return "Something went wrong. Try again.";
};

export const applyServerErrors = (error, setError) => {
  if (!(error instanceof ApiError) || !error.errors.length) return false;
  let applied = false;
  for (const item of error.errors) {
    if (!item.field) continue;
    setError(item.field, { type: "server", message: item.message });
    applied = true;
  }
  return applied;
};
