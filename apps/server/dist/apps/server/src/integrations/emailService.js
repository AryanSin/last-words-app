"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendCustomEmail = exports.verifyEmailConnection = exports.sendReminderEmail = exports.sendEmail = exports.initializeEmailService = exports.resetTransporter = exports.resolveIPv4Host = exports.resolveFromAddress = void 0;
const dns_1 = __importDefault(require("dns"));
const google_auth_library_1 = require("google-auth-library");
const net_1 = __importDefault(require("net"));
const nodemailer_1 = __importDefault(require("nodemailer"));
const emailTemplates_1 = require("../templates/emailTemplates");
const loggers_1 = require("../utils/loggers");
// Prefer IPv4 DNS lookups to avoid TCP SYN hang on systems without IPv6 route
try {
    dns_1.default.setDefaultResultOrder("ipv4first");
}
catch {
    // Ignore in environments where setDefaultResultOrder is unavailable
}
let transporter = null;
let gmailOAuthClient = null;
let gmailOAuthCredsKey = null;
const normalizeEnvValue = (value) => {
    if (!value) {
        return undefined;
    }
    let normalized = value.trim();
    if (normalized.length >= 2 &&
        ((normalized.startsWith('"') && normalized.endsWith('"')) ||
            (normalized.startsWith("'") && normalized.endsWith("'")))) {
        normalized = normalized.slice(1, -1).trim();
    }
    return normalized || undefined;
};
const getGmailApiCredentials = () => {
    const clientId = normalizeEnvValue(process.env.GMAIL_CLIENT_ID) ||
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
        gmailOAuthClient = new google_auth_library_1.OAuth2Client(creds.clientId, creds.clientSecret);
        gmailOAuthClient.setCredentials({ refresh_token: creds.refreshToken });
        gmailOAuthCredsKey = nextCredsKey;
    }
    return gmailOAuthClient;
};
const formatGmailOAuthError = (err) => {
    const errObj = err;
    const oauthError = errObj?.response?.data?.error;
    const oauthDescription = errObj?.response?.data?.error_description;
    const rawMessage = err instanceof Error ? err.message : String(err);
    const errorCode = oauthError || (rawMessage === "invalid_grant" ? "invalid_grant" : undefined);
    if (errorCode === "invalid_grant" ||
        errorCode === "invalid_client" ||
        errorCode === "unauthorized_client") {
        // Drop cached client so updated credentials or recovery attempts do not reuse stale token state
        gmailOAuthClient = null;
        gmailOAuthCredsKey = null;
    }
    if (errorCode === "invalid_grant") {
        const detail = oauthDescription || "Refresh token expired or revoked.";
        return new Error(`Gmail OAuth error (invalid_grant): ${detail} Re-generate GMAIL_REFRESH_TOKEN with the matching GMAIL_CLIENT_ID/GMAIL_CLIENT_SECRET and ensure the Google Cloud OAuth consent screen is published to 'In production'.`);
    }
    if (errorCode) {
        const detail = oauthDescription || rawMessage;
        return new Error(`Gmail OAuth error (${errorCode}): ${detail}`);
    }
    return new Error(`Gmail OAuth error: ${rawMessage}`);
};
const acquireGmailAccessToken = async (client) => {
    let token;
    try {
        ({ token } = await client.getAccessToken());
    }
    catch (err) {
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
const resolveFromAddress = () => {
    const configuredFrom = normalizeEnvValue(process.env.SMTP_FROM);
    const realSenderEmail = normalizeEnvValue(process.env.GMAIL_USER) || normalizeEnvValue(process.env.SMTP_USER);
    if (configuredFrom) {
        const isPlaceholderDomain = /<\s*noreply@lastwords\.app\s*>|^noreply@lastwords\.app$/i.test(configuredFrom);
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
exports.resolveFromAddress = resolveFromAddress;
/**
 * Sends an email over HTTPS (port 443) via the Gmail REST API.
 */
const sendViaGmailApi = async (fromAddress, to, subject, text, html) => {
    const client = getOrCreateGmailClient();
    if (!client) {
        throw new Error("Gmail API OAuth credentials are not configured");
    }
    const token = await acquireGmailAccessToken(client);
    const mimeComposer = nodemailer_1.default.createTransport({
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
    const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ raw }),
        signal: AbortSignal.timeout(10000),
    });
    const payload = (await response.json().catch(() => ({})));
    if (!response.ok) {
        const errMsg = payload.error?.message || response.statusText;
        throw new Error(`Gmail API error (${response.status}): ${errMsg}`);
    }
    return { messageId: payload.id || "gmail-api-sent", previewUrl: false };
};
/**
 * Resolves a hostname strictly to an IPv4 address so Nodemailer's internal
 * resolver cannot randomly select or fall back to an unreachable IPv6 address.
 */
const resolveIPv4Host = async (hostname) => {
    if (!hostname || net_1.default.isIP(hostname) !== 0) {
        return hostname;
    }
    try {
        const { address } = await dns_1.default.promises.lookup(hostname, { family: 4 });
        return address;
    }
    catch (err) {
        loggers_1.logger.warn(`[EmailService] IPv4 lookup failed for ${hostname}, using hostname directly:`, err);
        return hostname;
    }
};
exports.resolveIPv4Host = resolveIPv4Host;
/**
 * Builds a Nodemailer SMTP transporter pinned to an IPv4 address while
 * preserving the original hostname for TLS SNI certificate verification.
 */
const createSmtpTransport = async (config) => {
    const resolvedHost = await (0, exports.resolveIPv4Host)(config.host);
    return nodemailer_1.default.createTransport({
        host: resolvedHost,
        port: config.port,
        secure: config.secure,
        auth: {
            user: config.user,
            pass: config.pass,
        },
        tls: {
            servername: net_1.default.isIP(config.host) === 0 ? config.host : undefined,
        },
        connectionTimeout: 6000,
        greetingTimeout: 5000,
        socketTimeout: 8000,
        ...(config.dnsTimeout ? { dnsTimeout: config.dnsTimeout } : {}),
    });
};
const resetTransporter = () => {
    transporter = null;
    gmailOAuthClient = null;
    gmailOAuthCredsKey = null;
};
exports.resetTransporter = resetTransporter;
const initializeEmailService = async (forceReload = false) => {
    if (forceReload) {
        gmailOAuthClient = null;
        gmailOAuthCredsKey = null;
    }
    if (getGmailApiCredentials()) {
        getOrCreateGmailClient();
        loggers_1.logger.info("Initialized HTTPS email transport (Gmail REST API)");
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
            loggers_1.logger.info(`Initialized live IPv4 SMTP transport (${smtpHost}:${port})`);
            return;
        }
        // Dev fallback: Ethereal test account
        const testAccount = await nodemailer_1.default.createTestAccount();
        loggers_1.logger.info(`Initialized test email transport (${testAccount.user})`);
        transporter = await createSmtpTransport({
            host: "smtp.ethereal.email",
            port: 587,
            secure: false,
            user: testAccount.user,
            pass: testAccount.pass,
            dnsTimeout: 5000,
        });
    }
    catch (err) {
        loggers_1.logger.error("Failed to initialize email transport:", err);
    }
};
exports.initializeEmailService = initializeEmailService;
const sendPreparedEmail = async (to, mail) => {
    const fromAddress = (0, exports.resolveFromAddress)();
    if (getGmailApiCredentials()) {
        const result = await sendViaGmailApi(fromAddress, to, mail.subject, mail.text, mail.html);
        loggers_1.logger.info(`[EmailService] Message sent via Gmail API: ${result.messageId}`);
        return result;
    }
    if (!transporter) {
        await (0, exports.initializeEmailService)();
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
    const previewUrl = nodemailer_1.default.getTestMessageUrl(info);
    loggers_1.logger.info(`[EmailService] Message sent: ${info.messageId} | Preview: ${previewUrl}`);
    return { messageId: info.messageId, previewUrl };
};
const sendEmail = async (to, subject, content, senderName, recipientName) => {
    const mail = (0, emailTemplates_1.buildMessageEmail)(subject, content, senderName, recipientName);
    return sendPreparedEmail(to, mail);
};
exports.sendEmail = sendEmail;
const sendReminderEmail = async (to, params) => {
    const mail = (0, emailTemplates_1.buildReminderEmail)(params);
    return sendPreparedEmail(to, mail);
};
exports.sendReminderEmail = sendReminderEmail;
const verifyEmailConnection = async () => {
    const gmailClient = getOrCreateGmailClient();
    if (gmailClient) {
        try {
            await acquireGmailAccessToken(gmailClient);
            return { success: true };
        }
        catch (err) {
            return { success: false, error: err?.message || String(err) };
        }
    }
    try {
        if (!transporter) {
            await (0, exports.initializeEmailService)();
        }
        if (!transporter) {
            return { success: false, error: "Email transporter not initialized" };
        }
        await transporter.verify();
        return { success: true };
    }
    catch (err) {
        return { success: false, error: err?.message || String(err) };
    }
};
exports.verifyEmailConnection = verifyEmailConnection;
const sendCustomEmail = async (options) => {
    const port = options.port || 587;
    const secure = options.secure ?? port === 465;
    const customTransporter = await createSmtpTransport({
        host: options.host,
        port,
        secure,
        user: options.user,
        pass: options.pass,
    });
    const mail = (0, emailTemplates_1.buildMessageEmail)(options.subject, options.content, options.senderName, options.recipientName);
    const fromAddress = options.from ||
        process.env.SMTP_FROM ||
        `"${options.senderName || "Last Words"}" <${options.user}>`;
    const info = await customTransporter.sendMail({
        from: fromAddress,
        to: options.to,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
    });
    const previewUrl = nodemailer_1.default.getTestMessageUrl(info);
    return { messageId: info.messageId, previewUrl };
};
exports.sendCustomEmail = sendCustomEmail;
