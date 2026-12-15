#!/usr/bin/env node
/**
 * Computes inter-rater agreement and per-criterion / per-language summary scores
 * for Kroll & Kraus [18] human evaluation CSV exports from `public/eval_synthesis.html`.
 *
 * Computes:
 *   - Mean +/- sample SD per criterion (Factual Accuracy, Completeness, Hallucination-Free, Language & Terminology Quality)
 *   - Pooled overall Mean +/- SD across all criteria
 *   - Mean +/- SD broken down by output language (English, Russian, Kazakh)
 *   - Exact agreement (%) and within-1-point agreement (%) across rater pairs
 *   - Pairwise linearly weighted Cohen's kappa (k_w)
 *   - Multi-rater ordinal Krippendorff's alpha (alpha_ord)
 *
 * Usage:
 *   node scripts/analyze_synthesis_eval.mjs <rater1.csv> <rater2.csv> [rater3.csv ...] [--out-json <path>]
 */

import fs from "node:fs";
import path from "node:path";

const CRITERIA = [
  { key: "factual_accuracy", label: "Factual Accuracy (1–5)" },
  { key: "completeness", label: "Completeness (1–5)" },
  { key: "hallucination_free", label: "Hallucination-Free (1–5)" },
  { key: "language_terminology_quality", label: "Language & Terminology (1–5)" },
];

function printHelp() {
  console.log(`Usage: node scripts/analyze_synthesis_eval.mjs <rater1.csv> <rater2.csv> [rater3.csv ...] [--out-json <file>]

Options:
  -h, --help         Show this help message
  --out-json <file>  Write machine-readable summary JSON`);
}

function parseCsv(text) {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field.trim());
    if (row.some(Boolean)) rows.push(row);
  }
  return rows;
}

function parseRaterFile(csvPath) {
  const rows = parseCsv(fs.readFileSync(csvPath, "utf8"));
  if (rows.length < 2) throw new Error(`CSV ${csvPath} has no data rows.`);
  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const col = (name) => headers.findIndex((h) => h.includes(name));
  const idx = {
    rater: col("rater"),
    itemId: col("item_id"),
    srcLang: col("source_lang"),
    outLang: col("output_lang"),
    factual: col("factual_accuracy"),
    complete: col("completeness"),
    halluc: col("hallucination_free"),
    langQual: col("language_terminology_quality"),
  };
  for (const k of ["itemId", "outLang", "factual", "complete", "halluc", "langQual"]) {
    if (idx[k] < 0) throw new Error(`CSV ${csvPath} missing column matching '${k}'.`);
  }

  const map = new Map();
  let raterName = path.basename(csvPath, path.extname(csvPath));
  for (const r of rows.slice(1)) {
    const itemId = r[idx.itemId]?.trim();
    if (!itemId) continue;
    if (idx.rater >= 0 && r[idx.rater]?.trim()) raterName = r[idx.rater].trim();
    const num = (i) => {
      const v = Number(r[i]);
      if (!Number.isFinite(v) || v < 1 || v > 5) {
        throw new Error(`Invalid score '${r[i]}' for ${itemId} in ${csvPath} (expected 1..5).`);
      }
      return v;
    };
    map.set(itemId, {
      itemId,
      sourceLanguage: idx.srcLang >= 0 ? r[idx.srcLang]?.trim() : "",
      outputLanguage: r[idx.outLang]?.trim(),
      scores: {
        factual_accuracy: num(idx.factual),
        completeness: num(idx.complete),
        hallucination_free: num(idx.halluc),
        language_terminology_quality: num(idx.langQual),
      },
    });
  }
  return { file: csvPath, raterName, items: map };
}

function meanSd(values) {
  const n = values.length;
  if (!n) return { n: 0, mean: null, sd: null, min: null, max: null };
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : 0;
  return {
    n,
    mean: Number(mean.toFixed(2)),
    sd: Number(sd.toFixed(2)),
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

/** Pairwise linearly weighted Cohen's kappa on 1..5 ordinal ratings. */
function weightedKappaLinear(aScores, bScores, levels = [1, 2, 3, 4, 5]) {
  const n = aScores.length;
  if (n === 0) return null;
  const k = levels.length;
  const idxMap = new Map(levels.map((v, i) => [v, i]));
  const O = Array.from({ length: k }, () => new Array(k).fill(0));
  const rowSum = new Array(k).fill(0);
  const colSum = new Array(k).fill(0);

  for (let i = 0; i < n; i++) {
    const r = idxMap.get(aScores[i]);
    const c = idxMap.get(bScores[i]);
    O[r][c] += 1 / n;
    rowSum[r] += 1 / n;
    colSum[c] += 1 / n;
  }

  let obsDisagree = 0;
  let expDisagree = 0;
  for (let r = 0; r < k; r++) {
    for (let c = 0; c < k; c++) {
      const w = Math.abs(r - c) / (k - 1);
      obsDisagree += w * O[r][c];
      expDisagree += w * rowSum[r] * colSum[c];
    }
  }
  if (expDisagree === 0) return obsDisagree === 0 ? 1 : 0;
  return Number((1 - obsDisagree / expDisagree).toFixed(3));
}

/**
 * Ordinal Krippendorff's alpha for reliability data matrix:
 * units = array of arrays of non-missing ordinal values (1..5).
 */
function krippendorffOrdinalAlpha(units) {
  const allVals = [];
  for (const u of units) {
    if (u.length >= 2) allVals.push(...u);
  }
  const N = allVals.length;
  if (N < 2) return null;

  const levels = [1, 2, 3, 4, 5];
  const nFreq = new Map(levels.map((v) => [v, 0]));
  for (const v of allVals) nFreq.set(v, (nFreq.get(v) || 0) + 1);

  const deltaSq = (c, k) => {
    if (c === k) return 0;
    const lo = Math.min(c, k);
    const hi = Math.max(c, k);
    let inner = 0;
    for (let g = lo; g <= hi; g++) {
      inner += nFreq.get(g) || 0;
    }
    const mid = inner - ((nFreq.get(lo) || 0) + (nFreq.get(hi) || 0)) / 2;
    return mid * mid;
  };

  let DoNum = 0;
  for (const u of units) {
    const m = u.length;
    if (m < 2) continue;
    let sumPairs = 0;
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < m; j++) {
        if (i !== j) sumPairs += deltaSq(u[i], u[j]);
      }
    }
    DoNum += sumPairs / (m - 1);
  }
  const Do = DoNum / N;

  let DeNum = 0;
  for (const c of levels) {
    for (const k of levels) {
      DeNum += (nFreq.get(c) || 0) * (nFreq.get(k) || 0) * deltaSq(c, k);
    }
  }
  const De = DeNum / (N * (N - 1));
  if (De === 0) return Do === 0 ? 1 : 0;
  return Number((1 - Do / De).toFixed(3));
}

function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.length === 0 || rawArgs.includes("--help") || rawArgs.includes("-h")) {
    printHelp();
    process.exit(0);
  }

  let outJsonPath = null;
  const csvFiles = [];
  for (let i = 0; i < rawArgs.length; i++) {
    if (rawArgs[i] === "--out-json") outJsonPath = rawArgs[++i] || null;
    else csvFiles.push(path.resolve(rawArgs[i]));
  }

  if (csvFiles.length < 2) {
    console.error("Provide at least 2 rater CSV files to compute inter-rater reliability.");
    process.exit(1);
  }

  const raters = csvFiles.map(parseRaterFile);
  const sharedIds = [...raters[0].items.keys()].filter((id) => raters.every((r) => r.items.has(id)));
  if (sharedIds.length === 0) {
    console.error("No shared item_id rows found across rater CSV files.");
    process.exit(1);
  }

  const lines = [];
  lines.push(`# Synthesis Quality & Inter-Rater Report (Kroll & Kraus [18])`);
  lines.push(`- **Raters (n=${raters.length}):** ${raters.map((r) => r.raterName).join(", ")}`);
  lines.push(`- **Shared evaluated items:** ${sharedIds.length}`);
  lines.push("");
  lines.push("## 1. Per-Criterion Scores & Reliability");

  const summary = {
    raterCount: raters.length,
    raters: raters.map((r) => r.raterName),
    itemCount: sharedIds.length,
    criteria: {},
    byOutputLanguage: {},
  };

  const pooledAllScores = [];
  const pooledUnits = [];
  let pooledExactPairs = 0;
  let pooledWithin1Pairs = 0;
  let pooledTotalPairs = 0;
  const disagreements = [];

  for (const crit of CRITERIA) {
    const allScores = [];
    const units = [];
    let exactAgree = 0;
    let within1Agree = 0;
    let totalPairs = 0;
    const kappas = [];

    for (const id of sharedIds) {
      const unitScores = raters.map((r) => r.items.get(id).scores[crit.key]);
      units.push(unitScores);
      pooledUnits.push(unitScores);
      allScores.push(...unitScores);
      pooledAllScores.push(...unitScores);
    }

    for (let a = 0; a < raters.length; a++) {
      for (let b = a + 1; b < raters.length; b++) {
        const sA = sharedIds.map((id) => raters[a].items.get(id).scores[crit.key]);
        const sB = sharedIds.map((id) => raters[b].items.get(id).scores[crit.key]);
        for (let i = 0; i < sharedIds.length; i++) {
          totalPairs++;
          pooledTotalPairs++;
          if (sA[i] === sB[i]) {
            exactAgree++;
            pooledExactPairs++;
          } else {
            disagreements.push({ itemId: sharedIds[i], criterion: crit.key, scores: [sA[i], sB[i]] });
          }
          if (Math.abs(sA[i] - sB[i]) <= 1) {
            within1Agree++;
            pooledWithin1Pairs++;
          }
        }
        const kw = weightedKappaLinear(sA, sB);
        if (kw !== null) kappas.push(kw);
      }
    }

    const st = meanSd(allScores);
    const meanKappa = kappas.length ? Number((kappas.reduce((a, b) => a + b, 0) / kappas.length).toFixed(3)) : null;
    const alphaOrd = krippendorffOrdinalAlpha(units);
    const exactPct = Number(((exactAgree / totalPairs) * 100).toFixed(1));
    const within1Pct = Number(((within1Agree / totalPairs) * 100).toFixed(1));

    summary.criteria[crit.key] = { ...st, exactPct, within1Pct, meanWeightedKappa: meanKappa, krippendorffAlphaOrd: alphaOrd };
    lines.push(
      `- **${crit.label}:** Mean **${st.mean} ± ${st.sd}** (range ${st.min}–${st.max}) | Exact=${exactPct}%, Within-1=${within1Pct}% | Mean $\\kappa_w$=${meanKappa}, Krippendorff $\\alpha_{\\text{ord}}$=${alphaOrd}`,
    );
  }

  const pooledStats = meanSd(pooledAllScores);
  const pooledAlpha = krippendorffOrdinalAlpha(pooledUnits);
  const pooledExactPct = Number(((pooledExactPairs / pooledTotalPairs) * 100).toFixed(1));
  const pooledWithin1Pct = Number(((pooledWithin1Pairs / pooledTotalPairs) * 100).toFixed(1));
  summary.pooledOverall = {
    ...pooledStats,
    pooledExactPairs,
    pooledTotalPairs,
    pooledExactPct,
    pooledWithin1Pct,
    disagreements,
    krippendorffAlphaOrd: pooledAlpha,
  };
  lines.push(
    `- **Pooled Across All Criteria (n=${pooledAllScores.length} ratings):** Mean **${pooledStats.mean} ± ${pooledStats.sd}** | Exact=${pooledExactPairs}/${pooledTotalPairs} (${pooledExactPct}%), Within-1=${pooledWithin1Pct}% | Overall Krippendorff $\\alpha_{\\text{ord}}$=${pooledAlpha}`,
  );

  lines.push("");
  lines.push("## 2. Breakdown by Output Language");
  const langs = Array.from(new Set(sharedIds.map((id) => raters[0].items.get(id).outputLanguage)));
  for (const lang of langs) {
    const langIds = sharedIds.filter((id) => raters[0].items.get(id).outputLanguage === lang);
    const critMap = {};
    const langPooled = [];
    for (const crit of CRITERIA) {
      const vals = [];
      for (const id of langIds) {
        for (const r of raters) {
          const v = r.items.get(id).scores[crit.key];
          vals.push(v);
          langPooled.push(v);
        }
      }
      critMap[crit.key] = meanSd(vals);
    }
    const lp = meanSd(langPooled);
    summary.byOutputLanguage[lang] = { itemCount: langIds.length, overall: lp, criteria: critMap };
    lines.push(
      `- **${lang} (${langIds.length} items, ${langPooled.length} ratings):** Overall **${lp.mean} ± ${lp.sd}** | Acc=${critMap.factual_accuracy.mean}, Comp=${critMap.completeness.mean}, HallucFree=${critMap.hallucination_free.mean}, LangQual=${critMap.language_terminology_quality.mean}`,
    );
  }

  console.log(lines.join("\n"));
  if (outJsonPath) {
    fs.writeFileSync(path.resolve(outJsonPath), JSON.stringify(summary, null, 2), "utf8");
    console.log(`\nWrote ${outJsonPath}`);
  }
}

main();
