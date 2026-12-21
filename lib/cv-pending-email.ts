import { SITE_HOME_URL, STRIPE_CV_REVIEW_URL } from "@/lib/cv-review-shared";

export const PENDING_DISCOUNT_CODE = "TASTY20";
const PENDING_EMAIL_SUBJECT = "Your CV fix - one last step";
/** "Kate x" drawn in Kalam, 2x size (111x55), on the card's cream background. Lives in /public. */
export const SIGN_OFF_IMAGE_PATH = "/kate-x.png";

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

/**
 * The Stripe link for this person, used by both versions: the discount code, email pre-filled,
 * and the review id so the payment finds its review.
 * prefilled_promo_code only takes effect when the payment link has promotion codes allowed in Stripe.
 */
export function pendingPaymentUrl(chef: { email: string; reviewId: string }): string {
  const url = new URL(STRIPE_CV_REVIEW_URL);
  url.searchParams.set("prefilled_promo_code", PENDING_DISCOUNT_CODE);
  if (chef.email.trim()) url.searchParams.set("prefilled_email", chef.email.trim());
  if (chef.reviewId) url.searchParams.set("client_reference_id", chef.reviewId);
  return url.toString();
}

type PendingEmail = { subject: string; text: string; html: string; paymentUrl: string };
type PendingChef = { name: string; email: string; reviewId: string };

export type PendingEmailVariant = "A" | "B";
export const PENDING_EMAIL_VARIANTS: PendingEmailVariant[] = ["A", "B"];

export function renderPendingEmailVariant(variant: PendingEmailVariant, chef: PendingChef): PendingEmail {
  return variant === "B" ? renderPendingEmailB(chef) : renderPendingEmail(chef);
}

/**
 * The nudge email for people who chose the paid review but have not paid yet.
 * Same look as the job alert emails. Pure strings, so it works in the browser and on the server.
 */
export function renderPendingEmail(chef: PendingChef): PendingEmail {
  const subject = PENDING_EMAIL_SUBJECT;
  const paymentUrl = pendingPaymentUrl(chef);

  const first = firstName(chef.name);
  const greeting = first ? `Heyy ${first},` : "Heyy,";
  const messageLines = [
    greeting,
    `I saw your CV review is half finished. It\u2019s still saved, and here\u2019s a little treat to finish it: 20% off with code ${PENDING_DISCOUNT_CODE} \u{1F370}`,
  ];
  const noteLines = [...messageLines, "Kate x"];
  const noteHtml = messageLines.map((line) => escapeHtml(line)).join("<br>");
  // The sign-off is a picture drawn in the handwriting font, because Gmail drops custom fonts.
  const signOffUrl = `${SITE_HOME_URL}${SIGN_OFF_IMAGE_PATH}`;

  const validLine = "Valid until Friday";
  const encourage = "You\u2019ve got this, just 1 more step and your CV check is on its way.";
  const buttonLabel = "Complete my review";

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;background:#f7e9bd;padding:14px;border-radius:16px">
      <div style="background:#fdfaf6;color:#211c14;border-radius:12px;padding:24px 22px 22px;line-height:1.5">
        <p style="margin:0 0 10px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#517228;font-weight:700">The Good Sort</p>
        <p style="margin:0 0 4px;color:#211c14;font-family:system-ui,sans-serif;font-size:15px;line-height:1.6">${noteHtml}</p>
        <p style="margin:0 0 20px;line-height:0"><img src="${escapeHtml(signOffUrl)}" alt="Kate x" width="56" height="28" style="display:block;border:0;width:56px;height:28px"></p>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 14px;border:1.5px dashed #517228;border-radius:14px;background:#f8ebd2">
          <tr>
            <td width="100" align="center" valign="middle" style="padding:0;border-right:1.5px dashed #517228;border-radius:12px 0 0 12px">
              <a href="${escapeHtml(paymentUrl)}" style="display:block;padding:16px 6px;text-decoration:none;color:inherit">
              <div style="font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#b7791f;font-weight:600">Treat</div>
              <div style="font-size:32px;line-height:1.1;font-weight:700;color:#211c14">20%</div>
              <div style="font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#211c14;font-weight:600">off</div>
              </a>
            </td>
            <td valign="middle" style="padding:0">
              <a href="${escapeHtml(paymentUrl)}" style="display:block;padding:14px 18px;text-decoration:none;color:inherit">
              <div style="font-size:14px;line-height:1.4;color:#517228"><strong>Need a discount?</strong> Use code ${escapeHtml(PENDING_DISCOUNT_CODE)} at checkout</div>
              <div style="margin:8px 0 8px"><span style="display:inline-block;background:#fdfaf6;border:1.5px solid #517228;color:#517228;border-radius:6px;padding:4px 12px;font-size:16px;font-weight:700;letter-spacing:0.08em;font-family:ui-monospace,Menlo,Consolas,monospace">${escapeHtml(PENDING_DISCOUNT_CODE)}</span></div>
              <div style="font-size:13px;font-weight:700;color:#b7791f">${escapeHtml(validLine)}</div>
              </a>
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
    `Need a discount? Use code ${PENDING_DISCOUNT_CODE} at checkout`,
    "20% off",
    validLine,
    "",
    encourage,
    `${buttonLabel}: ${paymentUrl}`,
  ].join("\n");

  return { subject, text, html, paymentUrl };
}

const B_STEPS = [
  { label: "CV sent", done: true },
  { label: "Info uploaded", done: true },
  {
    label: "Finish your review",
    done: false,
    detail: "Clear notes on your title, experience and photos, as a PDF in your inbox.",
  },
];

/**
 * Version B of the nudge: shorter note, a 3-step checklist, and the discount shown as already applied.
 */
export function renderPendingEmailB(chef: PendingChef): PendingEmail {
  const subject = PENDING_EMAIL_SUBJECT;
  const paymentUrl = pendingPaymentUrl(chef);

  const first = firstName(chef.name);
  const greeting = first ? `Heyy ${first},` : "Heyy,";
  const noteBefore = "if you\u2019re worried employers don\u2019t read your CV, you\u2019re 1 min away from ";
  const noteHighlight = "honest feedback";
  const noteAfter = ".";
  const treatLine = "I\u2019ve also added a 20% off treat :) \u{1F370}";
  const noteParagraphHtml = `${escapeHtml(noteBefore)}<strong style="color:#4082a1">${escapeHtml(noteHighlight)}</strong>${escapeHtml(noteAfter)}<br>${escapeHtml(treatLine)}`;
  // The empty line is the blank line before the sign-off.
  const messageLines = [greeting, `${noteBefore}${noteHighlight}${noteAfter}`, treatLine, ""];
  const signOff = "Kate x";
  const buttonLabel = "Finish Check";
  const appliedLine = "20% DISCOUNT already applied at checkout - until Thursday";

  const tick = (bg: string, content: string) =>
    `<td width="34" valign="top" style="padding:0 10px 0 0"><div style="width:24px;height:24px;border-radius:12px;background:${bg};color:#ffffff;font-size:13px;line-height:24px;text-align:center;font-weight:700">${content}</div></td>`;

  const stepsHtml = B_STEPS.map((step, index) => {
    const icon = step.done ? tick("#517228", "&#10003;") : tick("#6286a7", String(index + 1));
    const label = step.done
      ? `<div style="font-size:15px;line-height:24px;color:#8a7f68;text-decoration:line-through">${escapeHtml(step.label)}</div>`
      : `<div style="font-size:15px;line-height:24px;color:#211c14;font-weight:600">${escapeHtml(step.label)}</div>`;
    const detail = step.detail
      ? `<div style="font-size:14px;line-height:1.45;color:#6b6355;margin-top:2px">${escapeHtml(step.detail)}</div>`
      : "";
    return `<tr>${icon}<td valign="top" style="padding:0 0 10px">${label}${detail}</td></tr>`;
  }).join("");

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;background:#f7e9bd;padding:14px;border-radius:16px">
      <div style="background:#fdfaf6;color:#211c14;border-radius:12px;padding:24px 22px 22px;line-height:1.5">
        <p style="margin:0 0 10px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#517228;font-weight:700">The Good Sort</p>
        <p style="margin:0 0 18px;color:#211c14;font-family:system-ui,sans-serif;font-size:15px;line-height:1.6">${escapeHtml(greeting)}<br>${noteParagraphHtml}<br><br><em>${escapeHtml(signOff)}</em></p>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 8px">${stepsHtml}</table>

        <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:8px auto 20px">
          <tr>
            <td align="center" bgcolor="#d6f06b" style="background:#d6f06b;border:3px solid #22330f;border-radius:999px;box-shadow:6px 6px 0 #22330f">
              <a href="${escapeHtml(paymentUrl)}" style="display:inline-block;background:#d6f06b;color:#22330f;text-decoration:none;font-family:system-ui,sans-serif;font-weight:900;font-size:19px;line-height:24px;white-space:nowrap;padding:15px 30px;border-radius:999px">${escapeHtml(buttonLabel)}&nbsp;&#128640;</a>
            </td>
          </tr>
        </table>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:#ebf3df;border-radius:10px">
          <tr>
            <td align="center" style="padding:10px 12px;font-size:14px;color:#3f5a20">
              <span style="display:inline-block;width:20px;height:20px;border-radius:10px;background:#517228;color:#ffffff;font-size:11px;line-height:20px;text-align:center;font-weight:700;vertical-align:middle;margin-right:6px">&#10003;</span><span style="vertical-align:middle">${escapeHtml(appliedLine)}</span>
            </td>
          </tr>
        </table>
      </div>
    </div>`;

  const text = [
    ...messageLines,
    signOff,
    "",
    ...B_STEPS.map((step, index) =>
      step.done ? `\u2713 ${step.label}` : `${index + 1}. ${step.label}${step.detail ? ` \u2013 ${step.detail}` : ""}`
    ),
    "",
    `${buttonLabel} \u{1F680}: ${paymentUrl}`,
    "",
    appliedLine,
  ].join("\n");

  return { subject, text, html, paymentUrl };
}
