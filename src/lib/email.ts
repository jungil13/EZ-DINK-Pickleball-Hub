import { Resend } from "resend";
import nodemailer from "nodemailer";
import { formatTime12h, formatCurrency } from "./pricing";

export type EmailEventType =
  | "reservation_submitted"
  | "payment_confirmed"
  | "payment_rejected"
  | "reservation_cancelled"
  | "reservation_rescheduled"
  | "admin_new_reservation";

interface SendReservationEmailParams {
  to: string;
  eventType: EmailEventType;
  referenceCode: string;
  customerName: string;
  courtName: string;
  reservationDate: string;
  startTime: string;
  endTime: string;
  totalAmount: number;
  numberOfPlayers?: number;
  reason?: string;
  slots?: Array<{
    courtName: string;
    startTime: string;
    endTime: string;
  }>;
}

function buildEmailHtml(params: SendReservationEmailParams): {
  subject: string;
  html: string;
  heading: string;
  badge: string;
  intro: string;
  timeRange: string;
  amountStr: string;
} {
  const hasMultipleSlots = Boolean(params.slots && params.slots.length > 1);
  const timeRange = hasMultipleSlots
    ? params
        .slots!.map(
          (s) =>
            `${s.courtName}: ${formatTime12h(s.startTime)} - ${formatTime12h(
              s.endTime
            )}`
        )
        .join(" | ")
    : `${formatTime12h(params.startTime)} - ${formatTime12h(params.endTime)}`;
  const amountStr = formatCurrency(params.totalAmount);

  const badgeMap: Record<
    EmailEventType,
    { subject: string; heading: string; badge: string; color: string; intro: string }
  > = {
    reservation_submitted: {
      subject: `[EZ DINK] Reservation Received — ${params.referenceCode}`,
      heading: "Reservation Received",
      badge: "Pending Verification",
      color: "#D97706",
      intro:
        "Thank you for booking with EZ DINK Pickleball Hub! We have received your reservation and payment screenshot. Our team will verify your payment shortly.",
    },
    payment_confirmed: {
      subject: `[EZ DINK] Booking Confirmed! — ${params.referenceCode}`,
      heading: "Your Court is Confirmed!",
      badge: "Confirmed",
      color: "#15803D",
      intro:
        "Great news! Your payment has been verified and your court reservation is confirmed. See you on the court!",
    },
    payment_rejected: {
      subject: `[EZ DINK] Payment Verification Issue — ${params.referenceCode}`,
      heading: "Payment Could Not Be Verified",
      badge: "Rejected",
      color: "#DC2626",
      intro:
        "We were unable to verify your payment receipt for this reservation. Please review the note below or contact us for assistance.",
    },
    reservation_cancelled: {
      subject: `[EZ DINK] Reservation Cancelled — ${params.referenceCode}`,
      heading: "Reservation Cancelled",
      badge: "Cancelled",
      color: "#6B7280",
      intro:
        "Your court reservation at EZ DINK Pickleball Hub has been cancelled.",
    },
    reservation_rescheduled: {
      subject: `[EZ DINK] Reservation Rescheduled — ${params.referenceCode}`,
      heading: "Reservation Rescheduled",
      badge: "Updated Schedule",
      color: "#1D4ED8",
      intro:
        "Your court reservation has been rescheduled. Please review your updated court date and time below.",
    },
    admin_new_reservation: {
      subject: `[EZ DINK Admin] New Booking ${params.referenceCode} — Needs Verification`,
      heading: "New Reservation & Receipt Uploaded",
      badge: "Action Required",
      color: "#15803D",
      intro: `${params.customerName} submitted a new court reservation and uploaded a payment receipt. Please verify it in the Admin Panel.`,
    },
  };

  const meta = badgeMap[params.eventType];

  const html = `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:0;background-color:#FAF9F5;font-family:Arial,Helvetica,sans-serif;color:#1F2937;">
      <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
        <tr>
          <td align="center">
            <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E5E7EB;">
              <tr>
                <td style="background:#163020;padding:24px 32px;text-align:center;">
                  <div style="font-size:24px;font-weight:800;color:#FFFFFF;letter-spacing:1px;">EZ DINK</div>
                  <div style="font-size:12px;color:#A3E635;letter-spacing:2px;margin-top:4px;">PICKLEBALL HUB</div>
                </td>
              </tr>
              <tr>
                <td style="padding:32px;">
                  <span style="display:inline-block;padding:6px 14px;border-radius:999px;background:${meta.color};color:#FFFFFF;font-size:12px;font-weight:700;text-transform:uppercase;">
                    ${meta.badge}
                  </span>
                  <h1 style="margin:16px 0 8px;font-size:24px;color:#111827;">${meta.heading}</h1>
                  <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4B5563;">
                    Hi ${params.customerName},<br/><br/>
                    ${meta.intro}
                  </p>
                  ${
                    params.reason
                      ? `<div style="margin-bottom:20px;padding:14px 16px;border-radius:10px;background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;font-size:14px;"><strong>Note:</strong> ${params.reason}</div>`
                      : ""
                  }
                  <table width="100%" cellpadding="0" cellspacing="0" style="background:#FAF9F5;border-radius:12px;padding:20px;border:1px solid #E5E7EB;">
                    <tr>
                      <td style="padding:6px 0;color:#6B7280;font-size:14px;">Reference Code</td>
                      <td style="padding:6px 0;text-align:right;font-weight:700;font-size:15px;color:#111827;">${params.referenceCode}</td>
                    </tr>
                    ${
                      hasMultipleSlots
                        ? `
                    <tr>
                      <td style="padding:6px 0;color:#6B7280;font-size:14px;">Date</td>
                      <td style="padding:6px 0;text-align:right;font-weight:600;font-size:14px;">${params.reservationDate}</td>
                    </tr>
                    <tr>
                      <td colspan="2" style="padding:8px 0 4px;color:#6B7280;font-size:14px;">Booked Courts &amp; Time Slots</td>
                    </tr>
                    ${params
                      .slots!.map(
                        (s) => `
                    <tr>
                      <td style="padding:4px 0;color:#111827;font-weight:600;font-size:14px;">${s.courtName}</td>
                      <td style="padding:4px 0;text-align:right;font-weight:600;font-size:14px;">${formatTime12h(s.startTime)} - ${formatTime12h(s.endTime)}</td>
                    </tr>`
                      )
                      .join("")}
                        `
                        : `
                    <tr>
                      <td style="padding:6px 0;color:#6B7280;font-size:14px;">Court</td>
                      <td style="padding:6px 0;text-align:right;font-weight:600;font-size:14px;">${params.courtName}</td>
                    </tr>
                    <tr>
                      <td style="padding:6px 0;color:#6B7280;font-size:14px;">Date</td>
                      <td style="padding:6px 0;text-align:right;font-weight:600;font-size:14px;">${params.reservationDate}</td>
                    </tr>
                    <tr>
                      <td style="padding:6px 0;color:#6B7280;font-size:14px;">Time</td>
                      <td style="padding:6px 0;text-align:right;font-weight:600;font-size:14px;">${timeRange}</td>
                    </tr>`
                    }
                    <tr>
                      <td style="padding:10px 0 0;border-top:1px solid #E5E7EB;color:#111827;font-weight:700;font-size:15px;">Total Amount</td>
                      <td style="padding:10px 0 0;border-top:1px solid #E5E7EB;text-align:right;color:#15803D;font-weight:800;font-size:18px;">${amountStr}</td>
                    </tr>
                  </table>
                  <p style="margin:24px 0 0;font-size:13px;color:#6B7280;text-align:center;">
                    You can check your reservation status anytime on our website using your Reference Code and Email Address.
                  </p>
                </td>
              </tr>
              <tr>
                <td style="background:#F3F4F6;padding:16px 32px;text-align:center;font-size:12px;color:#6B7280;">
                  EZ DINK Pickleball Hub • Let's Play. Let's Dink.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>`;

  return {
    subject: meta.subject,
    html,
    heading: meta.heading,
    badge: meta.badge,
    intro: meta.intro,
    timeRange,
    amountStr,
  };
}

export async function sendReservationEmail(
  params: SendReservationEmailParams
): Promise<{ sent: boolean; provider?: string; error?: string }> {
  const { subject, html, heading, badge, intro, timeRange, amountStr } =
    buildEmailHtml(params);
  const configuredFrom =
    process.env.EMAIL_FROM ||
    "EZ DINK Pickleball Hub <onboarding@resend.dev>";

  const hasEmailJs = Boolean(
    process.env.EMAILJS_SERVICE_ID &&
      process.env.EMAILJS_TEMPLATE_ID &&
      process.env.EMAILJS_PUBLIC_KEY
  );
  const hasResend = Boolean(process.env.RESEND_API_KEY);
  const hasSmtp = Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
  );
  const hasFormSubmit = process.env.FORMSUBMIT_ENABLED === "true";

  // Option A: FormSubmit (https://formsubmit.co AJAX endpoint)
  if (hasFormSubmit) {
    try {
      const targetEmail = params.to.trim().toLowerCase();
      const res = await fetch(
        `https://formsubmit.co/ajax/${encodeURIComponent(targetEmail)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            _subject: subject,
            _template: "table",
            _captcha: "false",
            Status: badge,
            Heading: heading,
            Message: intro,
            "Reference Code": params.referenceCode,
            Customer: params.customerName,
            Court: params.courtName,
            Date: params.reservationDate,
            Time: timeRange,
            "Total Amount": amountStr,
            ...(params.reason ? { Note: params.reason } : {}),
          }),
        }
      );

      const text = await res.text();
      let data: { success?: string | boolean; message?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        // Non-JSON response
      }

      const ok =
        res.ok && (data.success === "true" || data.success === true);

      if (!ok) {
        const errMsg =
          data.message || text || `FormSubmit error (${res.status})`;
        console.error("FormSubmit API error:", res.status, errMsg);
        if (!hasEmailJs && !hasResend && !hasSmtp) {
          return { sent: false, provider: "formsubmit", error: errMsg };
        }
      } else {
        return { sent: true, provider: "formsubmit" };
      }
    } catch (err) {
      console.error("FormSubmit email error:", err);
      if (!hasEmailJs && !hasResend && !hasSmtp) {
        return { sent: false, provider: "formsubmit", error: String(err) };
      }
    }
  }

  // Option B: EmailJS (server-side REST API, no extra packages needed)
  if (hasEmailJs) {
    try {
      const payload: Record<string, unknown> = {
        service_id: process.env.EMAILJS_SERVICE_ID,
        template_id: process.env.EMAILJS_TEMPLATE_ID,
        user_id: process.env.EMAILJS_PUBLIC_KEY,
        template_params: {
          to_email: params.to,
          to_name: params.customerName,
          subject,
          heading,
          badge,
          intro,
          reference_code: params.referenceCode,
          court_name: params.courtName,
          reservation_date: params.reservationDate,
          time_range: timeRange,
          total_amount: amountStr,
          reason: params.reason || "",
          message_html: html,
        },
      };

      if (process.env.EMAILJS_PRIVATE_KEY) {
        payload.accessToken = process.env.EMAILJS_PRIVATE_KEY;
      }

      const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error("EmailJS API error:", res.status, errText);
        if (!hasResend && !hasSmtp) {
          return {
            sent: false,
            provider: "emailjs",
            error: errText || `EmailJS error (${res.status})`,
          };
        }
      } else {
        return { sent: true, provider: "emailjs" };
      }
    } catch (err) {
      console.error("EmailJS email error:", err);
      if (!hasResend && !hasSmtp) {
        return { sent: false, provider: "emailjs", error: String(err) };
      }
    }
  }

  // Option B: Resend
  if (hasResend) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      let { error } = await resend.emails.send({
        from: configuredFrom,
        to: params.to,
        subject,
        html,
      });

      // If custom domain is not verified in Resend, automatically retry with Resend's verified onboarding sender
      if (
        error &&
        configuredFrom !== "EZ DINK Pickleball Hub <onboarding@resend.dev>" &&
        /domain|verify|verified/i.test(error.message || "")
      ) {
        const retry = await resend.emails.send({
          from: "EZ DINK Pickleball Hub <onboarding@resend.dev>",
          to: params.to,
          subject,
          html,
        });
        error = retry.error;
      }

      if (error) {
        console.error("Resend API error:", error);
        // If SMTP is configured as a fallback, continue to Option B instead of failing
        if (
          !(
            process.env.SMTP_HOST &&
            process.env.SMTP_USER &&
            process.env.SMTP_PASS
          )
        ) {
          return { sent: false, provider: "resend", error: error.message };
        }
      } else {
        return { sent: true, provider: "resend" };
      }
    } catch (err) {
      console.error("Resend email error:", err);
      if (
        !(
          process.env.SMTP_HOST &&
          process.env.SMTP_USER &&
          process.env.SMTP_PASS
        )
      ) {
        return { sent: false, provider: "resend", error: String(err) };
      }
    }
  }

  // Option C: SMTP (Nodemailer)
  if (hasSmtp) {
    try {
      const stripQuotes = (v?: string) =>
        (v || "").trim().replace(/^["']|["']$/g, "");
      const smtpHost = stripQuotes(process.env.SMTP_HOST);
      const smtpPort = Number(stripQuotes(process.env.SMTP_PORT) || 587);
      const smtpSecure =
        stripQuotes(process.env.SMTP_SECURE) === "true" || smtpPort === 465;
      const smtpUser = stripQuotes(process.env.SMTP_USER);
      const smtpPass = stripQuotes(process.env.SMTP_PASS);
      const fromHeader = stripQuotes(configuredFrom);

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: fromHeader,
        to: params.to,
        subject,
        html,
      });
      return { sent: true, provider: "smtp" };
    } catch (err) {
      console.error("SMTP email error:", err);
      return { sent: false, provider: "smtp", error: String(err) };
    }
  }

  // Graceful no-op in local dev without email keys
  console.info(
    `[Email Skipped - No Provider Configured] To: ${params.to} | Subject: ${subject}`
  );
  return { sent: false, error: "No email provider configured" };
}
