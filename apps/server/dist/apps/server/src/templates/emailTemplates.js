"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildReminderEmail = exports.buildMessageEmail = void 0;
const escapeHtml = (value) => value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
const buildMessageEmail = (subject = "A message from Last Words", content, senderName, recipientName) => {
    const safeRecipient = recipientName?.trim();
    const safeSender = senderName?.trim();
    const greeting = safeRecipient ? `Hello ${safeRecipient},` : "Hello,";
    const textAttribution = safeSender
        ? `${safeSender} scheduled this message for you via Last Words.`
        : "This scheduled message was delivered to you via Last Words.";
    const htmlAttribution = safeSender
        ? `<strong>${escapeHtml(safeSender)}</strong> scheduled this message for you via Last Words.`
        : "This scheduled message was delivered to you via Last Words.";
    const text = [
        greeting,
        "",
        textAttribution,
        "",
        "---",
        content,
        "---",
        "",
        "Delivered via Last Words.",
    ].join("\n");
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 24px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <div style="max-width: 600px; margin: 0 auto;">
    <div style="text-align: center; margin-bottom: 20px;">
      <h2 style="margin: 0; color: #0f172a; font-size: 22px; font-weight: 700; letter-spacing: -0.3px;">Last Words</h2>
      <p style="margin: 4px 0 0 0; color: #64748b; font-size: 13px;">Scheduled Personal Message</p>
    </div>

    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 24px;">
      <p style="font-size: 15px; margin-top: 0;">${escapeHtml(greeting)}</p>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">${htmlAttribution}</p>

      <div style="margin: 20px 0; padding: 18px; background-color: #f1f5f9; border-left: 4px solid #0284c7; border-radius: 4px; font-size: 15px; line-height: 1.7; color: #1e293b; white-space: pre-wrap;">${escapeHtml(content)}</div>

      <p style="font-size: 12px; color: #64748b; margin-bottom: 0; text-align: center;">
        Delivered via Last Words.
      </p>
    </div>
  </div>
</body>
</html>`;
    return {
        subject,
        text,
        html,
    };
};
exports.buildMessageEmail = buildMessageEmail;
const buildReminderEmail = ({ subject, body, userName, tier = "HEARTBEAT_REMINDER", }) => {
    const safeName = userName?.trim();
    const greeting = safeName ? `Hello ${safeName},` : "Hello,";
    const badgeLabel = tier === "FINAL_GRACE"
        ? "FINAL GRACE NOTICE"
        : tier === "URGENT_7D"
            ? "URGENT INACTIVITY WARNING"
            : tier === "ADVANCE_14D"
                ? "ADVANCE REMINDER"
                : "CHECK-IN REMINDER";
    const accentColor = tier === "FINAL_GRACE"
        ? "#dc2626"
        : tier === "URGENT_7D"
            ? "#d97706"
            : "#0284c7";
    const text = [
        greeting,
        "",
        `[${badgeLabel}]`,
        "",
        body,
        "",
        "Open the Last Words app and sign in (or tap your Life Pulse) to reset your inactivity countdown.",
        "",
        "Last Words Automated Check-In",
    ].join("\n");
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 24px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <div style="max-width: 600px; margin: 0 auto;">
    <div style="text-align: center; margin-bottom: 20px;">
      <h2 style="margin: 0; color: #0f172a; font-size: 22px; font-weight: 700; letter-spacing: -0.3px;">Last Words</h2>
      <p style="margin: 4px 0 0 0; color: #64748b; font-size: 13px;">Inactivity &amp; Check-In Reminder</p>
    </div>

    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 24px;">
      <div style="display: inline-block; padding: 4px 10px; border-radius: 999px; background-color: #f1f5f9; color: ${accentColor}; font-size: 11px; font-weight: 700; letter-spacing: 0.6px; margin-bottom: 14px;">
        ${badgeLabel}
      </div>
      <p style="font-size: 15px; margin-top: 0;">${escapeHtml(greeting)}</p>
      <div style="margin: 16px 0; padding: 16px; background-color: #f1f5f9; border-left: 4px solid ${accentColor}; border-radius: 4px; font-size: 15px; line-height: 1.6; color: #1e293b;">${escapeHtml(body)}</div>
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        Open the Last Words app and sign in (or confirm your Life Pulse) to reset your inactivity countdown.
      </p>
      <p style="font-size: 12px; color: #64748b; margin-bottom: 0; text-align: center;">
        Last Words Automated Check-In
      </p>
    </div>
  </div>
</body>
</html>`;
    return {
        subject,
        text,
        html,
    };
};
exports.buildReminderEmail = buildReminderEmail;
