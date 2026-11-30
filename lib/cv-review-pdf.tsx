import path from "path";
import React from "react";
import {
  Document,
  Font,
  Image,
  Link,
  Page,
  renderToBuffer,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import type { RatingValue, ReviewNotesDoc } from "@/lib/cv-review-shared";

let fontsRegistered = false;

function ensurePdfFonts() {
  if (fontsRegistered) return;
  fontsRegistered = true;
  const fontsDir = path.join(process.cwd(), "public", "fonts");
  Font.register({
    family: "Bricolage Grotesque",
    fonts: [
      { src: path.join(fontsDir, "bricolage-400.woff"), fontWeight: 400 },
      { src: path.join(fontsDir, "bricolage-600.woff"), fontWeight: 600 },
      { src: path.join(fontsDir, "bricolage-700.woff"), fontWeight: 700 },
      { src: path.join(fontsDir, "bricolage-800.woff"), fontWeight: 800 },
    ],
  });
  Font.registerHyphenationCallback((word) => [word]);
}

const BRAND = {
  page: "#FAF4E4",
  card: "#FDFAF6",
  ink: "#211C14",
  body: "#2F2A22",
  muted: "#8A7F68",
  faint: "#C4B89A",
  line: "#E4D7B4",
  green: "#517228",
  green2: "#63912F",
  greenSoft: "#E8EFDB",
  blue: "#4082A1",
  amber: "#B7791F",
  amberSoft: "#F8EBD2",
  red: "#A6452F",
  redSoft: "#F5E1DA",
} as const;

const styles = StyleSheet.create({
  page: {
    backgroundColor: BRAND.page,
    color: BRAND.ink,
    fontFamily: "Bricolage Grotesque",
    fontSize: 10.5,
    lineHeight: 1.45,
    paddingTop: 28,
    paddingBottom: 28,
    paddingHorizontal: 30,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottomWidth: 1.2,
    borderBottomColor: BRAND.line,
    paddingBottom: 12,
    marginBottom: 16,
  },
  logo: {
    width: 68,
  },
  headerDate: {
    fontSize: 9.5,
    color: BRAND.muted,
    fontWeight: 600,
    marginTop: 4,
  },
  verdictRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  ringOuter: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 5,
    borderColor: BRAND.green2,
    backgroundColor: BRAND.card,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 16,
    paddingHorizontal: 4,
  },
  ringText: {
    fontSize: 9.5,
    fontWeight: 800,
    color: BRAND.green,
    textAlign: "center",
    lineHeight: 1.15,
  },
  verdictCopy: {
    flex: 1,
  },
  headline: {
    fontSize: 19,
    fontWeight: 700,
    color: BRAND.ink,
    marginBottom: 4,
  },
  quote: {
    fontSize: 12.5,
    fontWeight: 600,
    color: BRAND.ink,
    lineHeight: 1.38,
    marginBottom: 4,
  },
  signoff: {
    fontSize: 10,
    color: BRAND.muted,
    fontWeight: 600,
  },
  twoCol: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  colCard: {
    flex: 1,
    backgroundColor: BRAND.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BRAND.line,
    padding: 15,
  },
  fullCard: {
    backgroundColor: BRAND.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BRAND.line,
    padding: 15,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: 700,
    color: BRAND.ink,
    marginBottom: 8,
  },
  cvRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6.5,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.page,
  },
  cvRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  cvPointText: {
    flex: 1,
    fontSize: 10,
    color: BRAND.body,
    paddingRight: 8,
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    fontSize: 8.5,
    fontWeight: 700,
  },
  igLead: {
    fontSize: 10,
    color: BRAND.body,
    marginBottom: 8,
  },
  pinRow: {
    flexDirection: "row",
    gap: 5,
    marginBottom: 8,
  },
  pinImage: {
    width: 68,
    height: 68,
    borderRadius: 6,
    objectFit: "cover",
  },
  igBio: {
    fontSize: 9.5,
    color: BRAND.muted,
  },
  jobItem: {
    marginBottom: 9,
  },
  jobItemLast: {
    marginBottom: 0,
  },
  jobRole: {
    fontSize: 11,
    fontWeight: 700,
    color: BRAND.ink,
  },
  jobMeta: {
    fontSize: 9.5,
    fontWeight: 600,
    color: BRAND.muted,
    marginTop: 1,
  },
  jobUrl: {
    fontSize: 9,
    color: BRAND.blue,
    textDecoration: "none",
    marginTop: 1.5,
  },
  closingCard: {
    backgroundColor: BRAND.green,
    borderRadius: 16,
    padding: 15,
  },
  closingTitle: {
    fontSize: 13.5,
    fontWeight: 700,
    color: "#FFFFFF",
    marginBottom: 3,
  },
  closingBody: {
    fontSize: 10.5,
    color: BRAND.greenSoft,
  },
});

function ratingPillColors(rating: RatingValue): { bg: string; fg: string; label: string } {
  if (rating === "ready") {
    return { bg: BRAND.greenSoft, fg: BRAND.green, label: "Ready" };
  }
  if (rating === "nearly") {
    return { bg: BRAND.amberSoft, fg: BRAND.amber, label: "Nearly" };
  }
  return { bg: BRAND.redSoft, fg: BRAND.red, label: "Fix this" };
}

export type PinnedImageForPdf = {
  id: string;
  type: string;
  bytes: Buffer;
};

export async function renderChefReviewPdf({
  doc,
  dateLabel,
  pinnedImages,
}: {
  doc: ReviewNotesDoc;
  dateLabel: string;
  pinnedImages: PinnedImageForPdf[];
}): Promise<Buffer> {
  ensurePdfFonts();
  const logoPath = path.join(process.cwd(), "public", "logo.png");

  const embeddablePins = pinnedImages
    .filter((img) => img.type === "image/jpeg" || img.type === "image/png")
    .slice(0, 3)
    .map((img) => ({
      id: img.id,
      dataUri: `data:${img.type};base64,${img.bytes.toString("base64")}`,
    }));

  const element = (
    <Document title={doc.headline} author="The Good Sort">
      <Page size="A4" style={styles.page}>
        {/* Header with logo top-left */}
        <View style={styles.header}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={logoPath} style={styles.logo} />
          <Text style={styles.headerDate}>CV review &middot; {dateLabel}</Text>
        </View>

        {/* Verdict */}
        <View style={styles.verdictRow}>
          <View style={styles.ringOuter}>
            <Text style={styles.ringText}>{doc.ringLabel}</Text>
          </View>
          <View style={styles.verdictCopy}>
            <Text style={styles.headline}>{doc.headline}</Text>
            {Boolean(doc.quote.trim()) && <Text style={styles.quote}>{doc.quote}</Text>}
            {Boolean(doc.signoff.trim()) && <Text style={styles.signoff}>{doc.signoff}</Text>}
          </View>
        </View>

        {/* Side-by-side CV + Instagram cards */}
        <View style={styles.twoCol}>
          <View style={styles.colCard}>
            <Text style={styles.cardTitle}>Your CV</Text>
            {doc.cvPoints.map((pt, index) => {
              const pill = ratingPillColors(pt.rating);
              const isLast = index === doc.cvPoints.length - 1;
              return (
                <View
                  key={index}
                  style={isLast ? [styles.cvRow, styles.cvRowLast] : styles.cvRow}
                >
                  <Text style={styles.cvPointText}>{pt.text}</Text>
                  <Text
                    style={[
                      styles.pill,
                      { backgroundColor: pill.bg, color: pill.fg },
                    ]}
                  >
                    {pill.label}
                  </Text>
                </View>
              );
            })}
          </View>

          <View style={styles.colCard}>
            <Text style={styles.cardTitle}>Your Instagram</Text>
            {Boolean(doc.igLead.trim()) && <Text style={styles.igLead}>{doc.igLead}</Text>}
            {embeddablePins.length > 0 && (
              <View style={styles.pinRow}>
                {embeddablePins.map((pin) => (
                  // eslint-disable-next-line jsx-a11y/alt-text
                  <Image key={pin.id} src={pin.dataUri} style={styles.pinImage} />
                ))}
              </View>
            )}
            {Boolean(doc.igBioNote.trim()) && <Text style={styles.igBio}>{doc.igBioNote}</Text>}
          </View>
        </View>

        {/* Matched jobs */}
        {doc.matchedJobs.length > 0 && (
          <View style={styles.fullCard}>
            <Text style={styles.cardTitle}>Jobs that fit you right now</Text>
            {doc.matchedJobs.map((job, idx) => {
              const isLast = idx === doc.matchedJobs.length - 1;
              return (
                <View
                  key={`${job.id}-${idx}`}
                  style={isLast ? [styles.jobItem, styles.jobItemLast] : styles.jobItem}
                >
                  <Text style={styles.jobRole}>{job.role}</Text>
                  <Text style={styles.jobMeta}>
                    {[job.venue, job.location].filter(Boolean).join(" · ")}
                  </Text>
                  {Boolean(job.url.trim()) && (
                    <Link src={job.url} style={styles.jobUrl}>
                      {job.url}
                    </Link>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* Closing green card */}
        <View style={styles.closingCard}>
          <Text style={styles.closingTitle}>{doc.closingHeading}</Text>
          <Text style={styles.closingBody}>{doc.closingBody}</Text>
        </View>
      </Page>
    </Document>
  );

  return renderToBuffer(element);
}
