#!/usr/bin/env node
/**
 * Generates real trilingual L-easy summaries using the exact production prompt
 * and strict responseSchema from `api/summarize.ts`, producing a 6-item pack
 * for multi-rater Kroll & Kraus [18] human evaluation.
 *
 * Outputs:
 *   - benchmarks/synthesis_eval_outputs.json
 *   - Injects embedded data into public/eval_synthesis.html (so it works offline via file:// and HTTP)
 */

import fs from "node:fs";
import path from "node:path";

function loadEnvFile(envPath = ".env") {
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    topicTitle: {
      type: "STRING",
      description:
        "A concise, specific topic title of this lecture (3-6 words) in the output language based strictly on what was actually discussed.",
    },
    explanation: {
      type: "STRING",
      description:
        "A comprehensive, detailed academic explanation covering all main topics and concepts of the lecture in 6-10 rich, informative sentences.",
    },
    simplified: {
      type: "STRING",
      description:
        "A clear, detailed step-by-step breakdown explaining the concepts simply with everyday analogies and examples in 5-8 sentences.",
    },
    keyPoints: {
      type: "ARRAY",
      items: { type: "STRING" },
      description: "6-10 detailed and informative key points capturing the core insights of the lecture.",
    },
    terms: {
      type: "ARRAY",
      items: { type: "STRING" },
      description: "5-12 important terms and definitions mentioned in the lecture.",
    },
    example: {
      type: "STRING",
      description: "A practical example or case study from or consistent with the lecture.",
    },
  },
  required: ["topicTitle", "explanation", "simplified", "keyPoints", "terms", "example"],
};

const CANDIDATE_MODELS = [
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.7-flash",
  "gemini-3.8-flash",
];

async function synthesizeOnce({ apiKey, transcript, title, subject, sourceLanguage, outputLanguage }) {
  const prompt = `
You are an expert study assistant for university students. Your task is to provide a comprehensive, deep, and highly detailed summary of the lecture transcript provided below.
The transcript comes from speech recognition and may contain errors; fix obvious ones using context.
Provide a thorough and exhaustive breakdown of all topics, core arguments, concepts, and logical steps covered in the lecture. Do not be too brief — explain the concepts fully.
Write every field in ${outputLanguage}. Do not invent facts that are not supported by the lecture.

Lecture title: ${title}
Subject: ${subject}
Spoken language: ${sourceLanguage}

<transcript>
${transcript}
</transcript>
`;

  let lastErr = "";
  for (const model of CANDIDATE_MODELS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            signal: AbortSignal.timeout(45_000),
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.2,
                responseMimeType: "application/json",
                responseSchema: RESPONSE_SCHEMA,
              },
            }),
          },
        );
        if (res.ok) {
          const data = await res.json();
          const rawText = (data?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
          const parsed = JSON.parse(rawText);
          return { modelUsed: model, summary: parsed };
        }
        const errBody = await res.text();
        lastErr = `HTTP ${res.status} (${model}): ${errBody.slice(0, 200)}`;
        if (res.status === 429 || res.status === 503 || res.status >= 500) {
          await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
          continue;
        }
        break;
      } catch (err) {
        lastErr = `${model} attempt ${attempt + 1}: ${err?.message || err}`;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }
  throw new Error(`Synthesis failed across candidate models: ${lastErr}`);
}

async function main() {
  loadEnvFile(".env");
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Missing GEMINI_API_KEY in .env");
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync("benchmarks/manifest_all_10.json", "utf8"));
  const byId = new Map(manifest.map((m) => [m.id, m]));

  const specs = [
    {
      itemId: "SYN_01_EN_EN",
      clipId: "EN_01_STATS",
      title: "Demographic Changes & Famine Statistics",
      subject: "History of Kazakhstan",
      sourceLanguage: "English",
      outputLanguage: "English",
    },
    {
      itemId: "SYN_02_EN_RU",
      clipId: "EN_01_STATS",
      title: "Demographic Changes & Famine Statistics",
      subject: "History of Kazakhstan",
      sourceLanguage: "English",
      outputLanguage: "Russian",
    },
    {
      itemId: "SYN_03_EN_KZ",
      clipId: "EN_01_STATS",
      title: "Demographic Changes & Famine Statistics",
      subject: "History of Kazakhstan",
      sourceLanguage: "English",
      outputLanguage: "Kazakh",
    },
    {
      itemId: "SYN_04_EN_KZ",
      clipId: "EN_03_MUSEUM",
      title: "Karlag Historical Briefing",
      subject: "History of Kazakhstan",
      sourceLanguage: "English",
      outputLanguage: "Kazakh",
    },
    {
      itemId: "SYN_05_RU_RU",
      clipId: "RU_01_QUIET",
      title: "Russian Speech Corpus Topics",
      subject: "Multilingual Academic Speech",
      sourceLanguage: "Russian",
      outputLanguage: "Russian",
    },
    {
      itemId: "SYN_06_KZ_KZ",
      clipId: "KZ_01_QUIET",
      title: "Kazakh Speech Corpus Topics",
      subject: "Multilingual Academic Speech",
      sourceLanguage: "Kazakh",
      outputLanguage: "Kazakh",
    },
  ];

  const items = [];
  for (const s of specs) {
    const clip = byId.get(s.clipId);
    if (!clip) throw new Error(`Clip ${s.clipId} not found in manifest_all_10.json`);
    console.log(`[Synthesis] Generating ${s.itemId} (${s.clipId}: ${s.sourceLanguage} -> ${s.outputLanguage})...`);
    const { modelUsed, summary } = await synthesizeOnce({
      apiKey,
      transcript: clip.referenceText,
      title: s.title,
      subject: s.subject,
      sourceLanguage: s.sourceLanguage,
      outputLanguage: s.outputLanguage,
    });
    console.log(`  -> Done with ${modelUsed}: "${summary.topicTitle}" (${summary.terms?.length ?? 0} terms)`);
    items.push({
      itemId: s.itemId,
      clipId: s.clipId,
      sourceLanguage: s.sourceLanguage,
      outputLanguage: s.outputLanguage,
      modelUsed,
      temperature: 0.2,
      generatedAt: new Date().toISOString(),
      sourceTranscript: clip.referenceText,
      output: summary,
    });
  }

  const outJsonPath = path.resolve("benchmarks/synthesis_eval_outputs.json");
  const payload = {
    protocol: "Kroll & Kraus (Interspeech 2024) 4-criterion 1-5 human evaluation",
    generatedAt: new Date().toISOString(),
    itemCount: items.length,
    items,
  };
  fs.writeFileSync(outJsonPath, JSON.stringify(payload, null, 2), "utf8");
  console.log(`\nWrote ${outJsonPath} (${items.length} items).`);

  const evalHtmlPath = path.resolve("public/eval_synthesis.html");
  if (fs.existsSync(evalHtmlPath)) {
    const markerStart = "/*__SYNTHESIS_DATA_START__*/";
    const markerEnd = "/*__SYNTHESIS_DATA_END__*/";
    let html = fs.readFileSync(evalHtmlPath, "utf8");
    const i0 = html.indexOf(markerStart);
    const i1 = html.indexOf(markerEnd);
    if (i0 !== -1 && i1 !== -1 && i1 > i0) {
      const replacement = `${markerStart}\nwindow.__SYNTHESIS_EVAL_DATA__ = ${JSON.stringify(payload, null, 2)};\n${markerEnd}`;
      html = html.slice(0, i0) + replacement + html.slice(i1 + markerEnd.length);
      fs.writeFileSync(evalHtmlPath, html, "utf8");
      console.log(`Embedded synthesis data into ${evalHtmlPath}.`);
    }
  }
}

await main();
