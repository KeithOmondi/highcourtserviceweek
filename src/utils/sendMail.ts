import * as SibApiV3Sdk from "@sendinblue/client";
import { config } from "../config/env";
import { mailTemplates } from "./mailTemplate";

/* ============================================================
   BREVO CLIENT SETUP
============================================================ */
const transactionalApi = new SibApiV3Sdk.TransactionalEmailsApi();
transactionalApi.setApiKey(
  SibApiV3Sdk.TransactionalEmailsApiApiKeys.apiKey,
  config.email.apiKey
);

const accountApi = new SibApiV3Sdk.AccountApi();
accountApi.setApiKey(SibApiV3Sdk.AccountApiApiKeys.apiKey, config.email.apiKey);

/* ============================================================
   TYPES
============================================================ */
interface SendMailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

export interface RejectionMailOptions {
  to: string;
  clerkName: string;
  caseNumber: string;
  citation: string;
  rejectionReason: string;
  resubmitUrl: string;
}

/* ============================================================
   CORE SEND MAIL FUNCTION
============================================================ */
export const sendMail = async ({ to, subject, html, text, replyTo }: SendMailOptions) => {
  try {
    const recipients = Array.isArray(to)
      ? to.map((email) => ({ email }))
      : [{ email: to }];

    const emailData: SibApiV3Sdk.SendSmtpEmail = {
      sender:      { name: config.email.fromName, email: config.email.fromEmail },
      to:          recipients,
      subject,
      htmlContent: html,
      textContent: text || "Please enable HTML to view this email.",
      replyTo:     replyTo ? { email: replyTo } : undefined,
    };

    const response = await transactionalApi.sendTransacEmail(emailData);
    console.log(`[EMAIL SENT] to ${to} | ID: ${(response as any)?.body?.messageId || "N/A"}`);
    return response;
  } catch (err: any) {
    const errorMsg = err?.response?.body?.message || err.message;
    console.error(`[EMAIL ERROR] to ${to}:`, errorMsg);
    throw new Error(`Email sending failed: ${errorMsg}`);
  }
};

/* ============================================================
   AUTH HELPERS
============================================================ */

export const sendVerificationMail = async (email: string, token: string, name: string) => {
  // Change ?token= to /:token to match the backend route and App.tsx
  const verificationUrl = `${process.env.FRONTEND_URL}/verify-email/${token}`;
  return sendMail({
    to:      email,
    subject: "Verify Your Account",
    html:    mailTemplates.verification(name, verificationUrl),
  });
};

export const sendResetPasswordMail = async (email: string, token: string, name: string) => {
  const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${token}`;
  return sendMail({
    to:      email,
    subject: "Password Reset Request",
    html:    mailTemplates.passwordReset(name, resetUrl),
  });
};

/**
 * Sent by the system when a DR creates a court assistant account.
 * The clerk uses the setup link to set their own password — valid for 24 hours.
 */
export const sendCourtAssistantWelcomeMail = async (
  email: string,
  setupToken: string,
  name: string,
  createdByEmail: string,
  station: string,
) => {
  const setupUrl = `${process.env.FRONTEND_URL}/reset-password/${setupToken}`;
  return sendMail({
    to:      email,
    subject: "Your Court Portal Account Has Been Created",
    html:    mailTemplates.courtAssistantWelcome(name, setupUrl, createdByEmail, station),
  });
};

/* ============================================================
   MATTER WORKFLOW HELPERS
============================================================ */

/**
 * Sent to the clerk who submitted a matter when it is rejected by a DR
 * or Super Admin. Includes the rejection reason and a direct link to
 * correct and resubmit the entry.
 */
export const sendRejectionMail = async ({
  to,
  clerkName,
  caseNumber,
  citation,
  rejectionReason,
  resubmitUrl,
}: RejectionMailOptions) => {
  return sendMail({
    to,
    subject: `Action required: Entry returned — ${caseNumber}`,
    html:    mailTemplates.rejectionNotice(
      clerkName,
      caseNumber,
      citation,
      rejectionReason,
      resubmitUrl,
    ),
  });
};

/* ============================================================
   VERIFY CONNECTION
============================================================ */
export const verifyMailConnection = async () => {
  try {
    await accountApi.getAccount();
    console.log("✅ [BREVO] Connected successfully");
  } catch (err: any) {
    console.error("❌ [BREVO] Connection failed:", err.message || err);
    throw err;
  }
};

export default sendMail;