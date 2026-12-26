import { z } from "zod";
import { emailRegex, passwordRegex } from "../config/constants.js";

export const displayName = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(100, "Name must be at most 100 characters")
  .regex(/^[^\u0000-\u001f\u007f<>]+$/, "Name contains invalid characters");

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(255, "Email must be at most 255 characters")
  .regex(emailRegex, "Email is invalid");

export const newPassword = z
  .string()
  .regex(
    passwordRegex,
    "Password must be 8 to 64 characters with an uppercase letter, a lowercase letter, a digit and one of @.#$!%*?&",
  );

const currentPassword = z.string().min(1, "Password is required").max(200);

export const registerSchema = {
  body: z.object({ name: displayName, email, password: newPassword }),
};

export const loginSchema = {
  body: z.object({ email, password: currentPassword }),
};

export const forgotPasswordSchema = {
  body: z.object({ email }),
};

export const resetPasswordSchema = {
  body: z.object({
    token: z.string().min(20, "Token is invalid").max(200, "Token is invalid"),
    password: newPassword,
  }),
};

export const updateProfileSchema = {
  body: z.object({ name: displayName }),
};

export const changePasswordSchema = {
  body: z.object({ currentPassword, newPassword }),
};

export const deactivateSchema = {
  body: z.object({ password: currentPassword }),
};

export const reactivateSchema = {
  body: z.object({ email, password: currentPassword }),
};
