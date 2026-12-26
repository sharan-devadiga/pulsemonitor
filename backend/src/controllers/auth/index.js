import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { csrf } from "../../middlewares/csrf.js";
import { authLimiter, passwordLimiter } from "../../middlewares/rateLimiter.js";
import { validate } from "../../middlewares/validate.js";
import {
  changePasswordSchema,
  deactivateSchema,
  forgotPasswordSchema,
  loginSchema,
  reactivateSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from "../../validators/authValidators.js";
import { changePassword } from "./changePassword.js";
import { deactivate } from "./deactivate.js";
import { forgotPassword } from "./forgotPassword.js";
import { getMe } from "./getMe.js";
import { login } from "./login.js";
import { logout } from "./logout.js";
import { logoutAll } from "./logoutAll.js";
import { reactivate } from "./reactivate.js";
import { refresh } from "./refresh.js";
import { register } from "./register.js";
import { resetPassword } from "./resetPassword.js";
import { updateMe } from "./updateMe.js";

export const authRouter = Router();

authRouter.post("/register", authLimiter, validate(registerSchema), register);
authRouter.post("/login", authLimiter, validate(loginSchema), login);
authRouter.post("/refresh", authLimiter, csrf, refresh);
authRouter.post("/logout", csrf, logout);
authRouter.post("/logout-all", authenticate, csrf, logoutAll);
authRouter.post("/forgot-password", passwordLimiter, validate(forgotPasswordSchema), forgotPassword);
authRouter.post("/reset-password", passwordLimiter, validate(resetPasswordSchema), resetPassword);
authRouter.get("/me", authenticate, getMe);
authRouter.patch("/me", authenticate, validate(updateProfileSchema), updateMe);
authRouter.post("/change-password", authenticate, authLimiter, validate(changePasswordSchema), changePassword);
authRouter.post("/deactivate", authenticate, authLimiter, validate(deactivateSchema), deactivate);
authRouter.post("/reactivate", authLimiter, validate(reactivateSchema), reactivate);
