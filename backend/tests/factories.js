import { randomUUID } from "node:crypto";
import { hashPassword } from "../src/helper/password.js";
import { signAccessToken } from "../src/helper/token.js";
import { makeSlug } from "../src/helper/slug.js";
import { encrypt } from "../src/helper/crypto.js";
import {
  User,
  Organization,
  OrganizationMember,
  Monitor,
  MonitorHeader,
} from "../src/model/index.js";

export const TEST_PASSWORD = "Passw0rd!";

export const createUser = async (overrides = {}) => {
  const id = randomUUID();
  const user = await User.create({
    name: "Test User",
    email: `user-${id.slice(0, 8)}@example.com`,
    passwordHash: await hashPassword(TEST_PASSWORD),
    ...overrides,
  });
  return user;
};

export const createOrganization = async (owner, overrides = {}) => {
  const organization = await Organization.create({
    name: "Test Org",
    slug: makeSlug("test org"),
    createdBy: owner.id,
    ...overrides,
  });
  await OrganizationMember.create({
    organizationId: organization.id,
    userId: owner.id,
    role: "owner",
  });
  return organization;
};

export const addMember = (organization, user, role = "member") =>
  OrganizationMember.create({ organizationId: organization.id, userId: user.id, role });

export const createMonitor = async (organization, overrides = {}) => {
  const { headers = [], ...rest } = overrides;
  const monitor = await Monitor.create({
    organizationId: organization.id,
    name: `Monitor ${randomUUID().slice(0, 8)}`,
    url: "https://example.com",
    nextCheckAt: new Date(),
    ...rest,
  });
  for (const header of headers) {
    await MonitorHeader.create({
      monitorId: monitor.id,
      headerName: header.name,
      headerValueEncrypted: encrypt(header.value),
    });
  }
  return monitor;
};

export const authHeaders = (user, organization) => {
  const headers = { Authorization: `Bearer ${signAccessToken(user.id)}` };
  if (organization) headers["X-Organization-Id"] = organization.id;
  return headers;
};

export const createWorkspace = async (role = "owner") => {
  const owner = await createUser();
  const organization = await createOrganization(owner);
  if (role === "owner") return { user: owner, owner, organization };
  const user = await createUser();
  await addMember(organization, user, role);
  return { user, owner, organization };
};
