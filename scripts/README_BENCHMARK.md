# Reproducible Paired Multilingual ASR & Filtering Benchmark (L-easy)

This harness executes paired acoustic evaluation (`Raw` vs. second-order `120 Hz` Butterworth high-pass Biquad filter, `Q = 0.707`) on identical WAV sources with normalized Levenshtein WER/CER, exact two-sided Wilcoxon signed-rank tests, and binomial sign tests.

## 1. Datasets & Track Preparation
- **English (`EN_01_STATS` to `EN_04_BUMPS`)**: Real coursework presentation clips paired with reference scripts verified manually against audio playback in `benchmarks/reference_transcripts/` (raw student audio is excluded pending publication consent).
- **Disjoint Russian & Kazakh (`RU_01`–`RU_03`, `KZ_01`–`KZ_03`)**: **30 distinct test utterances per language** (`10` completely disjoint utterances per acoustic zone: Quiet, Moderate `~15 dB P90/P10`, Noisy `~7.5 dB P90/P10`) from open CC-BY-4.0 **Google FLEURS** (`benchmarks/manifest_ru_kz_fleurs.json`), mixed deterministically (`seed = 20270224`) by `scripts/prepare_fleurs_multilingual.mjs`.

## 2. Oracle-Free Protocol & Baselines
- **Gemini 3.5 Flash-Lite:** Fixed temperature (`T = 0.20`) across all 5 runs, strict duration-only windowing for clips `> 90 s` (~45–55 s silence-snapped slices), and zero reference word-count (`expectedWords`) retries.
- **Local Whisper Baselines (`@huggingface/transformers`):** Explicit language decoding (`english` / `russian` / `kazakh`) with `Whisper Large-v3-Turbo` (809M), `Whisper Base` (74M), and KSC2-trained `Jazira1992/kk-whisper-small` (ONNX `q8` for Kazakh).

## 3. Reproducing Results
```bash
# Offline unit & DSP sanity checks:
node scripts/wer_benchmark.mjs --dry-run

# Reconstruct disjoint RU/KZ 3-zone WAVs from FLEURS metadata/cache:
node scripts/prepare_fleurs_multilingual.mjs

# Oracle-free strict single-model 5-run Gemini benchmark (requires GEMINI_API_KEY in .env) + local Whisper baselines:
node scripts/wer_benchmark.mjs benchmarks/manifest_all_10.json --gemini-runs 5 --strict-model --local-whisper --out-prefix all_10
```

Published outputs:
- `benchmarks/results_all_10.csv`
- `benchmarks/summary_all_10.md`
- `benchmarks/stats_all_10.json`
