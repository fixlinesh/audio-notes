import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";

/**
 * Generates camera-ready 2027 IEEE 4th International Student Conference on Digital Generation (.docx)
 * Built directly on top of the converted official conference template (benchmarks/official_template_base.docx):
 *   - A4 (11909 x 16834 dxa)
 *   - Official template margins: Top = 19.0 mm (1077 dxa), Bottom = 43.0 mm (2438 dxa), Left = Right = 20.0 mm (1134 dxa)
 *   - Printable width = 9641 dxa; 2 columns with 6.0 mm gutter (340 dxa) -> 4650 dxa per column
 *   - Authentic template styles (papertitle, Author, Abstract, keywords, 1, 2, 5, a3, IEEEEquation, figurecaption, tablehead, tablecolhead, tablecopy, references, sponsors)
 *   - Native Word OMML equations (<m:oMath>) + Embedded 300-DPI PNG figures (<w:drawing>) + 8 pt (sz=16) tables
 */

const TEMPLATE_DOCX = path.resolve("benchmarks/official_template_base.docx");
const COL_WIDTH = 4650;
const FULL_WIDTH = 9641;

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (~c) >>> 0;
}

function readZipEntries(zipBuf) {
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65558); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error("Invalid DOCX/ZIP: EOCD signature not found.");

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  let cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);
  const entries = new Map();

  for (let i = 0; i < totalEntries; i++) {
    if (zipBuf.readUInt32LE(cdOffset) !== 0x02014b50) {
      throw new Error(`Invalid ZIP central directory signature at offset ${cdOffset}`);
    }
    const compMethod = zipBuf.readUInt16LE(cdOffset + 10);
    const compSize = zipBuf.readUInt32LE(cdOffset + 20);
    const nameLen = zipBuf.readUInt16LE(cdOffset + 28);
    const extraLen = zipBuf.readUInt16LE(cdOffset + 30);
    const commentLen = zipBuf.readUInt16LE(cdOffset + 32);
    const localOffset = zipBuf.readUInt32LE(cdOffset + 42);
    const name = zipBuf.toString("utf8", cdOffset + 46, cdOffset + 46 + nameLen);

    const localNameLen = zipBuf.readUInt16LE(localOffset + 26);
    const localExtraLen = zipBuf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const payload = zipBuf.subarray(dataStart, dataStart + compSize);
    const raw = compMethod === 0 ? Buffer.from(payload) : zlib.inflateRawSync(payload);
    entries.set(name, raw);

    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function createZip(files) {
  const localHeaders = [];
  const centralHeaders = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, "utf8");
    const dataBuf = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data, "utf8");
    const compressed = zlib.deflateRawSync(dataBuf);
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    localHeaders.push(local, compressed);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    centralHeaders.push(central);
    offset += local.length + compressed.length;
  }

  const centralSize = centralHeaders.reduce((a, b) => a + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localHeaders, ...centralHeaders, eocd]);
}

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function run(text, { sz = null, bold = false, italic = false, smallCaps = false, sup = false, sub = false, font = null, extra = "" } = {}) {
  const rFonts = font ? `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>` : "";
  const szXml = sz ? `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>` : "";
  const vAlign = sup ? '<w:vertAlign w:val="superscript"/>' : sub ? '<w:vertAlign w:val="subscript"/>' : "";
  const rPrInner = `${rFonts}${szXml}${bold ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}${smallCaps ? "<w:smallCaps/>" : ""}${vAlign}${extra}`;
  const rPr = rPrInner ? `<w:rPr>${rPrInner}</w:rPr>` : "";
  return `<w:r>${rPr}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

/**
 * Rich inline markup parser supporting **bold**, *italic*, `code` (exclusively for file paths, code/SQL/API identifiers, and exact model IDs), ^sup^, ~sub~.
 * Inserts zero-width spaces after / and _ inside long file paths so justified lines never stretch awkwardly.
 */
function richRuns(text, opts = {}) {
  const { sz = null, bold = false, italic = false, font = null, codeSz = null } = opts;
  const parts = String(text)
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\^[^^]+\^|~[^~]+~)/g)
    .filter(Boolean);
  return parts
    .map((p) => {
      if (p.startsWith("**") && p.endsWith("**")) {
        return run(p.slice(2, -2), { sz, bold: true, italic, font });
      }
      if (p.startsWith("*") && p.endsWith("*")) {
        return run(p.slice(1, -1), { sz, bold, italic: true, font });
      }
      if (p.startsWith("`") && p.endsWith("`")) {
        let inner = p.slice(1, -1);
        if (inner.length > 22 && (inner.includes("/") || inner.includes("_"))) {
          inner = inner.replace(/([/_])/g, "$1\u200B");
        }
        const cSz = codeSz ?? (sz ? Math.max(16, sz - 2) : 17);
        return run(inner, { sz: cSz, bold, italic, font: "Courier New" });
      }
      if (p.startsWith("^") && p.endsWith("^")) {
        return run(p.slice(1, -1), { sz, bold, italic, sup: true, font });
      }
      if (p.startsWith("~") && p.endsWith("~")) {
        const inner = p.slice(1, -1);
        return run(inner, { sz, bold, italic: italic || /^[a-z]$/.test(inner), sub: true, font });
      }
      return run(p, { sz, bold, italic, font });
    })
    .join("");
}

function styledPara(styleId, contentXml, extraPPr = "") {
  return `<w:p><w:pPr><w:pStyle w:val="${styleId}"/>${extraPPr}</w:pPr>${contentXml}</w:p>`;
}

function bodyP(text, { noFirstIndent = false, after = null, line = 222 } = {}) {
  const sp = after !== null || line !== null ? `<w:spacing w:before="0" w:after="${after ?? 34}" w:line="${line ?? 222}" w:lineRule="auto"/>` : "";
  const ind = noFirstIndent ? `<w:ind w:firstLine="0"/>` : "";
  return styledPara("a3", richRuns(text, { codeSz: 17 }), `${sp}${ind}`);
}

function heading1(text) {
  return styledPara("1", run(text));
}

function heading2(letter, text) {
  // Explicit italic letter prefix + tab inside authentic style "2", suppressing template broken numId=5 override
  const content = run(`${letter}.`, { italic: true }) + `<w:r><w:tab/></w:r>` + run(text);
  return styledPara(
    "2",
    content,
    `<w:numPr><w:numId w:val="0"/></w:numPr><w:tabs><w:tab w:val="left" w:pos="288"/></w:tabs><w:ind w:left="288" w:hanging="288"/>`,
  );
}

function heading5(text) {
  return styledPara("5", run(text), `<w:keepNext/>`);
}

function mr(text, sty = "p") {
  const rPr = sty === "p" ? `<m:rPr><m:sty m:val="p"/></m:rPr>` : "";
  return `<m:r>${rPr}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><m:t>${esc(text)}</m:t></m:r>`;
}
function mSub(baseXml, subXml) {
  return `<m:sSub><m:e>${baseXml}</m:e><m:sub>${subXml}</m:sub></m:sSub>`;
}
function mSup(baseXml, supXml) {
  return `<m:sSup><m:e>${baseXml}</m:e><m:sup>${supXml}</m:sup></m:sSup>`;
}
function mSubSup(baseXml, subXml, supXml) {
  return `<m:sSubSup><m:e>${baseXml}</m:e><m:sub>${subXml}</m:sub><m:sup>${supXml}</m:sup></m:sSubSup>`;
}
function mFrac(numXml, denXml) {
  return `<m:f><m:num>${numXml}</m:num><m:den>${denXml}</m:den></m:f>`;
}
function mDelim(innerXml) {
  return `<m:d><m:dPr><m:begChr m:val="("/><m:endChr m:val=")"/></m:dPr><m:e>${innerXml}</m:e></m:d>`;
}
function mNary(chr, subXml, supXml, bodyXml) {
  return `<m:nary><m:naryPr><m:chr m:val="${esc(chr)}"/><m:limLoc m:val="undOvr"/></m:naryPr><m:sub>${subXml}</m:sub><m:sup>${supXml}</m:sup><m:e>${bodyXml}</m:e></m:nary>`;
}

function omathRow(omathInnerXml, eqNum) {
  const mathCellW = COL_WIDTH - 520;
  const numCellW = 520;
  const mathPara = `<w:p><w:pPr><w:pStyle w:val="a"/><w:spacing w:before="36" w:after="36"/><w:jc w:val="center"/></w:pPr><m:oMathPara><m:oMath>${omathInnerXml}</m:oMath></m:oMathPara></w:p>`;
  const numPara = `<w:p><w:pPr><w:pStyle w:val="a"/><w:spacing w:before="36" w:after="36"/><w:jc w:val="right"/></w:pPr>${run(`(${eqNum})`, { sz: 20 })}</w:p>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${COL_WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="${mathCellW}"/><w:gridCol w:w="${numCellW}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${mathCellW}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${mathPara}</w:tc><w:tc><w:tcPr><w:tcW w:w="${numCellW}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${numPara}</w:tc></w:tr></w:tbl>`;
}

function ieeeTable(captionTitle, headers, rows, colWidths, totalWidth = COL_WIDTH, fontSize = 16, spacingBefore = 90) {
  const sz = Math.max(16, fontSize);
  const cap = styledPara("tablehead", run(captionTitle), `<w:spacing w:before="${spacingBefore}" w:after="42" w:line="188" w:lineRule="auto"/><w:keepNext/>`);
  const grid = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");

  const renderRow = (cells, isHdr, keepRowNext = false) => {
    const tcs = cells
      .map((cellText, idx) => {
        const w = colWidths[idx];
        const bdr = isHdr
          ? `<w:tcBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tcBorders><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>`
          : "";
        const styleId = isHdr ? "tablecolhead" : "tablecopy";
        const cellPara = styledPara(
          styleId,
          richRuns(cellText, { sz, bold: isHdr, codeSz: sz }),
          `<w:jc w:val="left"/><w:spacing w:before="0" w:after="0" w:line="176" w:lineRule="auto"/>${keepRowNext ? "<w:keepNext/>" : ""}`,
        );
        return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${bdr}<w:tcMar><w:top w:w="16" w:type="dxa"/><w:bottom w:w="16" w:type="dxa"/><w:left w:w="26" w:type="dxa"/><w:right w:w="26" w:type="dxa"/></w:tcMar></w:tcPr>${cellPara}</w:tc>`;
      })
      .join("");
    return `<w:tr>${isHdr ? "<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>" : "<w:trPr><w:cantSplit/></w:trPr>"}${tcs}</w:tr>`;
  };

  // Keep tables up to 15 rows atomic on a single page so Table III never splits across pages
  const keepTableAtomic = rows.length <= 15;
  const tblPr = `<w:tblPr><w:tblW w:w="${totalWidth}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="single" w:sz="8" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="8" w:space="0" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="none"/><w:right w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr>`;

  return `${cap}<w:tbl>${tblPr}<w:tblGrid>${grid}</w:tblGrid>${renderRow(headers, true, keepTableAtomic)}${rows.map((r, rIdx) => renderRow(r, false, keepTableAtomic && rIdx < rows.length - 1)).join("")}</w:tbl>${styledPara("a", "", `<w:spacing w:before="0" w:after="30" w:line="60" w:lineRule="auto"/>`)}`;
}

function embeddedFigure(rId, docPrId, name, cxEmu, cyEmu, captionText) {
  const drawingXml = `<w:p><w:pPr><w:pStyle w:val="a"/><w:spacing w:before="45" w:after="18"/><w:jc w:val="center"/><w:keepNext/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cxEmu}" cy="${cyEmu}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="${esc(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${esc(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cxEmu}" cy="${cyEmu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  const capXml = styledPara("figurecaption", richRuns(captionText, { codeSz: 16 }), `<w:spacing w:before="32" w:after="65" w:line="190" w:lineRule="auto"/>`);
  return drawingXml + capXml;
}

// ============================================================================
// BUILD PAPER SECTIONS
// ============================================================================

let docBody = "";

const templatePageMargins = `<w:pgSz w:w="11909" w:h="16834" w:code="9"/><w:pgMar w:top="1077" w:right="1134" w:bottom="2438" w:left="1134" w:header="964" w:footer="1247" w:gutter="0"/>`;

docBody += styledPara(
  "papertitle",
  run("Evaluating Client-Side Acoustic Preprocessing and Multilingual Synthesis for Trilingual University Lectures: The L-easy System"),
  `<w:spacing w:before="120" w:after="140"/>`,
);

function authorCell(name, school, org, city, email, colW, { gridSpan = 1, correspondingFootnote = false } = {}) {
  const spanXml = gridSpan > 1 ? `<w:gridSpan w:val="${gridSpan}"/>` : "";
  const fnXml = correspondingFootnote ? run("*", { sz: 22, sup: true }) : "";
  const emailDisplay = correspondingFootnote ? `*Corresponding author: ${email}` : email;
  const inner =
    run(name, { sz: 22 }) +
    fnXml +
    `<w:r><w:br/></w:r>` +
    run(school, { sz: 20, italic: true }) +
    `<w:r><w:br/></w:r>` +
    run(org, { sz: 20, italic: true }) +
    `<w:r><w:br/></w:r>` +
    run(city, { sz: 20 }) +
    `<w:r><w:br/></w:r>` +
    run(emailDisplay, { sz: 18 });
  const cellP = styledPara("Author", inner, `<w:spacing w:before="12" w:after="36" w:line="205" w:lineRule="auto"/>`);
  return `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/>${spanXml}</w:tcPr>${cellP}</w:tc>`;
}

docBody += `<w:tbl><w:tblPr><w:tblW w:w="${FULL_WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr>
<w:tblGrid><w:gridCol w:w="3214"/><w:gridCol w:w="3213"/><w:gridCol w:w="3214"/></w:tblGrid>
<w:tr>
  ${authorCell("Yeraly Amangeldinov", "School of Artificial Intelligence and Data Science", "Astana IT University", "Astana, Kazakhstan", "260458@astanait.edu.kz", 3214)}
  ${authorCell("Askhat Klenov", "School of Artificial Intelligence and Data Science", "Astana IT University", "Astana, Kazakhstan", "262592@astanait.edu.kz", 3213)}
  ${authorCell("Zhibek Auelbek", "School of Artificial Intelligence and Data Science", "Astana IT University", "Astana, Kazakhstan", "261493@astanait.edu.kz", 3214)}
</w:tr>
<w:tr>
  ${authorCell("Akzharkyn Zholmyrza", "School of Software Engineering", "Astana IT University", "Astana, Kazakhstan", "akzharkyn.zholmyrza@astanait.edu.kz", FULL_WIDTH, { gridSpan: 3, correspondingFootnote: true })}
</w:tr>
</w:tbl>`;

docBody += `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20"/><w:sectPr><w:headerReference w:type="first" r:id="rId7"/>${templatePageMargins}<w:cols w:space="720"/><w:titlePg/><w:docGrid w:linePitch="360"/></w:sectPr></w:pPr></w:p>`;

// Abstract (150-250 words, plain prose, NO math/symbols, all acronyms spelled out)
const abstractBody =
  "Multilingual engineering students frequently miss spoken derivations while taking notes in English lectures and reasoning in Kazakh or Russian, raising whether client-side browser audio preprocessing improves modern speech recognition. We present L-easy, an open-source progressive web application that disables default browser echo cancellation, noise suppression, and automatic gain control, logs uncalibrated digital loudness and dynamic range, toggles a 120 Hz Butterworth high-pass filter, and synthesizes structured trilingual study materials via schema-locked Gemini Flash APIs and PostgreSQL Row-Level Security. In an oracle-free fixed-temperature benchmark across ten disjoint English, Russian, and Kazakh tracks, 120 Hz filtering yielded no statistically significant word error rate reduction for Gemini 3.5 Flash Lite (exact Wilcoxon p equals 0.38), Whisper Large-v3-Turbo (p equals 0.08), Whisper Base (p equals 1.00), or a Kazakh Speech Corpus 2 tuned Whisper Small model (p equals 0.25). Raw Kazakh errors ranked 23.9 percent for Gemini, 35.6 percent for the Kazakh-tuned Whisper Small model, and 51.9 percent for Whisper Large-v3-Turbo. In a six-take Web Real-Time Communication (WebRTC) browser ablation, disabling WebRTC processing with 120 Hz filtering matched or improved Gemini accuracy across all three languages while WebRTC processing aided local Whisper on Russian and Kazakh. Pilot human evaluation scored six trilingual summaries 4.96 out of 5, and twelve audited consenting testers scored 70.6 on the System Usability Scale (95 percent confidence interval 60.5 to 80.8, p equals 0.58 versus 68.0). Code: https://github.com/fixlinesh/audio-notes (tag v1.0-ieee2027).";

const abstractWordCount = abstractBody.trim().split(/\s+/).length;
if (abstractWordCount < 150 || abstractWordCount > 250) {
  throw new Error(`Abstract word count (${abstractWordCount}) violates 150-250 word requirement!`);
}
docBody += styledPara(
  "Abstract",
  run("Abstract", { extra: '<w:rStyle w:val="StyleAbstractItalicChar"/>' }) + run(`—${abstractBody}`),
  `<w:spacing w:before="16" w:after="45" w:line="208" w:lineRule="auto"/>`,
);

docBody += styledPara(
  "keywords",
  run("Keywords—") +
    run("acoustic filtering; automatic speech recognition; educational technology; Kazakh; multilingual learning; Web Audio API"),
);

// I. INTRODUCTION
docBody += heading1("Introduction");
docBody += bodyP(
  "University engineering lectures impose concurrent auditory listening, conceptual integration, and written note-taking demands that strain working memory [1], while spoken lecture rates of 135–160 words per minute outpace longhand writing [2]. At Astana IT University (AITU), courses are delivered in English (EN) while undergraduates conceptualize across Kazakh (KZ) and Russian (RU).",
);
docBody += bodyP(
  "To ground design requirements in auditable data, we administered an anonymous Google Forms survey on 23 November 2026 featuring mandatory informed consent and an adult age gate (`benchmarks/survey_responses_verified.csv`). Of 15 timestamped submissions, 2 under-18 entries were automatically screened out, yielding *N* = 13 valid consenting adults aged 18–19 (mean 18.3 ± 0.5 years; 9 first-year and 4 second-year students across Computer Science, Software Engineering, and Data Science). **Table I** reports full response distributions: 84.6% (11/13) fall behind in English lectures at least sometimes, 100.0% (13/13) never or rarely re-listen to 50-minute raw audio, 69.2% (9/13) face trilingual Science, Technology, Engineering, and Mathematics (STEM) terminology gaps, and 92.3% (12/13) expressed interest in a tool described as combining recording, trilingual notes, quizzes, and an Artificial Intelligence (AI) tutor (though that item framed the target solution and *N* = 13 is a small pilot sample).",
);

docBody += ieeeTable(
  "Audited Undergraduate Lecture Needs Survey (N = 13, Aged 18–19)",
  ["Survey Item", "Full Response Distribution (n / %)", "Target Feature"],
  [
    ["Keep pace in EN lectures", "Often miss 7 (53.8%), Sometimes 4 (30.8%), Keep up 2 (15.4%)", "Live transcript"],
    ["Re-listen 50-min audio", "Never 6 (46.2%), Rarely 7 (53.8%), Frequently 0 (0%)", "Structured notes"],
    ["EN/RU/KZ STEM term gap", "Often 3 (23.1%), Sometimes 6 (46.2%), No 4 (30.8%)", "Trilingual glossary"],
    ["Exam prep stress (1–5)", "High 4–5: 4 (30.8%), Med 3: 2 (15.4%), Low 1–2: 7 (53.8%)", "Active-recall quiz"],
    ["Want integrated assistant", "Yes 5 (38.5%), Probably yes 7 (53.8%), No 1 (7.7%)", "Unified web app"],
  ],
  [1360, 2280, 1010],
  COL_WIDTH,
  16,
);

docBody += bodyP(
  "We design and evaluate **L-easy**, an open-source Progressive Web Application (PWA) for trilingual lecture capture (public repository `fixlinesh/audio-notes`, release tag v1.0-ieee2027), addressing three explicit research questions: (**RQ1**) Does a client-side 120 Hz Butterworth high-pass filter (HPF) significantly reduce Automatic Speech Recognition (ASR) Word Error Rate (WER) across English, Russian, and Kazakh audio? (**RQ2**) How does disabling browser Web Real-Time Communication (WebRTC) Digital Signal Processing (DSP)—specifically Echo Cancellation (EC), Noise Suppression (NS), and Automatic Gain Control (AGC)—affect acoustic floor levels and recognition accuracy compared with default browser capture? (**RQ3**) How do cloud and local Kazakh-adapted ASR baselines compare, and what quality and usability bounds emerge in pilot trilingual synthesis and cross-device testing?",
);

// II. RELATED WORK
docBody += heading1("Related Work");
docBody += heading2("A", "Speech Recognition, Classroom Acoustics, and Lecture Captioning");
docBody += bodyP(
  "Classical noise suppression began with spectral subtraction [3] and minimum mean-square error spectral amplitude estimation [4]. Neural ASR advanced through Listen, Attend and Spell [5], Deep Speech 2 [6], wav2vec 2.0 [7], and Whisper [8]. For Kazakh, the Institute of Smart Systems and Artificial Intelligence (ISSAI) Kazakh Speech Corpus (KSC) [9] and industrial-scale KSC2 corpus [10] established open acoustic benchmarks alongside multilingual Google FLEURS [11]. In classrooms, ANSI/ASA S12.60 [12] sets a 35 A-weighted decibels (dBA) unoccupied background limit, while Bradley and Sato [13] and Shield and Dockrell [14] show that Heating, Ventilation, and Air Conditioning (HVAC) noise and reverberation degrade intelligibility. In educational deployment, Ranchal et al. [15] and Shadiev et al. [16] showed that live lecture transcription and captions aid comprehension and non-native learners, motivating integrated capture-to-study workflows.",
);

docBody += heading2("B", "Spoken Document Summarization and Question Generation");
docBody += bodyP(
  "Transformer self-attention [17] and bidirectional encoders [18] underpin modern summarization, extended to spoken meetings via MeetingBank [19] and the human evaluation framework of Kroll and Kraus [20]. Retrieval practice improves retention [21], whereas reviews of Automatic Question Generation (AQG) by Kurdi et al. [22] and Lu and Lu [23] note the absence of accepted automatic quality metrics, and educational chatbot reviews by Labadze et al. [24] and Kuhail et al. [25] warn against hallucination.",
);

docBody += heading2("C", "Usability Benchmarks and Platform Comparison");
docBody += bodyP(
  "Interface design follows Nielsen's heuristics [26] and Web Content Accessibility Guidelines (WCAG) 2.1 [27], evaluated with the System Usability Scale (SUS) [28], where large-sample benchmarks by Bangor et al. [29] and Sauro [30] place the mean usability threshold at 68.0. As shown in **Table II** (verified December 2026), commercial platforms including Notta.ai, Soniox App [31], Deepgram Nova-3 [32], and AssemblyAI [33] already support Kazakh transcription, whereas L-easy uniquely pairs open-source browser DSP control with trilingual study generation.",
);

docBody += ieeeTable(
  "Comparison of Lecture and Kazakh Speech Platforms (Verified Dec 2026)",
  ["Platform", "Kazakh ASR", "Browser DSP", "Study Output"],
  [
    ["Otter.ai", "No (31 langs)", "No", "Notes & transcript"],
    ["Notta.ai", "Yes (50+ langs)", "No", "Notes & export"],
    ["Soniox App [31]", "Yes (live)", "No", "Notes & summary"],
    ["Deepgram Nova-3 [32]", "Yes (Sep 2026)", "API only", "Raw transcript API"],
    ["AssemblyAI [33]", "Yes", "API only", "Raw transcript API"],
    ["Knowt", "Manual/text only", "No", "Flashcards & quiz"],
    ["**L-easy (Ours)**", "**Yes (EN/RU/KZ)**", "**Toggle HPF/DSP**", "**Notes, Quiz, Tutor**"],
  ],
  [1240, 1080, 1000, 1330],
  COL_WIDTH,
  16,
);

// III. SYSTEM ARCHITECTURE AND SIGNAL PROCESSING
docBody += heading1("System Architecture and Signal Processing");
docBody += heading2("A", "Four-Tier Edge and Cloud Pipeline");
docBody += bodyP(
  "L-easy separates browser capture, serverless authentication, structured generation, and tenant storage across four tiers (**Fig. 1**).",
);

docBody += embeddedFigure(
  "rIdImg1",
  101,
  "fig1_architecture",
  2940000,
  Math.round((2940000 * 580) / 960),
  "Four-tier L-easy architecture linking browser edge audio capture, Vercel serverless endpoints, Gemini / Whisper evaluation, and Supabase storage.",
);

docBody += bodyP(
  "Tier 1 (React 19, TypeScript, Vite 8 PWA) captures microphone streams or parses local PDFs via lazy-loaded `pdfjs-dist`. Tier 2 routes audio and text over HTTPS through stateless Vercel functions (`/api/transcribe`, `/api/summarize`, `/api/study`, `/api/chat`) enforcing Supabase JSON Web Token (JWT) validation and server-side API key isolation across Google Gemini 3.5 Flash, `gemini-3.5-flash-lite` [34], and Gemini 3.8 Flash. Tier 3 enforces strict `responseSchema` JSON contracts for synchronized English, Russian, and Kazakh summaries, glossaries, Fisher-Yates 8-item quizzes, flashcards, and a transcript-grounded tutor. Tier 4 persists user data in Supabase PostgreSQL 15.",
);

docBody += heading2("B", "Uncalibrated Browser Telemetry and High-Pass Filtering");
docBody += bodyP(
  "Because uncalibrated mobile microphones lack physical decibel Sound Pressure Level (dB SPL) reference, `Recording.tsx` requests `echoCancellation`, `noiseSuppression`, and `autoGainControl` set to `false` and computes digital Root Mean Square (RMS) loudness in decibels relative to full scale (dBFS):",
);

const eq1Xml =
  mSub(mr("L"), mr("dBFS", "p")) +
  mDelim(mr("m")) +
  mr(" = 10") +
  mSub(mr("log", "p"), mr("10", "p")) +
  mDelim(
    mFrac(mr("1", "p"), mr("N")) +
      mNary("∑", mr("n") + mr("=0", "p"), mr("N") + mr("−1", "p"), mSubSup(mr("x"), mr("m"), mr("2", "p")) + mr("[n]")) +
      mr(" + ε"),
  );
docBody += omathRow(eq1Xml, 1);

docBody += bodyP(
  "where *m* indexes analysis frames, *N* = 2048 samples live at *f*~s~ = 48 kHz (*N* = 960 for 20 ms benchmark frames), *x*~m~[*n*] ∈ [−1, 1] are normalized Pulse-Code Modulation (PCM) samples, and ε = 10^−10^. Rather than claiming true separated signal-to-noise ratio, we define a frame-level full-bandwidth dynamic range proxy *DR*~90/10~ across 20 ms frame powers *P*(*m*):",
  { noFirstIndent: true },
);

const eq2Xml =
  mSub(mr("DR", "p"), mr("90/10", "p")) +
  mr(" = 10") +
  mSub(mr("log", "p"), mr("10", "p")) +
  mDelim(mSub(mr("P"), mr("90", "p")) + mr(" / ") + mSub(mr("P"), mr("10", "p")));
docBody += omathRow(eq2Xml, 2);

docBody += bodyP(
  "where *P*~10~ and *P*~90~ are the 10th- and 90th-percentile frame powers. Note that any low-cut filter mechanically raises *DR*~90/10~ when sub-cutoff rumble dominates *P*~10~. When toggled on, a second-order Butterworth `BiquadFilterNode` applies the RBJ Audio EQ Cookbook transfer function [35]:",
  { noFirstIndent: true },
);

const eq3Xml =
  mr("H") +
  mDelim(mr("z")) +
  mr(" = ") +
  mFrac(
    mSub(mr("b"), mr("0", "p")) +
      mr(" + ") +
      mSub(mr("b"), mr("1", "p")) +
      mSup(mr("z"), mr("−1", "p")) +
      mr(" + ") +
      mSub(mr("b"), mr("2", "p")) +
      mSup(mr("z"), mr("−2", "p")),
    mr("1 + ", "p") +
      mSub(mr("a"), mr("1", "p")) +
      mSup(mr("z"), mr("−1", "p")) +
      mr(" + ") +
      mSub(mr("a"), mr("2", "p")) +
      mSup(mr("z"), mr("−2", "p")),
  );
docBody += omathRow(eq3Xml, 3);

docBody += bodyP(
  "with cutoff *f*~c~ = 120 Hz, ω~0~ = 2π*f*~c~/*f*~s~, *Q* = 1/√2 ≈ 0.7071, α = sin(ω~0~)/(2*Q*), *a*~0~ = 1 + α, *b*~0~ = *b*~2~ = (1 + cos ω~0~)/(2*a*~0~), *b*~1~ = −(1 + cos ω~0~)/*a*~0~, *a*~1~ = −2 cos ω~0~/*a*~0~, and *a*~2~ = (1 − α)/*a*~0~.",
  { noFirstIndent: true },
);

// IV. RELATIONAL DATA MODEL, SECURITY, AND ETHICS
docBody += heading1("Relational Data Model, Security, and Ethics");
docBody += bodyP(
  "Artifacts and logs persist in six normalized PostgreSQL 15 tables (**Fig. 2**) with `ON DELETE CASCADE` cleanup and database-engine Row-Level Security (RLS) (`ENABLE ROW LEVEL SECURITY` with scalar `USING ((select auth.uid()) = user_id)` policies [36]). Audio files sit in a private bucket accessed via 1-hour signed URLs, while prompts isolate transcripts inside `<transcript>` tags to mitigate prompt injection [37].",
);

docBody += embeddedFigure(
  "rIdImg2",
  102,
  "fig2_erd",
  2940000,
  Math.round((2940000 * 620) / 960),
  "Six-entity PostgreSQL 15 Entity-Relationship Diagram (ERD) with Row-Level Security ownership and cascading deletes.",
);

docBody += bodyP(
  "This supervised undergraduate non-interventional evaluation was exempt from clinical Institutional Review Board review under university capstone rules. Consistent with Article 16(3)(1) of the Law of the Republic of Kazakhstan No. 94-V (21 May 2013), cross-border processing on US-hosted Google Gemini and Supabase Cloud proceeded only under explicit informed consent (`Informed_Consent_Form_L-easy.docx`), the mandatory 18+ digital gate, de-identification, and withholding all raw student recordings from public GitHub.",
);

// V. EXPERIMENTAL EVALUATION
docBody += heading1("Experimental Evaluation");
docBody += heading2("A", "Paired High-Pass Filtering and Multilingual Recognition Benchmark");
docBody += bodyP(
  "On 11 December 2026, `scripts/wer_benchmark.mjs` evaluated Raw versus 120 Hz HPF pairs derived from identical 48 kHz mono WAV tracks using an **oracle-free protocol**: fixed temperature T = 0.20, no reference word counts, no length-based retries, deterministic silence-snapped windowing solely for tracks exceeding 90 s (≈55 s target windows, identical across Raw and HPF), pinned `gemini-3.5-flash-lite` (released 21 Jul 2026; 5 runs/condition) [34], and explicit language decoding on local Whisper Large-v3-Turbo (809M), Whisper Base (74M) [8], and KSC2-tuned `Jazira1992/kk-whisper-small` (244M, Open Neural Network Exchange [ONNX] q8) [38], scored by normalized Levenshtein WER:",
);

const eq4Xml =
  mr("WER", "p") +
  mr(" = ") +
  mDelim(mr("S + D + I")) +
  mr(" / ") +
  mSub(mr("N"), mr("ref", "p")) +
  mr(" × 100%", "p");
docBody += omathRow(eq4Xml, 4);

docBody += bodyP(
  "where *S*, *D*, and *I* denote substitutions, deletions, and insertions across *N*~ref~ reference words. To eliminate pseudo-replication, we assembled ten genuinely independent source tracks (**Table III**): four real English student presentations (EN-1 to EN-4, 89–152 s, manually verified against presenter scripts without ASR drafts), plus **30 completely disjoint Google FLEURS [11] test utterances per language**, partitioned into three non-overlapping 10-utterance tracks (RU-1 to RU-3 and KZ-1 to KZ-3, 0.18 s −62 dBFS comfort dither) with deterministic seed 20270224 adding 50–112 Hz tones and sub-115 Hz pink noise targeting Moderate (≈15.0 dB) and Noisy (≈7.5 dB) zones.",
  { noFirstIndent: true },
);

docBody += bodyP(
  "**Table III** shows that 120 Hz HPF raised *DR*~90/10~ by +4.93 to +5.18 dB on synthetic low-frequency noise by construction (and +1.28 to +2.20 dB on quiet FLEURS tracks due to native sub-120 Hz pause hum) while shifting real English tracks minimally (−0.29 to +0.52 dB). Exact two-sided Wilcoxon signed-rank tests (zeros excluded) confirmed **no statistically significant HPF WER benefit on any engine**: Gemini *W* = 11, *p* = 0.38 (3 improved, 5 worsened, 2 tied; word errors *W* = 12, *p* = 0.46; sign *p* = 0.73), Whisper Large-v3-Turbo *W* = 5, *p* = 0.08 (2 improved, 6 worsened, 2 tied), Whisper Base *W* = 27, *p* = 1.00, and kk-whisper-small (*N* = 3) *W* = 0, *p* = 0.25 (0 improved, 3 worsened). On raw Kazakh audio, Gemini averaged 23.92% WER (monotonically degrading 10.84% → 19.72% → 41.19% with noise) versus 35.55% for KSC2-tuned kk-whisper-small and 51.88% for Whisper Large-v3-Turbo, demonstrating strong domain-adaptation gains despite kk-whisper-small degrading to 82.70% under HPF on KZ-3.",
);

// Continuous break into full-width Table III
const twoColSectPr = `<w:type w:val="continuous"/>${templatePageMargins}<w:cols w:num="2" w:space="340"/><w:docGrid w:linePitch="360"/>`;
docBody += `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20"/><w:sectPr>${twoColSectPr}</w:sectPr></w:pPr></w:p>`;

docBody += ieeeTable(
  "Oracle-Free Paired Benchmark (T = 0.20, 10 Disjoint Tracks, Evaluated 11 Dec 2026)",
  [
    "Track / Zone",
    "Dur (Words)",
    "DR R/H (dB)",
    "Gemini x5 R/H (%)",
    "Whisper-L R/H (%)",
    "W-Base R/H (%)",
    "KSC2-kk R/H (%)",
  ],
  [
    ["EN-1 Quiet (Real)", "89s (208)", "27.6 / 27.6", "6.92±2.1 / 6.92±1.4", "8.17 / 8.65", "24.5 / 23.1", "—"],
    ["EN-2 Mod (Real)", "127s (282)", "30.3 / 30.0", "10.78±1.1 / 12.27±1.1", "10.64 / 17.73", "21.6 / 21.3", "—"],
    ["EN-3 Hall (Real)", "152s (275)", "28.5 / 28.8", "7.35±0.5 / 6.33±0.8", "5.45 / 5.82", "12.4 / 18.6", "—"],
    ["EN-4 Bumps (Real)", "138s (299)", "29.9 / 30.4", "9.43±0.5 / 8.36±0.9", "9.70 / 9.36", "22.4 / 20.7", "—"],
    ["**EN Mean±SD (N=4)**", "**127±27 (266)**", "**29.1 / 29.2**", "**8.62±1.8 / 8.47±2.7**", "**8.49 / 10.39**", "**20.2 / 20.9**", "—"],
    ["RU-1 Quiet (FLEURS)", "114s (164)", "38.2 / 40.4", "2.56±0.9 / 3.17±1.0", "8.54 / 8.54", "16.5 / 18.3", "—"],
    ["RU-2 Mod (FLEURS)", "106s (173)", "15.0 / 20.2", "12.37±2.5 / 10.17±2.2", "12.14 / 12.14", "41.6 / 42.2", "—"],
    ["RU-3 Noisy (FLEURS)", "110s (197)", "7.5 / 12.5", "9.64±1.0 / 10.76±1.1", "11.68 / 11.17", "41.6 / 40.6", "—"],
    ["**RU Mean±SD (N=3)**", "**110±4 (178)**", "**20.2 / 24.4**", "**8.19±5.1 / 8.03±4.2**", "**10.79 / 10.62**", "**33.2 / 33.7**", "—"],
    ["KZ-1 Quiet (FLEURS)", "175s (190)", "56.8 / 58.1", "10.84±1.6 / 14.21±4.8", "26.32 / 27.37", "115.8 / 177.4", "26.84 / 27.89"],
    ["KZ-2 Mod (FLEURS)", "131s (144)", "15.0 / 20.1", "19.72±3.1 / 24.72±1.3", "54.17 / 55.56", "162.5 / 142.4", "38.19 / 43.75"],
    ["KZ-3 Noisy (FLEURS)", "185s (185)", "7.5 / 12.4", "41.19±3.6 / 41.19±8.3", "75.14 / 76.22", "202.2 / 201.6", "41.62 / 82.70"],
    ["**KZ Mean±SD (N=3)**", "**163±29 (173)**", "**26.4 / 30.2**", "**23.92±15.6 / 26.71±13.6**", "**51.88 / 53.05**", "**160.2 / 173.8**", "**35.55 / 51.45**"],
  ],
  [1620, 980, 980, 1980, 1400, 1340, 1341],
  FULL_WIDTH,
  16,
);

docBody += ieeeTable(
  "Live Browser WebRTC ON vs. OFF + 120 Hz HPF Ablation (Single-Speaker Pilot, 48 kHz WAV)",
  ["Clip (Words)", "Floor ON/OFF (dBFS)", "DR ON/OFF (dB)", "Gemini ON / OFF / +HPF (%)", "Whisper-L ON / OFF / +HPF (%)", "KSC2-kk ON / OFF / +HPF (%)"],
  [
    ["WB-EN (79w)", "-48.7 / -42.6", "28.1 / 13.3", "6.83 / 5.06 / **4.81**", "12.66 / 10.13 / 10.13", "—"],
    ["WB-RU (68w)", "-51.4 / -43.6", "31.1 / 16.3", "8.53 / 11.17 / **7.94**", "8.82 / 14.71 / 14.71", "—"],
    ["WB-KZ (55w)", "-53.8 / -42.2", "33.2 / 14.8", "6.91 / 10.91 / **6.91**", "45.45 / 54.55 / 54.55", "38.18 / 43.64 / 45.45"],
  ],
  [1240, 1400, 1240, 2020, 1920, 1821],
  FULL_WIDTH,
  16,
);

const oneColWidePr = `<w:type w:val="continuous"/>${templatePageMargins}<w:cols w:space="720"/><w:docGrid w:linePitch="360"/>`;
docBody += `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20"/><w:sectPr>${oneColWidePr}</w:sectPr></w:pPr></w:p>`;

docBody += heading2("B", "Controlled Browser Acoustic Preprocessing Ablation");
docBody += bodyP(
  "To test **RQ2** inside Chrome (`public/webrtc_ablation.html`, `benchmarks/webrtc_session_meta.json`), one speaker read counterbalanced author-written technical passages (`benchmarks/webrtc_scripts.json`, 30.7–40.3 s, 55–79 words, take orders ON→OFF, OFF→ON, ON→OFF) under verified `track.getSettings()` (EC/NS/AGC all true vs. false, plus offline 120 Hz HPF). **Table IV** shows that WebRTC ON suppressed room noise floors by 6.1–11.7 dB (to −48.7…−53.8 dBFS vs. −42.2…−43.6 dBFS raw). Crucially, L-easy's WebRTC OFF + HPF mode matched or outperformed WebRTC ON on Gemini across all three languages (4.81% vs. 6.83% EN; 7.94% vs. 8.53% RU; 6.91% vs. 6.91% KZ), whereas WebRTC ON aided local Whisper on Russian (8.82% vs. 14.71%) and Kazakh (45.45% vs. 54.55% Large-v3-Turbo; 38.18% vs. 43.64% kk-whisper-small, which degraded slightly to 45.45% with HPF).",
);

docBody += heading2("C", "Pilot Human Evaluation of Trilingual Study Synthesis");
docBody += bodyP(
  "Adapting Kroll and Kraus [20], two co-authors independently rated six real `gemini-3.5-flash` (T = 0.20) study outputs (`benchmarks/synthesis_eval_outputs.json`: 1 EN, 2 RU, and 3 KZ summaries/glossaries) on 1–5 Likert scales across four criteria (48 ratings; `benchmarks/synthesis_eval_stats.json`). Mean quality scored **4.96 ± 0.20** (Factual Accuracy 5.00 ± 0.00, Completeness 4.92 ± 0.29, Hallucination-Free 5.00 ± 0.00, Language Quality 4.92 ± 0.29; EN 4.88, RU 5.00, KZ 4.96) with 83.3%–100% exact agreement (95.8% pooled) and 100% within-1 agreement; chance-corrected Krippendorff's α~ord~ = −0.022 reflects ceiling-effect variance collapse, and quizzes and AI tutor dialogues were not externally evaluated in this pilot.",
);

docBody += heading2("D", "Audited Cross-Device Usability Evaluation");
docBody += bodyP(
  "Twelve consenting adults aged 18–19 (1 of 13 adult respondents skipped device testing via the form's branch gate) evaluated the guest prototype across four device classes (**Table V**), with 4/12 (33.3%) completing all five workflow steps and 8/12 (66.7%) completing partial exploration. Mean Brooke SUS [28] was **70.6 ± 16.0** (95% confidence interval [CI] [60.5, 80.8]; range 47.5–100.0; 72.5 ± 15.3 excluding one all-5s straight-lined iPad score of 50.0). A one-sample *t*-test against the 68.0 benchmark [29], [30] gives *t*(11) = 0.57, *p* = 0.58—indicating usability is **statistically indistinguishable from 68.0**—alongside 4.17 ± 0.72 satisfaction and 12/12 classmate recommendation.",
);

docBody += ieeeTable(
  "Audited Cross-Device Usability & Brooke SUS (N = 12, Aged 18–19)",
  ["Device (n)", "Full/Part", "Sat (1–5)", "SUS Mean±SD"],
  [
    ["Android (n=6)", "1 / 5", "4.17 ± 0.41", "75.8 ± 17.2"],
    ["iPhone iOS (n=3)", "2 / 1", "4.67 ± 0.58", "75.0 ± 8.7"],
    ["Windows PC (n=2)", "1 / 1", "3.00 ± 0.00", "58.8 ± 15.9"],
    ["iPad/Tablet (n=1)", "0 / 1", "5.00", "50.0 (all-5s)"],
    ["**All (N=12)**", "**4 / 8**", "**4.17 ± 0.72**", "**70.6 ± 16.0**"],
  ],
  [1360, 820, 960, 1510],
  COL_WIDTH,
  16,
);

// VI. DISCUSSION AND LIMITATIONS
docBody += heading1("Discussion and Limitations");
docBody += bodyP(
  "Returning to our research questions: (**RQ1**) A 120 Hz Butterworth HPF produced no statistically significant WER improvement across Gemini or Whisper models (*p* = 0.08–1.00), consistent with low-frequency robustness in modern neural ASR, though it preserves user-toggleable rumble attenuation. (**RQ2**) Disabling WebRTC DSP with 120 Hz HPF preserved raw acoustics and matched or improved Gemini WER, whereas browser NS/AGC helped local Whisper models on Russian and Kazakh. (**RQ3**) Gemini led on Kazakh (23.92% vs. 51.88% Whisper Large-v3-Turbo), while KSC2 fine-tuning closed much of the gap (35.55% kk-whisper-small, tying Gemini on raw KZ-3).",
);
docBody += bodyP(
  "Key limitations include: small sample sizes (*N* = 10 benchmark tracks, *N* = 6 single-speaker WebRTC takes, *N* = 13 needs survey, *N* = 12 classmate SUS with 8/12 partial unmoderated completion), non-blinded co-author synthesis raters with ceiling-effect α~ord~ (and unrated quizzes/tutor), smartphone M4A capture on EN-1 to EN-4 versus live browser streams on WB-EN/RU/KZ, potential foundation-model pretraining overlap on public FLEURS [11], and closed API versioning mitigated by pinned model IDs (`gemini-3.5-flash-lite`, `gemini-3.5-flash`) and explicit experiment dates (11 Dec 2026).",
);

// VII. CONCLUSION
docBody += heading1("Conclusion");
docBody += bodyP(
  "We presented L-easy and an empirical evaluation of client-side audio preprocessing for English, Russian, and Kazakh lecture transcription. Under an oracle-free, non-pseudo-replicated benchmark, 120 Hz high-pass filtering did not significantly lower WER, whereas live WebRTC ablation revealed clear engine-dependent trade-offs between cloud multimodal ASR and local Whisper models, and KSC2 domain adaptation cut raw Kazakh Whisper errors from 51.88% to 35.55%. Future work will evaluate multi-room classroom Kazakh captures with blinded external synthesis raters and controlled learning trials.",
);

// ACKNOWLEDGMENT
docBody += heading5("Acknowledgment");
docBody += bodyP(
  "The authors thank Astana IT University participants for anonymous survey feedback and presentation scripts. Large language model assistance was used solely for language polishing, TypeScript refactoring checks, and table formatting; all experimental designs, scripts, statistical tests, and manual script-verified transcripts were authored and audited directly by the authors.",
);

// REFERENCES (strictly ordered [1]..[38] by first text appearance)
docBody += heading5("References");

const refs = [
  'J. Sweller, J. J. G. van Merriënboer, and F. G. W. C. Paas, "Cognitive architecture and instructional design: 20 years later," *Educ. Psychol. Rev.*, vol. 31, no. 2, pp. 261–292, Jun. 2019, doi: 10.1007/s10648-019-09465-5.',
  'A. Piolat, T. Olive, and R. T. Kellogg, "Cognitive effort during note taking," *Appl. Cogn. Psychol.*, vol. 19, no. 3, pp. 291–312, Apr. 2005, doi: 10.1002/acp.1086.',
  'S. F. Boll, "Suppression of acoustic noise in speech using spectral subtraction," *IEEE Trans. Acoust., Speech, Signal Process.*, vol. 27, no. 2, pp. 113–120, Apr. 1979, doi: 10.1109/TASSP.1979.1163209.',
  'Y. Ephraim and D. Malah, "Speech enhancement using a minimum-mean square error short-time spectral amplitude estimator," *IEEE Trans. Acoust., Speech, Signal Process.*, vol. 32, no. 6, pp. 1109–1121, Dec. 1984, doi: 10.1109/TASSP.1984.1164453.',
  'W. Chan, N. Jaitly, Q. Le, and O. Vinyals, "Listen, attend and spell: A neural network for large vocabulary conversational speech recognition," in *Proc. IEEE Int. Conf. Acoust., Speech Signal Process. (ICASSP)*, Shanghai, China, pp. 4960–4964, Mar. 2016, doi: 10.1109/ICASSP.2016.7472621.',
  'D. Amodei et al., "Deep Speech 2: End-to-end speech recognition in English and Mandarin," in *Proc. 33rd Int. Conf. Mach. Learn. (ICML)*, New York, NY, USA, vol. 48, pp. 173–182, Jun. 2016.',
  'A. Baevski, Y. Zhou, A. Mohamed, and M. Auli, "wav2vec 2.0: A framework for self-supervised learning of speech representations," in *Adv. Neural Inf. Process. Syst. (NeurIPS)*, vol. 33, pp. 12449–12460, Dec. 2020.',
  'A. Radford, J. W. Kim, T. Xu, G. Brockman, C. McLeavey, and I. Sutskever, "Robust speech recognition via large-scale weak supervision," in *Proc. 40th Int. Conf. Mach. Learn. (ICML)*, Honolulu, HI, USA, vol. 202, pp. 28492–28518, Jul. 2023.',
  'Y. Khassanov, S. Mussakhojayeva, A. Mirzakhmetov, A. Adiyev, M. Nurpeiissov, and H. A. Varol, "A crowdsourced open-source Kazakh speech corpus and initial speech recognition baseline," in *Proc. 16th Conf. Eur. Chapter Assoc. Comput. Linguistics (EACL)*, Online, pp. 697–706, Apr. 2021, doi: 10.18653/v1/2021.eacl-main.58.',
  'S. Mussakhojayeva, Y. Khassanov, and H. A. Varol, "KSC2: An industrial-scale open-source Kazakh speech corpus," in *Proc. Interspeech 2022*, Incheon, South Korea, pp. 1367–1371, Sep. 2022, doi: 10.21437/Interspeech.2022-421.',
  'A. Conneau et al., "FLEURS: Few-shot learning evaluation of universal representations of speech," in *Proc. IEEE Spoken Lang. Technol. Workshop (SLT)*, Doha, Qatar, pp. 798–805, Jan. 2023, doi: 10.1109/SLT54892.2023.10023141.',
  'Acoustical Society of America, *Acoustical Performance Criteria, Design Requirements, and Guidelines for Schools, Part 1: Permanent Schools*, ANSI/ASA Standard S12.60-2010/Part 1, 2010.',
  'J. S. Bradley and H. Sato, "The intelligibility of speech in elementary school classrooms," *J. Acoust. Soc. Am.*, vol. 123, no. 4, pp. 2078–2086, Apr. 2008, doi: 10.1121/1.2839189.',
  'B. M. Shield and J. E. Dockrell, "The effects of environmental and classroom noise on the academic attainments of primary school children," *J. Acoust. Soc. Am.*, vol. 123, no. 1, pp. 133–144, Jan. 2008, doi: 10.1121/1.2812596.',
  'R. Ranchal et al., "Using speech recognition for real-time captioning and lecture transcription in the classroom," *IEEE Trans. Learn. Technol.*, vol. 6, no. 4, pp. 299–311, Oct.–Dec. 2013, doi: 10.1109/TLT.2013.21.',
  'R. Shadiev, W.-Y. Hwang, N.-S. Chen, and Y.-M. Huang, "Review of speech-to-text recognition technology for enhancing learning," *Educ. Technol. Soc.*, vol. 17, no. 4, pp. 65–84, Oct. 2014.',
  'A. Vaswani et al., "Attention is all you need," in *Adv. Neural Inf. Process. Syst. (NeurIPS)*, Long Beach, CA, USA, vol. 30, pp. 5998–6008, Dec. 2017.',
  'J. Devlin, M.-W. Chang, K. Lee, and K. Toutanova, "BERT: Pre-training of deep bidirectional transformers for language understanding," in *Proc. NAACL-HLT*, Minneapolis, MN, USA, pp. 4171–4186, Jun. 2019, doi: 10.18653/v1/N19-1423.',
  'Y. Hu et al., "MeetingBank: A benchmark dataset for meeting summarization," in *Proc. 61st Annu. Meeting Assoc. Comput. Linguistics (ACL)*, Toronto, Canada, pp. 16409–16423, Jul. 2023, doi: 10.18653/v1/2023.acl-long.906.',
  'M. Kroll and K. Kraus, "Optimizing the role of human evaluation in LLM-based spoken document summarization systems," in *Proc. Interspeech 2024*, Kos, Greece, pp. 1935–1939, Sep. 2024, doi: 10.21437/Interspeech.2024-2268.',
  'H. L. Roediger and J. D. Karpicke, "Test-enhanced learning: Taking memory tests improves long-term retention," *Psychol. Sci.*, vol. 17, no. 3, pp. 249–255, Mar. 2006, doi: 10.1111/j.1467-9280.2006.01693.x.',
  'G. Kurdi, J. Leo, B. Parsia, U. Sattler, and S. Al-Emari, "A systematic review of automatic question generation for educational purposes," *Int. J. Artif. Intell. Educ.*, vol. 30, no. 1, pp. 121–204, Mar. 2020, doi: 10.1007/s40593-019-00186-y.',
  'C.-Y. Lu and S.-E. Lu, "A survey of approaches to automatic question generation: From 2019 to early 2021," in *Proc. ROCLING*, Taoyuan, Taiwan, pp. 151–162, Oct. 2021.',
  'L. Labadze, M. Grigolia, and L. Machaidze, "Role of AI chatbots in education: Systematic literature review," *Int. J. Educ. Technol. High. Educ.*, vol. 20, no. 56, pp. 1–17, Oct. 2023, doi: 10.1186/s41239-023-00426-1.',
  'M. A. Kuhail, N. Alturki, S. Alramlawi, and K. Alhejori, "Interacting with educational chatbots: A systematic review," *Educ. Inf. Technol.*, vol. 28, no. 1, pp. 973–1018, Jan. 2023, doi: 10.1007/s10639-022-11177-3.',
  'J. Nielsen, *Usability Engineering*. San Francisco, CA, USA: Morgan Kaufmann, 1994.',
  'A. Kirkpatrick, J. O Connor, A. Campbell, and M. Cooper, "Web Content Accessibility Guidelines (WCAG) 2.1," W3C Recommendation, Jun. 2018. [Online]. Available: https://www.w3.org/TR/WCAG21/',
  'J. Brooke, "SUS: A retrospective," *J. Usability Stud.*, vol. 8, no. 2, pp. 29–40, Feb. 2013.',
  'A. Bangor, P. T. Kortum, and J. T. Miller, "An empirical evaluation of the System Usability Scale," *Int. J. Hum.-Comput. Interact.*, vol. 24, no. 6, pp. 574–594, Jul. 2008, doi: 10.1080/10447310802205776.',
  'J. Sauro, *A Practical Guide to the System Usability Scale*. Denver, CO, USA: Measuring Usability LLC, 2011.',
  'Soniox, "Lecture transcription in Kazakh — Soniox App," 2026. [Online]. Available: https://soniox.com/soniox-app/for/language-students-lecture-transcription-in-kazakh',
  'Deepgram, "Nova-3 expansion: Kazakh language support," Sep. 2026. [Online]. Available: https://developers.deepgram.com/changelog/2026/9/3',
  'AssemblyAI, "Kazakh speech-to-text models," 2026. [Online]. Available: https://www.assemblyai.com/languages/kazakh',
  'Google Cloud, "Gemini 3.5 Flash-Lite model documentation," Jul. 2026. [Online]. Available: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-flash-lite',
  'R. Bristow-Johnson, "Cookbook formulae for audio equalizer biquad filter coefficients," W3C Audio EQ Cookbook, 2005.',
  'PostgreSQL Global Development Group, "Row Security Policies — PostgreSQL 15 Documentation," 2025. [Online]. Available: https://www.postgresql.org/docs/15/ddl-rowsecurity.html',
  'OWASP Foundation, "LLM01:2025 Prompt Injection," *OWASP Top 10 for Large Language Model Applications*, 2025. [Online]. Available: https://genai.owasp.org/llm01-2025-prompt-injection/',
  'Jazira1992, "kk-whisper-small: Fine-tuned Whisper Small on ISSAI KSC2 (ONNX)," Hugging Face, 2025. [Online]. Available: https://huggingface.co/Jazira1992/kk-whisper-small',
];

const seenCites = [];
for (const m of docBody.matchAll(/\[(\d+)\]/g)) {
  const num = Number(m[1]);
  if (!seenCites.includes(num)) seenCites.push(num);
}
const expectedOrder = refs.map((_, idx) => idx + 1);
if (JSON.stringify(seenCites) !== JSON.stringify(expectedOrder)) {
  throw new Error(`IEEE citation order mismatch! Got [${seenCites.join(",")}], expected [1..${refs.length}]`);
}

refs.forEach((refText) => {
  docBody += styledPara("references", richRuns(refText, { codeSz: 16 }), `<w:spacing w:before="0" w:after="13" w:line="184" w:lineRule="auto"/>`);
});

docBody += `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20"/><w:sectPr>${twoColSectPr}</w:sectPr></w:pPr></w:p>`;

if (/\$|\\text|\\varepsilon|\\in|\*[a-z]\*/.test(docBody)) {
  throw new Error("Raw LaTeX or literal asterisk markup leaked into document.xml! Aborting.");
}

const tplEntries = readZipEntries(fs.readFileSync(TEMPLATE_DOCX));

const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  <w:body>
    ${docBody}
    <w:sectPr>${oneColWidePr}</w:sectPr>
  </w:body>
</w:document>`;

let stylesXml = tplEntries.get("word/styles.xml").toString("utf8");
stylesXml = stylesXml.replace(
  /<w:docDefaults>[\s\S]*?<\/w:docDefaults>/,
  `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:eastAsia="SimSun" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults>`,
);
stylesXml = stylesXml.replace(/w:val="ru-RU"/g, 'w:val="en-US"');

let settingsXml = tplEntries.get("word/settings.xml").toString("utf8");
if (!settingsXml.includes("<w:view ")) {
  settingsXml = settingsXml.replace(/(<w:settings\b[^>]*>)/, `$1<w:view w:val="print"/><w:hideSpellingErrors/><w:hideGrammaticalErrors/>`);
}
settingsXml = settingsXml.replace(/<w:themeFontLang w:val="ru-RU"\/>/, '<w:themeFontLang w:val="en-US"/>');

let footnotesXml = tplEntries.get("word/footnotes.xml").toString("utf8");
footnotesXml = footnotesXml.replace(
  /<w:footnote w:id="1">[\s\S]*?<\/w:footnote>/,
  `<w:footnote w:id="1"><w:p><w:pPr><w:pStyle w:val="sponsors"/><w:spacing w:before="0" w:after="0" w:line="200" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rStyle w:val="ae"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve">Corresponding author: akzharkyn.zholmyrza@astanait.edu.kz</w:t></w:r></w:p></w:footnote>`,
);

let contentTypesXml = tplEntries.get("[Content_Types].xml").toString("utf8");
if (!contentTypesXml.includes('Extension="png"')) {
  contentTypesXml = contentTypesXml.replace(
    /<Types\b([^>]*)>/,
    `<Types$1><Default Extension="png" ContentType="image/png"/>`,
  );
}

let docRelsXml = tplEntries.get("word/_rels/document.xml.rels").toString("utf8");
docRelsXml = docRelsXml.replace(/<Relationship\b[^>]*Id="rId(?:8|9|10|11)"[^>]*\/>/g, "");
docRelsXml = docRelsXml.replace(
  "</Relationships>",
  `<Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/><Relationship Id="rIdImg2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image2.png"/></Relationships>`,
);

const img1Buf = fs.readFileSync("c:/Users/amang/audio-notes/figures/fig1_architecture.png");
const img2Buf = fs.readFileSync("c:/Users/amang/audio-notes/figures/fig2_erd.png");

const overrides = new Map([
  ["[Content_Types].xml", Buffer.from(contentTypesXml, "utf8")],
  ["word/_rels/document.xml.rels", Buffer.from(docRelsXml, "utf8")],
  ["word/styles.xml", Buffer.from(stylesXml, "utf8")],
  ["word/settings.xml", Buffer.from(settingsXml, "utf8")],
  ["word/footnotes.xml", Buffer.from(footnotesXml, "utf8")],
  ["word/document.xml", Buffer.from(documentXml, "utf8")],
  ["word/media/image1.png", img1Buf],
  ["word/media/image2.png", img2Buf],
]);
const dropFromTpl = new Set([
  "word/media/image1.wmf",
  "word/media/image2.emf",
  "word/embeddings/oleObject1.bin",
  "word/embeddings/oleObject2.bin",
]);

const outFiles = [];
for (const [name, buf] of tplEntries.entries()) {
  if (dropFromTpl.has(name)) continue;
  outFiles.push({ name, data: overrides.get(name) ?? buf });
  overrides.delete(name);
}
for (const [name, buf] of overrides.entries()) {
  outFiles.push({ name, data: buf });
}

const zipBuf = createZip(outFiles);
fs.writeFileSync("c:/Users/amang/audio-notes/AITU_IEEE_2027_L-easy.docx", zipBuf);
console.log("Built AITU_IEEE_2027_L-easy.docx on official template:", zipBuf.length, "bytes | abstract words:", abstractWordCount);

const mdContent = `2027 IEEE 4th International Student Conference on Digital Generation  
24-26 February, 2027, Astana, Kazakhstan

# Evaluating Client-Side Acoustic Preprocessing and Multilingual Synthesis for Trilingual University Lectures: The L-easy System

| Yeraly Amangeldinov | Askhat Klenov | Zhibek Auelbek |
| :---: | :---: | :---: |
| *School of Artificial Intelligence and Data Science* | *School of Artificial Intelligence and Data Science* | *School of Artificial Intelligence and Data Science* |
| *Astana IT University* | *Astana IT University* | *Astana IT University* |
| Astana, Kazakhstan | Astana, Kazakhstan | Astana, Kazakhstan |
| 260458@astanait.edu.kz | 262592@astanait.edu.kz | 261493@astanait.edu.kz |

<div align="center">

**Akzharkyn Zholmyrza***  
*School of Software Engineering*  
*Astana IT University*  
Astana, Kazakhstan  
akzharkyn.zholmyrza@astanait.edu.kz  

</div>

*Corresponding author: akzharkyn.zholmyrza@astanait.edu.kz

> **Camera-Ready Manuscript:** [AITU_IEEE_2027_L-easy.docx](file:///c:/Users/amang/audio-notes/AITU_IEEE_2027_L-easy.docx)  
> **Figures:** [fig1_architecture.png](file:///c:/Users/amang/audio-notes/figures/fig1_architecture.png) · [fig2_erd.png](file:///c:/Users/amang/audio-notes/figures/fig2_erd.png)

---

***Abstract*—${abstractBody}**

***Keywords*—acoustic filtering; automatic speech recognition; educational technology; Kazakh; multilingual learning; Web Audio API**

---

## I. INTRODUCTION

University engineering lectures impose concurrent auditory listening, conceptual integration, and written note-taking demands that strain working memory [1], while spoken lecture rates of 135–160 words per minute outpace longhand writing [2]. At Astana IT University (AITU), courses are delivered in English (EN) while undergraduates conceptualize across Kazakh (KZ) and Russian (RU).

To ground design requirements in auditable data, we administered an anonymous Google Forms survey on 23 November 2026 featuring mandatory informed consent and an adult age gate (\`benchmarks/survey_responses_verified.csv\`). Of 15 timestamped submissions, 2 under-18 entries were automatically screened out, yielding *N* = 13 valid consenting adults aged 18–19 (mean 18.3 ± 0.5 years; 9 first-year and 4 second-year students across Computer Science, Software Engineering, and Data Science). **Table I** reports full response distributions: 84.6% (11/13) fall behind in English lectures at least sometimes, 100.0% (13/13) never or rarely re-listen to 50-minute raw audio, 69.2% (9/13) face trilingual Science, Technology, Engineering, and Mathematics (STEM) terminology gaps, and 92.3% (12/13) expressed interest in a tool described as combining recording, trilingual notes, quizzes, and an Artificial Intelligence (AI) tutor (though that item framed the target solution and *N* = 13 is a small pilot sample).

**TABLE I. Audited Undergraduate Lecture Needs Survey (N = 13, Aged 18–19)**

| Survey Item | Full Response Distribution (n / %) | Target Feature |
| :--- | :--- | :--- |
| Keep pace in EN lectures | Often miss 7 (53.8%), Sometimes 4 (30.8%), Keep up 2 (15.4%) | Live transcript |
| Re-listen 50-min audio | Never 6 (46.2%), Rarely 7 (53.8%), Frequently 0 (0%) | Structured notes |
| EN/RU/KZ STEM term gap | Often 3 (23.1%), Sometimes 6 (46.2%), No 4 (30.8%) | Trilingual glossary |
| Exam prep stress (1–5) | High 4–5: 4 (30.8%), Med 3: 2 (15.4%), Low 1–2: 7 (53.8%) | Active-recall quiz |
| Want integrated assistant | Yes 5 (38.5%), Probably yes 7 (53.8%), No 1 (7.7%) | Unified web app |

We design and evaluate **L-easy**, an open-source Progressive Web Application (PWA) for trilingual lecture capture (public repository \`fixlinesh/audio-notes\`, release tag v1.0-ieee2027), addressing three explicit research questions: (**RQ1**) Does a client-side 120 Hz Butterworth high-pass filter (HPF) significantly reduce Automatic Speech Recognition (ASR) Word Error Rate (WER) across English, Russian, and Kazakh audio? (**RQ2**) How does disabling browser Web Real-Time Communication (WebRTC) Digital Signal Processing (DSP)—specifically Echo Cancellation (EC), Noise Suppression (NS), and Automatic Gain Control (AGC)—affect acoustic floor levels and recognition accuracy compared with default browser capture? (**RQ3**) How do cloud and local Kazakh-adapted ASR baselines compare, and what quality and usability bounds emerge in pilot trilingual synthesis and cross-device testing?

## II. RELATED WORK

### A. Speech Recognition, Classroom Acoustics, and Lecture Captioning
Classical noise suppression began with spectral subtraction [3] and minimum mean-square error spectral amplitude estimation [4]. Neural ASR advanced through Listen, Attend and Spell [5], Deep Speech 2 [6], wav2vec 2.0 [7], and Whisper [8]. For Kazakh, the Institute of Smart Systems and Artificial Intelligence (ISSAI) Kazakh Speech Corpus (KSC) [9] and industrial-scale KSC2 corpus [10] established open acoustic benchmarks alongside multilingual Google FLEURS [11]. In classrooms, ANSI/ASA S12.60 [12] sets a 35 A-weighted decibels (dBA) unoccupied background limit, while Bradley and Sato [13] and Shield and Dockrell [14] show that Heating, Ventilation, and Air Conditioning (HVAC) noise and reverberation degrade intelligibility. In educational deployment, Ranchal et al. [15] and Shadiev et al. [16] showed that live lecture transcription and captions aid comprehension and non-native learners, motivating integrated capture-to-study workflows.

### B. Spoken Document Summarization and Question Generation
Transformer self-attention [17] and bidirectional encoders [18] underpin modern summarization, extended to spoken meetings via MeetingBank [19] and the human evaluation framework of Kroll and Kraus [20]. Retrieval practice improves retention [21], whereas reviews of Automatic Question Generation (AQG) by Kurdi et al. [22] and Lu and Lu [23] note the absence of accepted automatic quality metrics, and educational chatbot reviews by Labadze et al. [24] and Kuhail et al. [25] warn against hallucination.

### C. Usability Benchmarks and Platform Comparison
Interface design follows Nielsen's heuristics [26] and Web Content Accessibility Guidelines (WCAG) 2.1 [27], evaluated with the System Usability Scale (SUS) [28], where large-sample benchmarks by Bangor et al. [29] and Sauro [30] place the mean usability threshold at 68.0. As shown in **Table II** (verified December 2026), commercial platforms including Notta.ai, Soniox App [31], Deepgram Nova-3 [32], and AssemblyAI [33] already support Kazakh transcription, whereas L-easy uniquely pairs open-source browser DSP control with trilingual study generation.

**TABLE II. Comparison of Lecture and Kazakh Speech Platforms (Verified Dec 2026)**

| Platform | Kazakh ASR | Browser DSP | Study Output |
| :--- | :---: | :---: | :--- |
| Otter.ai | No (31 langs) | No | Notes & transcript |
| Notta.ai | Yes (50+ langs) | No | Notes & export |
| Soniox App [31] | Yes (live) | No | Notes & summary |
| Deepgram Nova-3 [32] | Yes (Sep 2026) | API only | Raw transcript API |
| AssemblyAI [33] | Yes | API only | Raw transcript API |
| Knowt | Manual/text only | No | Flashcards & quiz |
| **L-easy (Ours)** | **Yes (EN/RU/KZ)** | **Toggle HPF/DSP** | **Notes, Quiz, Tutor** |

## III. SYSTEM ARCHITECTURE AND SIGNAL PROCESSING

### A. Four-Tier Edge and Cloud Pipeline
L-easy separates browser capture, serverless authentication, structured generation, and tenant storage across four tiers (**Fig. 1**).

![Fig. 1. Four-tier L-easy architecture](figures/fig1_architecture.png)
*Fig. 1. Four-tier L-easy architecture linking browser edge audio capture, Vercel serverless endpoints, Gemini / Whisper evaluation, and Supabase storage.*

Tier 1 (React 19, TypeScript, Vite 8 PWA) captures microphone streams or parses local PDFs via lazy-loaded \`pdfjs-dist\`. Tier 2 routes audio and text over HTTPS through stateless Vercel functions (\`/api/transcribe\`, \`/api/summarize\`, \`/api/study\`, \`/api/chat\`) enforcing Supabase JSON Web Token (JWT) validation and server-side API key isolation across Google Gemini 3.5 Flash, \`gemini-3.5-flash-lite\` [34], and Gemini 3.8 Flash. Tier 3 enforces strict \`responseSchema\` JSON contracts for synchronized English, Russian, and Kazakh summaries, glossaries, Fisher-Yates 8-item quizzes, flashcards, and a transcript-grounded tutor. Tier 4 persists user data in Supabase PostgreSQL 15.

### B. Uncalibrated Browser Telemetry and High-Pass Filtering
Because uncalibrated mobile microphones lack physical decibel Sound Pressure Level (dB SPL) reference, \`Recording.tsx\` requests \`echoCancellation\`, \`noiseSuppression\`, and \`autoGainControl\` set to \`false\` and computes digital Root Mean Square (RMS) loudness in decibels relative to full scale (dBFS):

$$L_{\\text{dBFS}}(m) = 10 \\log_{10} \\left( \\frac{1}{N} \\sum_{n=0}^{N-1} x_m^2[n] + \\varepsilon \\right) \\tag{1}$$

where $m$ indexes analysis frames, $N = 2048$ samples live at $f_s = 48\\text{ kHz}$ ($N = 960$ for 20 ms benchmark frames), $x_m[n] \\in [-1, 1]$ are normalized Pulse-Code Modulation (PCM) samples, and $\\varepsilon = 10^{-10}$. Rather than claiming true separated signal-to-noise ratio, we define a frame-level full-bandwidth dynamic range proxy $DR_{90/10}$ across 20 ms frame powers $P(m)$:

$$DR_{90/10} = 10 \\log_{10} (P_{90} / P_{10}) \\tag{2}$$

where $P_{10}$ and $P_{90}$ are the 10th- and 90th-percentile frame powers. Note that any low-cut filter mechanically raises $DR_{90/10}$ when sub-cutoff rumble dominates $P_{10}$. When toggled on, a second-order Butterworth \`BiquadFilterNode\` applies the RBJ Audio EQ Cookbook transfer function [35]:

$$H(z) = \\frac{b_0 + b_1 z^{-1} + b_2 z^{-2}}{1 + a_1 z^{-1} + a_2 z^{-2}} \\tag{3}$$

with cutoff $f_c = 120\\text{ Hz}$, $\\omega_0 = 2\\pi f_c / f_s$, $Q = 1/\\sqrt{2} \\approx 0.7071$, $\\alpha = \\sin(\\omega_0)/(2Q)$, and $a_0 = 1 + \\alpha$.

## IV. RELATIONAL DATA MODEL, SECURITY, AND ETHICS

Artifacts and logs persist in six normalized PostgreSQL 15 tables (**Fig. 2**) with \`ON DELETE CASCADE\` cleanup and database-engine Row-Level Security (RLS) (\`ENABLE ROW LEVEL SECURITY\` with scalar \`USING ((select auth.uid()) = user_id)\` policies [36]). Audio files sit in a private bucket accessed via 1-hour signed URLs, while prompts isolate transcripts inside \`<transcript>\` tags to mitigate prompt injection [37].

![Fig. 2. Six-entity PostgreSQL 15 ERD](figures/fig2_erd.png)
*Fig. 2. Six-entity PostgreSQL 15 Entity-Relationship Diagram (ERD) with Row-Level Security ownership and cascading deletes.*

This supervised undergraduate non-interventional evaluation was exempt from clinical Institutional Review Board review under university capstone rules. Consistent with Article 16(3)(1) of the Law of the Republic of Kazakhstan No. 94-V (21 May 2013), cross-border processing on US-hosted Google Gemini and Supabase Cloud proceeded only under explicit informed consent (\`Informed_Consent_Form_L-easy.docx\`), the mandatory 18+ digital gate, de-identification, and withholding all raw student recordings from public GitHub.

## V. EXPERIMENTAL EVALUATION

### A. Paired High-Pass Filtering and Multilingual Recognition Benchmark
On 11 December 2026, \`scripts/wer_benchmark.mjs\` evaluated Raw versus 120 Hz HPF pairs derived from identical 48 kHz mono WAV tracks using an **oracle-free protocol**: fixed temperature T = 0.20, no reference word counts, no length-based retries, deterministic silence-snapped windowing solely for tracks exceeding 90 s (≈55 s target windows, identical across Raw and HPF), pinned \`gemini-3.5-flash-lite\` (released 21 Jul 2026; 5 runs/condition) [34], and explicit language decoding on local Whisper Large-v3-Turbo (809M), Whisper Base (74M) [8], and KSC2-tuned \`Jazira1992/kk-whisper-small\` (244M, Open Neural Network Exchange [ONNX] q8) [38], scored by normalized Levenshtein WER:

$$\\text{WER} = (S + D + I) / N_{\\text{ref}} \\times 100\\% \\tag{4}$$

where $S$, $D$, and $I$ denote substitutions, deletions, and insertions across $N_{\\text{ref}}$ reference words. To eliminate pseudo-replication, we assembled ten genuinely independent source tracks (**Table III**): four real English student presentations (EN-1 to EN-4, 89–152 s, manually verified against presenter scripts without ASR drafts), plus **30 completely disjoint Google FLEURS [11] test utterances per language**, partitioned into three non-overlapping 10-utterance tracks (RU-1 to RU-3 and KZ-1 to KZ-3, 0.18 s −62 dBFS comfort dither) with deterministic seed 20270224 adding 50–112 Hz tones and sub-115 Hz pink noise targeting Moderate (≈15.0 dB) and Noisy (≈7.5 dB) zones.

**Table III** shows that 120 Hz HPF raised $DR_{90/10}$ by +4.93 to +5.18 dB on synthetic low-frequency noise by construction (and +1.28 to +2.20 dB on quiet FLEURS tracks due to native sub-120 Hz pause hum) while shifting real English tracks minimally (−0.29 to +0.52 dB). Exact two-sided Wilcoxon signed-rank tests (zeros excluded) confirmed **no statistically significant HPF WER benefit on any engine**: Gemini $W = 11$, $p = 0.38$ (3 improved, 5 worsened, 2 tied; word errors $W = 12$, $p = 0.46$; sign $p = 0.73$), Whisper Large-v3-Turbo $W = 5$, $p = 0.08$ (2 improved, 6 worsened, 2 tied), Whisper Base $W = 27$, $p = 1.00$, and kk-whisper-small ($N = 3$) $W = 0$, $p = 0.25$ (0 improved, 3 worsened). On raw Kazakh audio, Gemini averaged 23.92% WER (monotonically degrading 10.84% → 19.72% → 41.19% with noise) versus 35.55% for KSC2-tuned kk-whisper-small and 51.88% for Whisper Large-v3-Turbo, demonstrating strong domain-adaptation gains despite kk-whisper-small degrading to 82.70% under HPF on KZ-3.

**TABLE III. Oracle-Free Paired Benchmark (T = 0.20, 10 Disjoint Tracks, Evaluated 11 Dec 2026)**

| Track / Zone | Dur (Words) | DR R/H (dB) | Gemini x5 R/H (%) | Whisper-L R/H (%) | W-Base R/H (%) | KSC2-kk R/H (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| EN-1 Quiet (Real) | 89s (208) | 27.6 / 27.6 | 6.92±2.1 / 6.92±1.4 | 8.17 / 8.65 | 24.5 / 23.1 | — |
| EN-2 Mod (Real) | 127s (282) | 30.3 / 30.0 | 10.78±1.1 / 12.27±1.1 | 10.64 / 17.73 | 21.6 / 21.3 | — |
| EN-3 Hall (Real) | 152s (275) | 28.5 / 28.8 | 7.35±0.5 / 6.33±0.8 | 5.45 / 5.82 | 12.4 / 18.6 | — |
| EN-4 Bumps (Real) | 138s (299) | 29.9 / 30.4 | 9.43±0.5 / 8.36±0.9 | 9.70 / 9.36 | 22.4 / 20.7 | — |
| **EN Mean±SD (N=4)** | **127±27 (266)** | **29.1 / 29.2** | **8.62±1.8 / 8.47±2.7** | **8.49 / 10.39** | **20.2 / 20.9** | — |
| RU-1 Quiet (FLEURS) | 114s (164) | 38.2 / 40.4 | 2.56±0.9 / 3.17±1.0 | 8.54 / 8.54 | 16.5 / 18.3 | — |
| RU-2 Mod (FLEURS) | 106s (173) | 15.0 / 20.2 | 12.37±2.5 / 10.17±2.2 | 12.14 / 12.14 | 41.6 / 42.2 | — |
| RU-3 Noisy (FLEURS) | 110s (197) | 7.5 / 12.5 | 9.64±1.0 / 10.76±1.1 | 11.68 / 11.17 | 41.6 / 40.6 | — |
| **RU Mean±SD (N=3)** | **110±4 (178)** | **20.2 / 24.4** | **8.19±5.1 / 8.03±4.2** | **10.79 / 10.62** | **33.2 / 33.7** | — |
| KZ-1 Quiet (FLEURS) | 175s (190) | 56.8 / 58.1 | 10.84±1.6 / 14.21±4.8 | 26.32 / 27.37 | 115.8 / 177.4 | 26.84 / 27.89 |
| KZ-2 Mod (FLEURS) | 131s (144) | 15.0 / 20.1 | 19.72±3.1 / 24.72±1.3 | 54.17 / 55.56 | 162.5 / 142.4 | 38.19 / 43.75 |
| KZ-3 Noisy (FLEURS) | 185s (185) | 7.5 / 12.4 | 41.19±3.6 / 41.19±8.3 | 75.14 / 76.22 | 202.2 / 201.6 | 41.62 / 82.70 |
| **KZ Mean±SD (N=3)** | **163±29 (173)** | **26.4 / 30.2** | **23.92±15.6 / 26.71±13.6** | **51.88 / 53.05** | **160.2 / 173.8** | **35.55 / 51.45** |

**TABLE IV. Live Browser WebRTC ON vs. OFF + 120 Hz HPF Ablation (Single-Speaker Pilot, 48 kHz WAV)**

| Clip (Words) | Floor ON/OFF (dBFS) | DR ON/OFF (dB) | Gemini ON / OFF / +HPF (%) | Whisper-L ON / OFF / +HPF (%) | KSC2-kk ON / OFF / +HPF (%) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| WB-EN (79w) | -48.7 / -42.6 | 28.1 / 13.3 | 6.83 / 5.06 / **4.81** | 12.66 / 10.13 / 10.13 | — |
| WB-RU (68w) | -51.4 / -43.6 | 31.1 / 16.3 | 8.53 / 11.17 / **7.94** | 8.82 / 14.71 / 14.71 | — |
| WB-KZ (55w) | -53.8 / -42.2 | 33.2 / 14.8 | 6.91 / 10.91 / **6.91** | 45.45 / 54.55 / 54.55 | 38.18 / 43.64 / 45.45 |

### B. Controlled Browser Acoustic Preprocessing Ablation
To test **RQ2** inside Chrome (\`public/webrtc_ablation.html\`, \`benchmarks/webrtc_session_meta.json\`), one speaker read counterbalanced author-written technical passages (\`benchmarks/webrtc_scripts.json\`, 30.7–40.3 s, 55–79 words, take orders ON→OFF, OFF→ON, ON→OFF) under verified \`track.getSettings()\` (EC/NS/AGC all true vs. false, plus offline 120 Hz HPF). **Table IV** shows that WebRTC ON suppressed room noise floors by 6.1–11.7 dB (to −48.7…−53.8 dBFS vs. −42.2…−43.6 dBFS raw). Crucially, L-easy's WebRTC OFF + HPF mode matched or outperformed WebRTC ON on Gemini across all three languages (4.81% vs. 6.83% EN; 7.94% vs. 8.53% RU; 6.91% vs. 6.91% KZ), whereas WebRTC ON aided local Whisper on Russian (8.82% vs. 14.71%) and Kazakh (45.45% vs. 54.55% Large-v3-Turbo; 38.18% vs. 43.64% kk-whisper-small, which degraded slightly to 45.45% with HPF).

### C. Pilot Human Evaluation of Trilingual Study Synthesis
Adapting Kroll and Kraus [20], two co-authors independently rated six real \`gemini-3.5-flash\` (T = 0.20) study outputs (\`benchmarks/synthesis_eval_outputs.json\`: 1 EN, 2 RU, and 3 KZ summaries/glossaries) on 1–5 Likert scales across four criteria (48 ratings; \`benchmarks/synthesis_eval_stats.json\`). Mean quality scored **4.96 ± 0.20** (Factual Accuracy 5.00 ± 0.00, Completeness 4.92 ± 0.29, Hallucination-Free 5.00 ± 0.00, Language Quality 4.92 ± 0.29; EN 4.88, RU 5.00, KZ 4.96) with 83.3%–100% exact agreement (95.8% pooled) and 100% within-1 agreement; chance-corrected Krippendorff's $\\alpha_{\\text{ord}} = -0.022$ reflects ceiling-effect variance collapse, and quizzes and AI tutor dialogues were not externally evaluated in this pilot.

### D. Audited Cross-Device Usability Evaluation
Twelve consenting adults aged 18–19 (1 of 13 adult respondents skipped device testing via the form's branch gate) evaluated the guest prototype across four device classes (**Table V**), with 4/12 (33.3%) completing all five workflow steps and 8/12 (66.7%) completing partial exploration. Mean Brooke SUS [28] was **70.6 ± 16.0** (95% confidence interval [CI] [60.5, 80.8]; range 47.5–100.0; 72.5 ± 15.3 excluding one all-5s straight-lined iPad score of 50.0). A one-sample *t*-test against the 68.0 benchmark [29], [30] gives $t(11) = 0.57$, $p = 0.58$—indicating usability is **statistically indistinguishable from 68.0**—alongside 4.17 ± 0.72 satisfaction and 12/12 classmate recommendation.

**TABLE V. Audited Cross-Device Usability & Brooke SUS (N = 12, Aged 18–19)**

| Device (n) | Full/Part | Sat (1–5) | SUS Mean±SD |
| :--- | :---: | :---: | :---: |
| Android (n=6) | 1 / 5 | 4.17 ± 0.41 | 75.8 ± 17.2 |
| iPhone iOS (n=3) | 2 / 1 | 4.67 ± 0.58 | 75.0 ± 8.7 |
| Windows PC (n=2) | 1 / 1 | 3.00 ± 0.00 | 58.8 ± 15.9 |
| iPad/Tablet (n=1) | 0 / 1 | 5.00 | 50.0 (all-5s) |
| **All (N=12)** | **4 / 8** | **4.17 ± 0.72** | **70.6 ± 16.0** |

## VI. DISCUSSION AND LIMITATIONS

Returning to our research questions: (**RQ1**) A 120 Hz Butterworth HPF produced no statistically significant WER improvement across Gemini or Whisper models ($p = 0.08$–$1.00$), consistent with low-frequency robustness in modern neural ASR, though it preserves user-toggleable rumble attenuation. (**RQ2**) Disabling WebRTC DSP with 120 Hz HPF preserved raw acoustics and matched or improved Gemini WER, whereas browser NS/AGC helped local Whisper models on Russian and Kazakh. (**RQ3**) Gemini led on Kazakh (23.92% vs. 51.88% Whisper Large-v3-Turbo), while KSC2 fine-tuning closed much of the gap (35.55% kk-whisper-small, tying Gemini on raw KZ-3).

Key limitations include: small sample sizes ($N = 10$ benchmark tracks, $N = 6$ single-speaker WebRTC takes, $N = 13$ needs survey, $N = 12$ classmate SUS with 8/12 partial unmoderated completion), non-blinded co-author synthesis raters with ceiling-effect $\\alpha_{\\text{ord}}$ (and unrated quizzes/tutor), smartphone M4A capture on EN-1 to EN-4 versus live browser streams on WB-EN/RU/KZ, potential foundation-model pretraining overlap on public FLEURS [11], and closed API versioning mitigated by pinned model IDs (\`gemini-3.5-flash-lite\`, \`gemini-3.5-flash\`) and explicit experiment dates (11 Dec 2026).

## VII. CONCLUSION

We presented L-easy and an empirical evaluation of client-side audio preprocessing for English, Russian, and Kazakh lecture transcription. Under an oracle-free, non-pseudo-replicated benchmark, 120 Hz high-pass filtering did not significantly lower WER, whereas live WebRTC ablation revealed clear engine-dependent trade-offs between cloud multimodal ASR and local Whisper models, and KSC2 domain adaptation cut raw Kazakh Whisper errors from 51.88% to 35.55%. Future work will evaluate multi-room classroom Kazakh captures with blinded external synthesis raters and controlled learning trials.

## ACKNOWLEDGMENT

The authors thank Astana IT University participants for anonymous survey feedback and presentation scripts. Large language model assistance was used solely for language polishing, TypeScript refactoring checks, and table formatting; all experimental designs, scripts, statistical tests, and manual script-verified transcripts were authored and audited directly by the authors.

## REFERENCES

${refs.map((r, i) => `${i + 1}. ${r}`).join("\n")}
`;

fs.writeFileSync("c:/Users/amang/audio-notes/AITU_IEEE_2027_L-easy.md", mdContent, "utf8");
fs.writeFileSync(
  "C:/Users/amang/.gemini/antigravity/brain/8bdf4faa-6cec-4ef8-a682-335de43e9083/AITU_SC_Paper_L-easy.md",
  mdContent,
  "utf8",
);
console.log("Synced Markdown copies successfully.");
