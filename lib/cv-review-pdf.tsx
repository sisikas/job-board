import path from "path";
import React from "react";
import {
  Circle,
  Document,
  Font,
  Image,
  Link,
  Page,
  Path,
  renderToBuffer,
  StyleSheet,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { existsSync } from "fs";
import { looksLikeNoteHtml, parseNoteHtml, type NoteHtmlNode } from "@/lib/cv-note-html";
import {
  parseNoteBlocks,
  parseNoteInline,
  RUBRIC_LABELS,
  verdictRingFill,
  type BioRatingValue,
  type RatingValue,
  type ReviewNotesDoc,
} from "@/lib/cv-review-shared";

let fontsRegistered = false;

function ensurePdfFonts() {
  if (fontsRegistered) return;
  fontsRegistered = true;
  const fontsDir = path.join(process.cwd(), "public", "fonts");
  const arialItalic = "/System/Library/Fonts/Supplemental/Arial Italic.ttf";
  const georgiaItalicFallback = "/System/Library/Fonts/Supplemental/Georgia Italic.ttf";
  const sansItalic = existsSync(arialItalic)
    ? arialItalic
    : existsSync(georgiaItalicFallback)
      ? georgiaItalicFallback
      : path.join(fontsDir, "bricolage-400.woff");
  Font.register({
    family: "Bricolage Grotesque",
    fonts: [
      { src: path.join(fontsDir, "bricolage-400.woff"), fontWeight: 400 },
      { src: path.join(fontsDir, "bricolage-600.woff"), fontWeight: 600 },
      { src: path.join(fontsDir, "bricolage-700.woff"), fontWeight: 700 },
      { src: path.join(fontsDir, "bricolage-800.woff"), fontWeight: 800 },
      { src: sansItalic, fontWeight: 400, fontStyle: "italic" },
      { src: sansItalic, fontWeight: 700, fontStyle: "italic" },
    ],
  });
  Font.registerHyphenationCallback((word) => [word]);

  const georgia = "/System/Library/Fonts/Supplemental/Georgia.ttf";
  const georgiaBold = "/System/Library/Fonts/Supplemental/Georgia Bold.ttf";
  const georgiaItalic = "/System/Library/Fonts/Supplemental/Georgia Italic.ttf";
  if (existsSync(georgia)) {
    Font.register({
      family: "Georgia",
      fonts: [
        { src: georgia, fontWeight: 400 },
        { src: existsSync(georgiaBold) ? georgiaBold : georgia, fontWeight: 700 },
        { src: existsSync(georgiaItalic) ? georgiaItalic : georgia, fontWeight: 400, fontStyle: "italic" },
      ],
    });
  }

  const courier = "/System/Library/Fonts/Supplemental/Courier New.ttf";
  const courierBold = "/System/Library/Fonts/Supplemental/Courier New Bold.ttf";
  const courierItalic = "/System/Library/Fonts/Supplemental/Courier New Italic.ttf";
  if (existsSync(courier)) {
    Font.register({
      family: "Courier New",
      fonts: [
        { src: courier, fontWeight: 400 },
        { src: existsSync(courierBold) ? courierBold : courier, fontWeight: 700 },
        { src: existsSync(courierItalic) ? courierItalic : courier, fontWeight: 400, fontStyle: "italic" },
      ],
    });
  }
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
  track: "#F6E9BE",
  amber: "#B7791F",
  amberSoft: "#F8EBD2",
  red: "#A6452F",
  redSoft: "#F5E1DA",
} as const;

const RING_SIZE = 66;
/** Same ring-to-size ratio as the notes sheet's 84px ring with a 66px centre. */
const RING_STROKE = 7;

/** SVG path for the green part of the verdict ring: clockwise from the top, like the sheet's conic-gradient. */
function verdictRingArc(fill: number): string {
  const c = RING_SIZE / 2;
  const r = (RING_SIZE - RING_STROKE) / 2;
  const angle = fill * 2 * Math.PI;
  const x = c + r * Math.sin(angle);
  const y = c - r * Math.cos(angle);
  const largeArc = fill > 0.5 ? 1 : 0;
  return `M ${c} ${c - r} A ${r} ${r} 0 ${largeArc} 1 ${x.toFixed(3)} ${y.toFixed(3)}`;
}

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
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 16,
    paddingHorizontal: RING_STROKE + 1,
  },
  ringSvg: {
    position: "absolute",
    top: 0,
    left: 0,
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
  note: {
    marginBottom: 12,
  },
  noteHeading: {
    fontSize: 10.5,
    fontWeight: 700,
    color: BRAND.ink,
    marginTop: 6,
    marginBottom: 3,
  },
  noteText: {
    fontSize: 9.5,
    color: BRAND.body,
    lineHeight: 1.45,
    marginBottom: 3,
  },
  bulletRow: {
    flexDirection: "row",
    marginBottom: 3,
    paddingLeft: 2,
  },
  bulletDot: {
    width: 10,
    fontSize: 9.5,
    color: BRAND.green2,
    fontWeight: 700,
  },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    color: BRAND.body,
    lineHeight: 1.45,
  },
  ratings: {
    marginBottom: 12,
  },
  ratingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 5,
  },
  ratingLabel: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: 700,
    color: BRAND.ink,
    paddingRight: 10,
  },
  track: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND.track,
    borderRadius: 999,
    padding: 2.5,
  },
  segment: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 999,
    fontSize: 8.5,
    fontWeight: 700,
    color: BRAND.muted,
  },
  igLead: {
    fontSize: 9.5,
    color: BRAND.body,
    lineHeight: 1.45,
  },
  igBio: {
    fontSize: 9.5,
    color: BRAND.body,
    lineHeight: 1.45,
    marginTop: 4,
  },
  pinRow: {
    flexDirection: "row",
    gap: 5,
    marginTop: 8,
  },
  pinImage: {
    width: 68,
    height: 68,
    borderRadius: 6,
    objectFit: "cover",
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
  luckRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 18,
  },
  luckText: {
    fontSize: 17,
    fontWeight: 700,
    color: BRAND.green,
    marginRight: 5,
  },
  luckEmoji: {
    width: 19,
    height: 19,
    marginHorizontal: 1,
  },
  closingCta: {
    alignSelf: "flex-start",
    marginTop: 10,
    backgroundColor: "#FFFFFF",
    color: BRAND.green,
    fontSize: 10.5,
    fontWeight: 700,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    textDecoration: "none",
  },
  closingBody: {
    fontSize: 10.5,
    color: BRAND.greenSoft,
  },
});

const RATING_SEGMENTS: { id: RatingValue; label: string; bg: string }[] = [
  { id: "ready", label: "Great", bg: BRAND.green2 },
  { id: "nearly", label: "Nearly", bg: BRAND.amber },
  { id: "needs_work", label: "Needs work", bg: BRAND.red },
];

const BIO_RATING_SEGMENTS: { id: BioRatingValue; label: string; bg: string }[] = [
  ...RATING_SEGMENTS,
  { id: "not_applicable", label: "Not applicable", bg: BRAND.muted },
];

function ratingSegmentsFor(label: string) {
  return label === RUBRIC_LABELS.ratingBio ? BIO_RATING_SEGMENTS : RATING_SEGMENTS;
}

function PdfNoteInline({ text }: { text: string }) {
  return (
    <>
      {parseNoteInline(text).map((part, index) => (
        <Text key={index} style={part.bold ? { fontWeight: 700 } : undefined}>
          {part.text}
        </Text>
      ))}
    </>
  );
}

type PdfTextStyle = {
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  fontWeight?: number;
  fontStyle?: "italic" | "normal";
  textDecoration?: "underline" | "none";
  textAlign?: "left" | "center" | "right" | "justify";
};

function pdfFontFamily(family?: string): string {
  const value = (family || "").toLowerCase();
  if (value.includes("georgia") || (value.includes("serif") && !value.includes("sans"))) return "Georgia";
  if (value.includes("courier") || value.includes("mono")) return "Courier New";
  return "Bricolage Grotesque";
}

function mergePdfStyle(base: PdfTextStyle, extra: Record<string, string>): PdfTextStyle {
  const next = { ...base };
  if (extra["font-family"]) next.fontFamily = pdfFontFamily(extra["font-family"]);
  if (extra["font-size"]) next.fontSize = Number.parseFloat(extra["font-size"]) * 0.72;
  if (extra.color) next.color = extra.color;
  if (extra["font-weight"] === "bold" || extra["font-weight"] === "700") next.fontWeight = 700;
  if (extra["font-style"] === "italic") next.fontStyle = "italic";
  if (extra["text-decoration"] === "underline") next.textDecoration = "underline";
  if (
    extra["text-align"] === "left" ||
    extra["text-align"] === "center" ||
    extra["text-align"] === "right" ||
    extra["text-align"] === "justify"
  ) {
    next.textAlign = extra["text-align"];
  }
  return next;
}

function PdfHtmlInline({
  nodes,
  style,
}: {
  nodes: NoteHtmlNode[];
  style: PdfTextStyle;
}) {
  return (
    <>
      {nodes.map((node, index) => {
        if (node.type === "text") {
          return (
            <Text key={index} style={style}>
              {node.text}
            </Text>
          );
        }
        if (node.tag === "br") return <Text key={index}>{"\n"}</Text>;
        const childStyle = mergePdfStyle(style, {
          ...node.style,
          ...(node.tag === "strong" || node.tag === "b" ? { "font-weight": "700" } : {}),
          ...(node.tag === "em" || node.tag === "i" ? { "font-style": "italic" } : {}),
          ...(node.tag === "u" ? { "text-decoration": "underline" } : {}),
        });
        return <PdfHtmlInline key={index} nodes={node.children} style={childStyle} />;
      })}
    </>
  );
}

function pdfIndent(style: Record<string, string>): number {
  const raw = style["margin-left"] || style["padding-left"] || "0";
  return Math.max(0, Number.parseFloat(raw) * 0.72 || 0);
}

function PdfHtmlNodes({
  nodes,
  style,
  indent = 0,
}: {
  nodes: NoteHtmlNode[];
  style: PdfTextStyle;
  indent?: number;
}) {
  return (
    <>
      {nodes.map((node, index) => {
        if (node.type === "text") {
          if (!node.text.trim()) return null;
          return (
            <Text key={index} style={[styles.noteText, style, { marginLeft: indent }]}>
              {node.text}
            </Text>
          );
        }
        const nextStyle = mergePdfStyle(style, node.style);
        const nextIndent = indent + pdfIndent(node.style);
        if (node.tag === "ul" || node.tag === "ol") {
          let item = 0;
          return (
            <View key={index} style={{ marginLeft: nextIndent }}>
              {node.children.map((child, childIndex) => {
                if (child.type !== "el" || child.tag !== "li") {
                  return <PdfHtmlNodes key={childIndex} nodes={[child]} style={nextStyle} />;
                }
                item += 1;
                return (
                  <View key={childIndex} style={styles.bulletRow} wrap={false}>
                    <Text style={styles.bulletDot}>{node.tag === "ol" ? `${item}.` : "•"}</Text>
                    <Text style={[styles.bulletText, nextStyle]}>
                      <PdfHtmlInline nodes={child.children} style={nextStyle} />
                    </Text>
                  </View>
                );
              })}
            </View>
          );
        }
        if (node.tag === "blockquote") {
          return (
            <View
              key={index}
              style={{
                marginLeft: nextIndent + 8,
                marginBottom: 4,
                paddingLeft: 8,
                borderLeftWidth: 1.5,
                borderLeftColor: BRAND.faint,
              }}
            >
              <PdfHtmlNodes nodes={node.children} style={nextStyle} />
            </View>
          );
        }
        if (node.tag === "br") {
          return <Text key={index}> </Text>;
        }
        if (node.tag === "p" || node.tag === "div" || node.tag === "li") {
          return (
            <Text
              key={index}
              style={[styles.noteText, nextStyle, { marginLeft: nextIndent, textAlign: nextStyle.textAlign }]}
            >
              <PdfHtmlInline nodes={node.children} style={nextStyle} />
            </Text>
          );
        }
        return (
          <Text key={index} style={[styles.noteText, nextStyle, { marginLeft: nextIndent }]}>
            <PdfHtmlInline nodes={node.children} style={nextStyle} />
          </Text>
        );
      })}
    </>
  );
}

function PdfNoteBlocks({ raw }: { raw: string }) {
  if (looksLikeNoteHtml(raw)) {
    const nodes = parseNoteHtml(raw);
    if (nodes.length === 0) return null;
    return (
      <View>
        <PdfHtmlNodes
          nodes={nodes}
          style={{ fontFamily: "Bricolage Grotesque", fontSize: 9.5, color: BRAND.body }}
        />
      </View>
    );
  }

  const blocks = parseNoteBlocks(raw);
  if (blocks.length === 0) return null;
  return (
    <View>
      {blocks.map((block, index) =>
        block.type === "bullet" ? (
          <View key={index} style={styles.bulletRow} wrap={false}>
            <Text style={styles.bulletDot}>&bull;</Text>
            <Text style={styles.bulletText}>
              <PdfNoteInline text={block.text} />
            </Text>
          </View>
        ) : block.type === "heading" ? (
          <Text key={index} style={styles.noteHeading}>
            <PdfNoteInline text={block.text} />
          </Text>
        ) : (
          <Text key={index} style={styles.noteText}>
            <PdfNoteInline text={block.text} />
          </Text>
        )
      )}
    </View>
  );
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
  const fingersPath = path.join(process.cwd(), "public", "emoji", "crossed-fingers.png");

  const hasQuote = Boolean(doc.quote.trim());
  const ringFill = verdictRingFill(doc.ringLabel);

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
            <Svg width={RING_SIZE} height={RING_SIZE} style={styles.ringSvg}>
              <Circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={(RING_SIZE - RING_STROKE) / 2}
                fill={BRAND.card}
                stroke={ringFill >= 1 ? BRAND.green2 : BRAND.line}
                strokeWidth={RING_STROKE}
              />
              {ringFill > 0 && ringFill < 1 && (
                <Path
                  d={verdictRingArc(ringFill)}
                  fill="none"
                  stroke={BRAND.green2}
                  strokeWidth={RING_STROKE}
                />
              )}
            </Svg>
            <Text style={styles.ringText}>{doc.ringLabel}</Text>
          </View>
          <View style={styles.verdictCopy}>
            <Text style={styles.headline}>{doc.headline}</Text>
          </View>
        </View>

        {/* Ratings: one line each, same look as the review desk */}
        <View style={styles.ratings}>
          {doc.cvPoints.map((pt, index) => (
            <View key={index} style={styles.ratingRow} wrap={false}>
              <Text style={styles.ratingLabel}>{pt.text}</Text>
              <View style={styles.track}>
                {ratingSegmentsFor(pt.text).map((segment) => {
                  const active = pt.rating === segment.id;
                  return (
                    <Text
                      key={segment.id}
                      style={
                        active
                          ? [styles.segment, { backgroundColor: segment.bg, color: "#FFFFFF" }]
                          : styles.segment
                      }
                    >
                      {segment.label}
                    </Text>
                  );
                })}
              </View>
            </View>
          ))}
        </View>

        {hasQuote && (
          <View style={styles.note}>
            <PdfNoteBlocks raw={doc.quote} />
          </View>
        )}

        {(Boolean(doc.igLead.trim()) ||
          Boolean(doc.igBioNote.trim()) ||
          embeddablePins.length > 0) && (
        <View style={styles.ratings}>
          {Boolean(doc.igLead.trim()) && <PdfNoteBlocks raw={doc.igLead} />}
          {embeddablePins.length > 0 && (
            <View style={styles.pinRow}>
              {embeddablePins.map((pin) => (
                // eslint-disable-next-line jsx-a11y/alt-text
                <Image key={pin.id} src={pin.dataUri} style={styles.pinImage} />
              ))}
            </View>
          )}
          {Boolean(doc.igBioNote.trim()) && <PdfNoteBlocks raw={doc.igBioNote} />}
        </View>
        )}

        {/* Closing green card */}
        <View style={styles.closingCard} wrap={false}>
          <Text style={styles.closingTitle}>{doc.closingHeading}</Text>
          <Text style={styles.closingBody}>{doc.closingBody}</Text>
          {Boolean(doc.closingCtaUrl.trim()) && (
            <Link src={doc.closingCtaUrl} style={styles.closingCta}>
              {doc.closingCtaLabel}
            </Link>
          )}
        </View>

        {/* Good luck line, centred under the green card */}
        <View style={styles.luckRow} wrap={false}>
          <Text style={styles.luckText}>Wishing you all the luck!!</Text>
          {[0, 1, 2].map((n) => (
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image key={n} src={fingersPath} style={styles.luckEmoji} />
          ))}
        </View>
      </Page>
    </Document>
  );

  return renderToBuffer(element);
}
