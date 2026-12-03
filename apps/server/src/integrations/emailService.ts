import dns from "dns";
import { OAuth2Client } from "google-auth-library";
import net from "net";
import nodemailer from "nodemailer";
import {
  buildMessageEmail,
  buildReminderEmail,
  ReminderEmailParams,
} from "../templates/emailTemplates";
import { logger } from "../utils/loggers";

// Prefer IPv4 DNS lookups to avoid TCP SYN hang on systems without IPv6 route
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore in environments where setDefaultResultOrder is unavailable
}

let transporter: nodemailer.Transporter | null = null;
let gmailOAuthClient: OAuth2Client | null = null;
let gmailOAuthCredsKey: string | null = null;

interface SmtpTransportConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  dnsTimeout?: number;
}

const normalizeEnvValue = (value?: string): string | undefined => {
  if (!value) {
    return undefined;
  }
  let normalized = value.trim();
  if (
    normalized.length >= 2 &&
    ((normalized.startsWith('"') && normalized.endsWith('"')) ||
      (normalized.startsWith("'") && normalized.endsWith("'")))
  ) {
    normalized = normalized.slice(1, -1).trim();
  }
  return normalized || undefined;
};

const getGmailApiCredentials = () => {
  const clientId =
    normalizeEnvValue(process.env.GMAIL_CLIENT_ID) ||
    normalizeEnvValue(process.env.GOOGLE_WEB_CLIENT_ID) ||
    normalizeEnvValue(process.env.GOOGLE_CLIENT_ID?.split(",")[0]);
  const clientSecret = normalizeEnvValue(process.env.GMAIL_CLIENT_SECRET);
  const refreshToken = normalizeEnvValue(process.env.GMAIL_REFRESH_TOKEN);

  if (clientId && clientSecret && refreshToken) {
    return { clientId, clientSecret, refreshToken };
  }
  return null;
};

const getOrCreateGmailClient = () => {
  const creds = getGmailApiCredentials();
  if (!creds) {
    gmailOAuthClient = null;
    gmailOAuthCredsKey = null;
    return null;
  }
  const nextCredsKey = `${creds.clientId}:${creds.clientSecret}:${creds.refreshToken}`;
  if (!gmailOAuthClient || gmailOAuthCredsKey !== nextCredsKey) {
    gmailOAuthClient = new OAuth2Client(creds.clientId, creds.clientSecret);
    gmailOAuthClient.setCredentials({ refresh_token: creds.refreshToken });
    gmailOAuthCredsKey = nextCredsKey;
  }
  return gmailOAuthClient;
};

const formatGmailOAuthError = (err: unknown): Error => {
  const errObj = err as {
    message?: string;
    response?: { data?: { error?: string; error_description?: string } };
  };
  const oauthError = errObj?.response?.data?.error;
  const oauthDescription = errObj?.response?.data?.error_description;
  const rawMessage = err instanceof Error ? err.message : String(err);
  const errorCode = oauthError || (rawMessage === "invalid_grant" ? "invalid_grant" : undefined);

  if (
    errorCode === "invalid_grant" ||
    errorCode === "invalid_client" ||
    errorCode === "unauthorized_client"
  ) {
    // Drop cached client so updated credentials or recovery attempts do not reuse stale token state
    gmailOAuthClient = null;
    gmailOAuthCredsKey = null;
  }

  if (errorCode === "invalid_grant") {
    const detail = oauthDescription || "Refresh token expired or revoked.";
    return new Error(
      `Gmail OAuth error (invalid_grant): ${detail} Re-generate GMAIL_REFRESH_TOKEN with the matching GMAIL_CLIENT_ID/GMAIL_CLIENT_SECRET and ensure the Google Cloud OAuth consent screen is published to 'In production'.`,
    );
  }

  if (errorCode) {
    const detail = oauthDescription || rawMessage;
    return new Error(`Gmail OAuth error (${errorCode}): ${detail}`);
  }

  return new Error(`Gmail OAuth error: ${rawMessage}`);
};

const acquireGmailAccessToken = async (client: OAuth2Client): Promise<string> => {
  let token: string | null | undefined;
  try {
    ({ token } = await client.getAccessToken());
  } catch (err) {
    throw formatGmailOAuthError(err);
  }

  if (!token) {
    throw new Error("Failed to acquire Gmail API OAuth access token");
  }

  return token;
};

/**
 * Resolves the sender address for outgoing emails, ensuring Gmail/SMTP deliveries
 * do not fall back to the unverified placeholder domain `noreply@lastwords.app`
 * when a real authenticated sender email (GMAIL_USER / SMTP_USER) is available.
 */
export const resolveFromAddress = (): string => {
  const configuredFrom = normalizeEnvValue(process.env.SMTP_FROM);
  const realSenderEmail =
    normalizeEnvValue(process.env.GMAIL_USER) || normalizeEnvValue(process.env.SMTP_USER);

  if (configuredFrom) {
    const isPlaceholderDomain = /<\s*noreply@lastwords\.app\s*>|^noreply@lastwords\.app$/i.test(
      configuredFrom,
    );
    if (!isPlaceholderDomain || !realSenderEmail) {
      return configuredFrom;
    }
    return `"Last Words" <${realSenderEmail}>`;
  }

  if (realSenderEmail) {
    return `"Last Words" <${realSenderEmail}>`;
  }

  return '"Last Words" <noreply@lastwords.app>';
};

/**
 * Sends an email over HTTPS (port 443) via the Gmail REST API.
 */
const sendViaGmailApi = async (
  fromAddress: string,
  to: string,
  subject: string,
  text: string,
  html: string,
) => {
  const client = getOrCreateGmailClient();
  if (!client) {
    throw new Error("Gmail API OAuth credentials are not configured");
  }

  const token = await acquireGmailAccessToken(client);

  const mimeComposer = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: "unix",
  });

  const compiled = await mimeComposer.sendMail({
    from: fromAddress,
    to,
    subject,
    text,
    html,
  });

  const rawBuffer = Buffer.isBuffer(compiled.message)
    ? compiled.message
    : Buffer.from(String(compiled.message));
  const raw = rawBuffer.toString("base64url");

  const response = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw }),
      signal: AbortSignal.timeout(10000),
    },
  );

  const payload = (await response.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string };
  };

  if (!response.ok) {
    const errMsg = payload.error?.message || response.statusText;
    throw new Error(`Gmail API error (${response.status}): ${errMsg}`);
  }

  return { messageId: payload.id || "gmail-api-sent", previewUrl: false as const };
};

/**
 * Resolves a hostname strictly to an IPv4 address so Nodemailer's internal
 * resolver cannot randomly select or fall back to an unreachable IPv6 address.
 */
export const resolveIPv4Host = async (hostname: string): Promise<string> => {
  if (!hostname || net.isIP(hostname) !== 0) {
    return hostname;
  }
  try {
    const { address } = await dns.promises.lookup(hostname, { family: 4 });
    return address;
  } catch (err) {
    logger.warn(`[EmailService] IPv4 lookup failed for ${hostname}, using hostname directly:`, err);
    return hostname;
  }
};

/**
 * Builds a Nodemailer SMTP transporter pinned to an IPv4 address while
 * preserving the original hostname for TLS SNI certificate verification.
 */
const createSmtpTransport = async (
  config: SmtpTransportConfig,
): Promise<nodemailer.Transporter> => {
  const resolvedHost = await resolveIPv4Host(config.host);

  return nodemailer.createTransport({
    host: resolvedHost,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    tls: {
      servername: net.isIP(config.host) === 0 ? config.host : undefined,
    },
    connectionTimeout: 6000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    ...(config.dnsTimeout ? { dnsTimeout: config.dnsTimeout } : {}),
  } as nodemailer.TransportOptions);
};

export const resetTransporter = () => {
  transporter = null;
  gmailOAuthClient = null;
  gmailOAuthCredsKey = null;
};

export const initializeEmailService = async (forceReload: boolean = false) => {
  if (forceReload) {
    gmailOAuthClient = null;
    gmailOAuthCredsKey = null;
  }

  if (getGmailApiCredentials()) {
    getOrCreateGmailClient();
    logger.info("Initialized HTTPS email transport (Gmail REST API)");
    return;
  }

  if (transporter && !forceReload) {
    return;
  }

  try {
    const smtpHost = normalizeEnvValue(process.env.SMTP_HOST);
    const smtpUser = normalizeEnvValue(process.env.SMTP_USER);
    const smtpPass = normalizeEnvValue(process.env.SMTP_PASS);

    if (smtpHost && smtpUser && smtpPass) {
      const port = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
      const secure = process.env.SMTP_SECURE === "true" || port === 465;

      transporter = await createSmtpTransport({
        host: smtpHost,
        port,
        secure,
        user: smtpUser,
        pass: smtpPass,
      });

      logger.info(`Initialized live IPv4 SMTP transport (${smtpHost}:${port})`);
      return;
    }

    // Dev fallback: Ethereal test account
    const testAccount = await nodemailer.createTestAccount();

    logger.info(`Initialized test email transport (${testAccount.user})`);

    transporter = await createSmtpTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      user: testAccount.user,
      pass: testAccount.pass,
      dnsTimeout: 5000,
    });
  } catch (err) {
    logger.error("Failed to initialize email transport:", err);
  }
};

const sendPreparedEmail = async (
  to: string,
  mail: { subject: string; text: string; html: string },
) => {
  const fromAddress = resolveFromAddress();

  if (getGmailApiCredentials()) {
    const result = await sendViaGmailApi(fromAddress, to, mail.subject, mail.text, mail.html);
    logger.info(`[EmailService] Message sent via Gmail API: ${result.messageId}`);
    return result;
  }

  if (!transporter) {
    await initializeEmailService();
    if (!transporter) {
      throw new Error("Email service is not initialized");
    }
  }

  const info = await transporter.sendMail({
    from: fromAddress,
    to,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });

  const previewUrl = nodemailer.getTestMessageUrl(info);
  logger.info(`[EmailService] Message sent: ${info.messageId} | Preview: ${previewUrl}`);

  return { messageId: info.messageId, previewUrl };
};

export const sendEmail = async (
  to: string,
  subject: string,
  content: string,
  senderName?: string | null,
  recipientName?: string | null,
) => {
  const mail = buildMessageEmail(subject, content, senderName, recipientName);
  return sendPreparedEmail(to, mail);
};

export const sendReminderEmail = async (
  to: string,
  params: ReminderEmailParams,
) => {
  const mail = buildReminderEmail(params);
  return sendPreparedEmail(to, mail);
};

export const verifyEmailConnection = async (): Promise<{ success: boolean; error?: string }> => {
  const gmailClient = getOrCreateGmailClient();
  if (gmailClient) {
    try {
      await acquireGmailAccessToken(gmailClient);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || String(err) };
    }
  }

  try {
    if (!transporter) {
      await initializeEmailService();
    }
    if (!transporter) {
      return { success: false, error: "Email transporter not initialized" };
    }
    await transporter.verify();
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
};

export interface CustomEmailOptions {
  host: string;
  port?: number;
  secure?: boolean;
  user: string;
  pass: string;
  from?: string;
  to: string;
  subject: string;
  content: string;
  senderName?: string | null;
  recipientName?: string | null;
}

export const sendCustomEmail = async (options: CustomEmailOptions) => {
  const port = options.port || 587;
  const secure = options.secure ?? port === 465;

  const customTransporter = await createSmtpTransport({
    host: options.host,
    port,
    secure,
    user: options.user,
    pass: options.pass,
  });

  const mail = buildMessageEmail(
    options.subject,
    options.content,
    options.senderName,
    options.recipientName,
  );
  const fromAddress =
    options.from ||
    process.env.SMTP_FROM ||
    `"${options.senderName || "Last Words"}" <${options.user}>`;

  const info = await customTransporter.sendMail({
    from: fromAddress,
    to: options.to,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });

  const previewUrl = nodemailer.getTestMessageUrl(info as any);
  return { messageId: info.messageId, previewUrl };
};
