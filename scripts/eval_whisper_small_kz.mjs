import fs from "node:fs";
import { decodeWavOrRawPcm, applyHighPassBiquad, computeWerCer, meanAndSampleSd } from "./wer_benchmark.mjs";

function resampleTo16k(samples, fromRate) {
  const targetRate = 16000;
  if (fromRate === targetRate) return Float32Array.from(samples);
  if (fromRate === 48000) {
    const outLen = Math.floor(samples.length / 3);
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const idx = i * 3;
      out[i] = (samples[idx] + samples[idx + 1] + samples[idx + 2]) / 3;
    }
    return out;
  }
  const ratio = fromRate / targetRate;
  const outLen = Math.floor(samples.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = samples[i0] * (1 - frac) + samples[i1] * frac;
  }
  return out;
}

const manifest = JSON.parse(fs.readFileSync("benchmarks/manifest_all_10.json", "utf8")).filter(
  (m) => m.language === "Kazakh",
);

const modUrl = new URL("../benchmarks/tools/node_modules/@huggingface/transformers/dist/transformers.node.mjs", import.meta.url);
const { pipeline } = await import(modUrl.href);

console.log("[Untuned Baseline] Loading Xenova/whisper-small (dtype=q8)...");
const transcriber = await pipeline("automatic-speech-recognition", "Xenova/whisper-small", { dtype: "q8" });

const results = [];
for (const item of manifest) {
  const rawBuf = fs.readFileSync(item.wavPath);
  const dec = decodeWavOrRawPcm(rawBuf);
  const hpfSamples = applyHighPassBiquad(dec.samples, dec.sampleRate, 120, 0.707);

  const raw16k = resampleTo16k(dec.samples, dec.sampleRate);
  const hpf16k = resampleTo16k(hpfSamples, dec.sampleRate);

  const outRaw = await transcriber(raw16k, {
    language: "kazakh",
    task: "transcribe",
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: true,
  });
  const outHpf = await transcriber(hpf16k, {
    language: "kazakh",
    task: "transcribe",
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: true,
  });

  const textRaw = (outRaw?.text ?? "").trim();
  const textHpf = (outHpf?.text ?? "").trim();
  const mRaw = computeWerCer(item.referenceText, textRaw, "Kazakh");
  const mHpf = computeWerCer(item.referenceText, textHpf, "Kazakh");

  console.log(`  ${item.id}: Raw=${mRaw.werPct}% (${mRaw.distance}w) | HPF=${mHpf.werPct}% (${mHpf.distance}w)`);
  results.push({
    id: item.id,
    zone: item.zone,
    refWords: mRaw.refWords,
    rawWerPct: mRaw.werPct,
    rawErrWords: mRaw.distance,
    hpfWerPct: mHpf.werPct,
    hpfErrWords: mHpf.distance,
    deltaWerPct: +(mHpf.werPct - mRaw.werPct).toFixed(2),
    rawText: textRaw,
    hpfText: textHpf,
  });
}

if (typeof transcriber.dispose === "function") await transcriber.dispose();

const rawStats = meanAndSampleSd(results.map((r) => r.rawWerPct));
const hpfStats = meanAndSampleSd(results.map((r) => r.hpfWerPct));
const summary = {
  model: "Xenova/whisper-small",
  dtype: "q8",
  experimentDate: new Date().toISOString().slice(0, 10),
  rawMeanSd: rawStats,
  hpfMeanSd: hpfStats,
  tracks: results,
};
fs.writeFileSync("benchmarks/results_whisper_small_kz.json", JSON.stringify(summary, null, 2), "utf8");
console.log(`Summary Raw=${rawStats.mean}±${rawStats.sd}% | HPF=${hpfStats.mean}±${hpfStats.sd}%`);
