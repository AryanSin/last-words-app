"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendCustomEmail = exports.verifyEmailConnection = exports.sendEmail = exports.initializeEmailService = exports.resetTransporter = exports.resolveIPv4Host = void 0;
const dns_1 = __importDefault(require("dns"));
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
};
exports.resetTransporter = resetTransporter;
const initializeEmailService = async (forceReload = false) => {
    if (transporter && !forceReload) {
        return;
    }
    try {
        const smtpHost = process.env.SMTP_HOST;
        const smtpUser = process.env.SMTP_USER;
        const smtpPass = process.env.SMTP_PASS;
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
const sendEmail = async (to, subject, content, senderName, recipientName) => {
    if (!transporter) {
        await (0, exports.initializeEmailService)();
        if (!transporter) {
            throw new Error("Email service is not initialized");
        }
    }
    const mail = (0, emailTemplates_1.buildMessageEmail)(subject, content, senderName, recipientName);
    const fromAddress = process.env.SMTP_FROM || '"Last Words" <noreply@lastwords.app>';
    const info = await transporter.sendMail({
        from: fromAddress,
        to,
        subject: mail.subject,
        html: mail.html,
    });
    const previewUrl = nodemailer_1.default.getTestMessageUrl(info);
    loggers_1.logger.info(`[EmailService] Message sent: ${info.messageId} | Preview: ${previewUrl}`);
    return { messageId: info.messageId, previewUrl };
};
exports.sendEmail = sendEmail;
const verifyEmailConnection = async () => {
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
        html: mail.html,
    });
    const previewUrl = nodemailer_1.default.getTestMessageUrl(info);
    return { messageId: info.messageId, previewUrl };
};
exports.sendCustomEmail = sendCustomEmail;
