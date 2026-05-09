import { config } from '../config/env';

/**
 * Base layout to wrap all emails for consistent branding
 */
const baseLayout = (content: string) => {
  const brandName = config.email.fromName || 'Our Service';

  return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 20px auto; border: 1px solid #e1e1e1; border-radius: 8px; overflow: hidden; }
        .header { background-color: #2c3e50; color: #ffffff; padding: 20px; text-align: center; }
        .content { padding: 30px; background-color: #ffffff; }
        .footer { background-color: #f9f9f9; padding: 15px; text-align: center; font-size: 12px; color: #777; }
        .button { display: inline-block; padding: 12px 25px; background-color: #3498db; color: #ffffff !important; text-decoration: none; border-radius: 5px; font-weight: bold; margin: 20px 0; }
        .otp-code { font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #2c3e50; background: #f4f4f4; padding: 15px; border-radius: 4px; display: inline-block; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>${brandName}</h1>
        </div>
        <div class="content">
            ${content}
        </div>
        <div class="footer">
            <p>&copy; ${new Date().getFullYear()} ${brandName}. All rights reserved.</p>
            <p>If you did not expect this email, please ignore it.</p>
        </div>
    </div>
</body>
</html>
`;
};

export const mailTemplates = {
  /**
   * Email Verification Template
   */
  verification: (name: string, url: string) => baseLayout(`
    <h2>Verify Your Email</h2>
    <p>Hi ${name},</p>
    <p>Thank you for registering! Please click the button below to verify your email address and activate your account.</p>
    <div style="text-align: center;">
        <a href="${url}" target="_blank" class="button">Verify My Account</a>
    </div>
    <p>Or copy and paste this link into your browser:</p>
    <p style="word-break: break-all; color: #3498db;">${url}</p>
  `),

  /**
   * Password Reset Template
   */
  passwordReset: (name: string, url: string) => baseLayout(`
    <h2>Password Reset Request</h2>
    <p>Hello ${name},</p>
    <p>We received a request to reset your password. Click the button below to choose a new one. This link will expire in 10 minutes.</p>
    <div style="text-align: center;">
        <a href="${url}" target="_blank" class="button">Reset Password</a>
    </div>
    <p>If you didn't request this, you can safely ignore this email.</p>
  `),

  /**
   * OTP / Secure Code Template
   */
  otp: (name: string, otp: string) => baseLayout(`
    <h2>Secure Login Code</h2>
    <p>Hi ${name},</p>
    <p>Use the following code to complete your login process. For security, do not share this code with anyone.</p>
    <div style="text-align: center; margin: 30px 0;">
        <span class="otp-code">${otp}</span>
    </div>
    <p>This code expires in 10 minutes.</p>
  `),

  /**
   * Court Assistant Welcome — sent when a DR creates a clerk account.
   */
  courtAssistantWelcome: (
    name: string,
    setupUrl: string,
    createdByEmail: string,
    station: string,
  ): string => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:system-ui,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 0;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0"
          style="background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e5e3;">

          <!-- Header -->
          <tr>
            <td style="background:#1C3829;padding:28px 36px;">
              <p style="margin:0;color:#C9A84C;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">
                High Court Service Week &amp; RRI Portal
              </p>
              <h1 style="margin:8px 0 0;color:#ffffff;font-size:20px;font-weight:600;">
                Your account is ready
              </h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px 36px;">
              <p style="margin:0 0 16px;font-size:14px;color:#333;">Hi ${name},</p>
              <p style="margin:0 0 16px;font-size:14px;color:#555;line-height:1.6;">
                A court portal account has been created for you by
                <strong>${createdByEmail}</strong>.
                You have been assigned to <strong>${station}</strong>.
              </p>
              <p style="margin:0 0 24px;font-size:14px;color:#555;line-height:1.6;">
                Click the button below to set your password and activate your account.
                This link expires in <strong>24 hours</strong>.
              </p>

              <!-- CTA -->
              <table cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
                <tr>
                  <td style="background:#1C3829;border-radius:8px;">
                    <a href="${setupUrl}"
                      style="display:inline-block;padding:14px 28px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">
                      Set My Password →
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 8px;font-size:12px;color:#888;">
                If the button doesn't work, copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 28px;font-size:12px;color:#185FA5;word-break:break-all;">
                ${setupUrl}
              </p>

              <!-- Access level -->
              <table width="100%" cellpadding="0" cellspacing="0"
                style="background:#f8f9f8;border-radius:8px;border:1px solid #e5e5e3;margin-bottom:24px;">
                <tr>
                  <td style="padding:16px 20px;">
                    <p style="margin:0 0 10px;font-size:12px;font-weight:700;color:#1C3829;text-transform:uppercase;letter-spacing:1px;">
                      Your access level
                    </p>
                    <ul style="margin:0;padding-left:18px;font-size:13px;color:#555;line-height:1.8;">
                      <li>Enter daily returns for Service Week matters</li>
                      <li>View matters for your station (${station})</li>
                    </ul>
                    <p style="margin:10px 0 0;font-size:12px;color:#888;">
                      Analytics and administrative features are managed by your DR.
                    </p>
                  </td>
                </tr>
              </table>

              <p style="margin:0;font-size:13px;color:#888;line-height:1.6;">
                If you did not expect this email or believe it was sent in error,
                please contact <a href="mailto:${createdByEmail}" style="color:#1C3829;">${createdByEmail}</a>
                immediately and do not click the link above.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 36px;border-top:1px solid #e5e5e3;background:#fafafa;">
              <p style="margin:0;font-size:11px;color:#aaa;text-align:center;">
                High Court Service Week &amp; RRI Reporting Portal &nbsp;·&nbsp; This is an automated message.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`,

  /**
   * Matter Rejection Notice — sent to the clerk when a DR or Super Admin
   * rejects an entry. Includes the reason and a direct link to correct
   * and resubmit.
   */
  rejectionNotice: (
    clerkName: string,
    caseNumber: string,
    citation: string,
    rejectionReason: string,
    resubmitUrl: string,
  ): string => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:system-ui,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 0;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0"
          style="background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e5e3;">

          <!-- Header -->
          <tr>
            <td style="background:#1C3829;padding:28px 36px;">
              <p style="margin:0;color:#C9A84C;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">
                High Court Service Week &amp; RRI Portal
              </p>
              <h1 style="margin:8px 0 0;color:#ffffff;font-size:20px;font-weight:600;">
                Entry requires correction
              </h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px 36px;">
              <p style="margin:0 0 16px;font-size:14px;color:#333;">Hi ${clerkName},</p>
              <p style="margin:0 0 24px;font-size:14px;color:#555;line-height:1.6;">
                An entry you submitted has been reviewed and returned for correction.
                Please review the reason below, make the necessary changes, and resubmit.
              </p>

              <!-- Matter details -->
              <table width="100%" cellpadding="0" cellspacing="0"
                style="background:#f8f9f8;border-radius:8px;border:1px solid #e5e5e3;margin-bottom:24px;">
                <tr>
                  <td style="padding:16px 20px;">
                    <p style="margin:0 0 12px;font-size:12px;font-weight:700;color:#1C3829;text-transform:uppercase;letter-spacing:1px;">
                      Matter details
                    </p>
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="font-size:12px;color:#888;padding:3px 0;width:120px;">Case number</td>
                        <td style="font-size:12px;color:#111;font-weight:600;font-family:monospace;">${caseNumber}</td>
                      </tr>
                      <tr>
                        <td style="font-size:12px;color:#888;padding:3px 0;">Citation</td>
                        <td style="font-size:12px;color:#111;">${citation}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Rejection reason -->
              <table width="100%" cellpadding="0" cellspacing="0"
                style="background:#FEF3F2;border-radius:8px;border:1px solid #FECDCA;margin-bottom:28px;">
                <tr>
                  <td style="padding:16px 20px;">
                    <p style="margin:0 0 8px;font-size:12px;font-weight:700;color:#912018;text-transform:uppercase;letter-spacing:1px;">
                      Reason for return
                    </p>
                    <p style="margin:0;font-size:14px;color:#7A271A;line-height:1.6;">
                      ${rejectionReason}
                    </p>
                  </td>
                </tr>
              </table>

              <!-- CTA -->
              <p style="margin:0 0 16px;font-size:14px;color:#555;line-height:1.6;">
                Click the button below to open the entry, correct it, and resubmit for review.
              </p>
              <table cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
                <tr>
                  <td style="background:#1C3829;border-radius:8px;">
                    <a href="${resubmitUrl}"
                      style="display:inline-block;padding:14px 28px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">
                      Correct &amp; Resubmit →
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 8px;font-size:12px;color:#888;">
                If the button doesn't work, copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 28px;font-size:12px;color:#185FA5;word-break:break-all;">
                ${resubmitUrl}
              </p>

              <p style="margin:0;font-size:13px;color:#888;line-height:1.6;">
                If you believe this return was made in error, please contact your DR directly.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 36px;border-top:1px solid #e5e5e3;background:#fafafa;">
              <p style="margin:0;font-size:11px;color:#aaa;text-align:center;">
                High Court Service Week &amp; RRI Reporting Portal &nbsp;·&nbsp; This is an automated message.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`,
};