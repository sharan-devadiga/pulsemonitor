import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const createTransport = () => {
  if (env.mailTransport === "json") {
    return nodemailer.createTransport({ jsonTransport: true });
  }
  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: env.smtpUser
      ? { user: env.smtpUser, pass: env.smtpPassword }
      : undefined,
  });
};

let transport = null;

const sendMail = async ({ to, subject, text, html }) => {
  if (!transport) {
    transport = createTransport();
  }
  return transport.sendMail({ from: env.mailFrom, to, subject, text, html });
};

export const mailer = { sendMail };
