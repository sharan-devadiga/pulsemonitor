import { mailer } from "../../helper/mailer.js";

export const sendEmail = ({ to, subject, text, html }) =>
  mailer.sendMail({ to, subject, text, html });
