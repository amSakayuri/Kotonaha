import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import type { SmtpSettings } from "../../build/generated/prisma/client.mjs";

function smtpKey(secret: string) {
  return Buffer.from(hkdfSync("sha256", secret, "", "kotonaha:smtp-password", 32));
}

export function encryptSmtpPassword(password: string, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", smtpKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function smtpTransport(settings: SmtpSettings, secret: string) {
  const encrypted = Buffer.from(settings.encryptedPassword, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", smtpKey(secret), encrypted.subarray(0, 12));
  decipher.setAuthTag(encrypted.subarray(12, 28));
  const pass = Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]).toString("utf8");
  return nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    requireTLS: !settings.secure,
    auth: { user: settings.username, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}
