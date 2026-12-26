const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const scoped = (organizationId, where = {}) => {
  if (typeof organizationId !== "string" || !uuidPattern.test(organizationId)) {
    throw new Error("A valid organizationId is required for tenant queries");
  }
  return { ...where, organizationId };
};
