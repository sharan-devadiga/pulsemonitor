const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => entities[char]);

const wrap = (title, paragraphs, url, label) => `<!doctype html>
<html>
<body style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.5;">
<h2 style="margin: 0 0 16px;">${escapeHtml(title)}</h2>
${paragraphs.map((text) => `<p>${escapeHtml(text)}</p>`).join("\n")}
<p><a href="${escapeHtml(url)}" style="display: inline-block; padding: 10px 18px; background: #2563eb; color: #ffffff; text-decoration: none; border-radius: 6px;">${escapeHtml(label)}</a></p>
<p style="font-size: 13px; color: #6b7280;">If the button does not work, copy this link into your browser:<br>${escapeHtml(url)}</p>
</body>
</html>`;

export const passwordResetEmail = ({ name, url, minutes }) => {
  const paragraphs = [
    `Hi ${name},`,
    `We received a request to reset your PulseMonitor password. The link below is valid for ${minutes} minutes and can be used once.`,
    "If you did not ask for this, you can ignore this email. Your password stays the same.",
  ];
  return {
    subject: "Reset your PulseMonitor password",
    text: `${paragraphs.join("\n\n")}\n\n${url}\n`,
    html: wrap("Reset your password", paragraphs, url, "Reset password"),
  };
};

export const invitationEmail = ({ organizationName, inviterName, role, url, days }) => {
  const paragraphs = [
    `${inviterName} invited you to join ${organizationName} on PulseMonitor as ${role}.`,
    `The invitation is valid for ${days} days. Sign in or create an account with this email address to accept it.`,
  ];
  return {
    subject: `You are invited to join ${organizationName} on PulseMonitor`,
    text: `${paragraphs.join("\n\n")}\n\n${url}\n`,
    html: wrap(`Join ${organizationName}`, paragraphs, url, "Accept invitation"),
  };
};
