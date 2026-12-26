import bcrypt from "bcrypt";
import { env } from "../config/env.js";

const cost = env.isTest ? 4 : 12;

export const hashPassword = (password) => bcrypt.hash(password, cost);
export const comparePassword = (password, hash) => bcrypt.compare(password, hash);
