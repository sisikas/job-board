import { STRIPE_CV_REVIEW_URL } from "@/lib/cv-review-shared";

export const PENDING_DISCOUNT_CODE = "TASTY20";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || "";
}

/** The Stripe link for this person: email pre-filled, and the review id so the payment finds its review. */
export function pendingPaymentUrl(chef: { email: string; reviewId: string }): string {
  const url = new URL(STRIPE_CV_REVIEW_URL);
  if (chef.email.trim()) url.searchParams.set("prefilled_email", chef.email.trim());
  if (chef.reviewId) url.searchParams.set("client_reference_id", chef.reviewId);
  return url.toString();
}

/**
 * The nudge email for people who chose the £25 review but have not paid yet.
 * Same look as the job alert emails. Pure strings, so it works in the browser and on the server.
 */
export function renderPendingEmail(chef: { name: string; email: string; reviewId: string }): {
  subject: string;
  text: string;
  html: string;
  paymentUrl: string;
} {
  const first = firstName(chef.name);
  const subject = "Your CV check is waiting for you";
  const paymentUrl = pendingPaymentUrl(chef);

  const greeting = first ? `Heyy ${first},` : "Heyy,";
  const noteLines = [
    greeting,
    "I saw that ur application for a CV review is half finished.",
    "It\u2019s still saved, so you can finish it in a minute.",
    "Let\u2019s get you a CV that opens doors \u{1F60F}!!",
    "Kate x",
  ];
  const noteHtml = noteLines
    .map((line) => escapeHtml(line).replace("\u{1F60F}", "&#128527;"))
    .join("<br>");

  const validLine = "Valid until Friday";
  const encourage = "You\u2019ve got this, just 1 more step and your CV check is on its way.";
  const buttonLabel = "Complete my review";

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;background:#f7e9bd;padding:14px;border-radius:16px">
      <div style="background:#fdfaf6;color:#211c14;border-radius:12px;padding:24px 22px 22px;line-height:1.5">
        <p style="margin:0 0 10px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#517228;font-weight:700">The Good Sort</p>
        <p style="margin:0 0 20px;color:#211c14;font-family:'Kalam','Bradley Hand','Segoe Print',cursive;font-size:19px;line-height:1.55">${noteHtml}</p>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 14px;border:1px dashed #b7791f;border-radius:12px;background:#f8ebd2">
          <tr>
            <td width="96" align="center" valign="middle" style="padding:14px 6px;border-right:1px dashed #b7791f">
              <div style="font-size:10px;letter-spacing:0.14em;text-transform:uppercase;color:#b7791f;font-weight:500">Treat</div>
              <div style="font-size:26px;line-height:1.1;font-weight:600;color:#211c14">20%</div>
              <div style="font-size:10px;letter-spacing:0.14em;text-transform:uppercase;color:#211c14;font-weight:500">off</div>
            </td>
            <td valign="middle" style="padding:12px 16px">
              <div style="font-size:14px;color:#211c14">Need a discount?</div>
              <div style="margin:6px 0 6px"><span style="display:inline-block;background:#fdfaf6;border:1px solid #517228;color:#517228;border-radius:5px;padding:3px 10px;font-size:15px;font-weight:600;letter-spacing:0.06em;font-family:ui-monospace,Menlo,Consolas,monospace">${escapeHtml(PENDING_DISCOUNT_CODE)}</span></div>
              <div style="font-size:13px;font-weight:700;color:#b7791f">${escapeHtml(validLine)}</div>
            </td>
          </tr>
        </table>

        <div style="background:#517228;border-radius:14px;padding:22px 20px 24px;text-align:center">
          <p style="margin:0 0 18px;color:#ffffff;font-size:15px;line-height:1.45;font-style:italic">${escapeHtml(encourage)}</p>
          <a href="${escapeHtml(paymentUrl)}" style="display:inline-block;background:#fdfaf6;color:#517228;text-decoration:none;font-weight:700;font-size:15px;padding:12px 26px;border-radius:999px">${escapeHtml(buttonLabel)}</a>
        </div>
      </div>
    </div>`;

  const text = [
    ...noteLines,
    "",
    "Need a discount?",
    `Code ${PENDING_DISCOUNT_CODE} for 20% off`,
    validLine,
    "",
    encourage,
    `${buttonLabel}: ${paymentUrl}`,
  ].join("\n");

  return { subject, text, html, paymentUrl };
}
