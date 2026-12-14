import { pdfFilenameForChef, SITE_HOME_URL } from "@/lib/cv-review-shared";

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
 * The email that goes with the review PDF. Same look as the job alert emails:
 * cream frame, white card, italic green note, Kate's signature.
 * Pure strings only, so it works in the browser and on the server.
 */
export function renderReviewEmail(chef: { name: string }): {
  subject: string;
  text: string;
  html: string;
  pdfFilename: string;
} {
  const first = firstName(chef.name);
  const pdfFilename = pdfFilenameForChef(chef.name);
  const subject = "Your CV review is here!";

  const noteLines = [
    first ? `Hiya ${first},` : "Hiya,",
    "",
    "I've had a proper look through your CV and put all my thoughts together in a PDF, which you'll find attached.",
    "",
    "There's a lot to love, so most of it is small tweaks to help your work stand out even more!",
    "",
    "Have a read whenever you get a moment, and best of luck for your next adventure!",
    "",
    "Speak soon!",
  ];
  const noteHtml = noteLines.map(escapeHtml).join("<br>");
  const site = escapeHtml(SITE_HOME_URL);

  const signatureHtml = `<div style="margin:28px 0 0;line-height:1.5"><p style="margin:0;font-weight:700;color:#4082a1">Kate</p><p style="margin:6px 0 0;color:#211c14">Writer, The Good Sort</p><p style="margin:16px 0 0;font-style:italic;color:#517228">Finding Culinary jobs in Incredible Places :)</p><p style="margin:10px 0 0;color:#4082a1"><a href="${site}" style="color:#4082a1;text-decoration:none">The Good Sort website</a> <span style="color:#4082a1">·</span> <a href="https://www.instagram.com/the.goodsort/" style="color:#4082a1;text-decoration:none">@the.goodsort</a></p></div>`;

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;background:#f7e9bd;padding:14px;border-radius:16px">
      <div style="background:#fdfaf6;color:#211c14;border-radius:12px;padding:24px 22px 22px;line-height:1.5">
        <p style="margin:0 0 10px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#517228;font-weight:700">The Good Sort</p>
        <h1 style="font-size:24px;line-height:1.2;font-weight:700;margin:0 0 18px">Your CV review</h1>
        <p style="margin:0;font-style:italic;color:#517228">${noteHtml}</p>
        ${signatureHtml}
      </div>
    </div>`;

  const text = [
    "Your CV review",
    "",
    ...noteLines,
    "",
    "Kate",
    "Writer, The Good Sort",
    "Finding Culinary jobs in Incredible Places :)",
    `The Good Sort website ${SITE_HOME_URL}`,
    "@the.goodsort https://www.instagram.com/the.goodsort/",
  ].join("\n");

  return { subject, text, html, pdfFilename };
}
