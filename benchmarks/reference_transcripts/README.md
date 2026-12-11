# Reference Transcripts & Reproducibility Provenance

## 1. English Student Presentation Recordings (`EN_01_STATS` to `EN_04_BUMPS`)
- **Files:** `EN_01_STATS.txt`, `EN_02_SOURCES.txt`, `EN_03_MUSEUM.txt`, `EN_04_BUMPS.txt`
- **How references were created:** Each file contains the exact prepared English presentation script written by the student team for their History coursework presentations (`EN_01_STATS` to `EN_04_BUMPS`), verified against audio playback by listening so spoken deviations, phrasing, and numerals match what was actually recorded without using any ASR output (`Gemini` or `Whisper`) as a draft.
- **Notice verbatim speaker slip in `EN_04_BUMPS`:** In `EN_04_BUMPS.txt`, the phrase `"over 1.2 billion residents"` reflects the exact spoken slip made by the presenter on the audio recording (kept verbatim for honest WER scoring).
- **Audio withholding policy:** Raw student audio files (`benchmarks/audio/*.wav`, `.m4a`) are excluded from public Git commits pending explicit written audio publication consent (`Informed_Consent_Form_L-easy.docx`).

## 2. Disjoint Russian & Kazakh Google FLEURS Benchmarks (`RU_01`–`RU_03`, `KZ_01`–`KZ_03`)
- **Corpus:** `google/fleurs` (CC-BY-4.0), `test` split (`ru_ru` and `kk_kz`), prepared by `scripts/prepare_fleurs_multilingual.mjs`.
- **Zero pseudo-replication:** Each acoustic zone (`Quiet`, `Moderate`, `Noisy`) uses **10 completely disjoint test utterances** (30 distinct utterances per language, 0 overlap across zones):
  - `ru_ru Quiet (RU_01_QUIET)`: `[1819, 1781, 1926, 1917, 1751, 1692, 1757, 1791, 1903, 1762]` (`113.76 s`, `163` ref tokens)
  - `ru_ru Moderate (RU_02_MODERATE)`: `[1668, 1780, 1822, 1763, 1884, 1768, 1891, 1962, 1861, 1715]` (`105.96 s`, `169` ref tokens)
  - `ru_ru Noisy (RU_03_NOISY)`: `[1882, 1663, 1943, 1698, 1769, 1863, 1809, 1825, 1697, 1900]` (`109.86 s`, `198` ref tokens)
  - `kk_kz Quiet (KZ_01_QUIET)`: `[1788, 1708, 1994, 1956, 1965, 1706, 1886, 1859, 1756, 1691]` (`174.90 s`, `188` ref tokens)
  - `kk_kz Moderate (KZ_02_MODERATE)`: `[1664, 1899, 1692, 1746, 1686, 1844, 1816, 1840, 1987, 1889]` (`130.86 s`, `144` ref tokens)
  - `kk_kz Noisy (KZ_03_NOISY)`: `[1780, 1768, 1833, 1668, 1660, 1673, 1687, 1806, 1681, 1971]` (`184.50 s`, `183` ref tokens)
- **Deterministic acoustic mixing (`seed = 20270224`):**
  - Utterances are RMS-normalized (`-26 dBFS`) and separated by `0.18 s` of low-level `-62 dBFS` comfort dither.
  - `Quiet`: clean concatenated FLEURS speech (no artificial noise).
  - `Moderate`: additive `50–112 Hz` hum + sub-115 Hz pink noise + broadband room noise calibrated to `P90/P10 dynamic range = 15.0 dB`.
  - `Noisy`: same profile calibrated to `P90/P10 dynamic range = 7.5 dB`.
- Exact utterance transcriptions and aggregate metrics are published in `benchmarks/manifest_ru_kz_fleurs.json`, `benchmarks/results_all_10.csv`, `benchmarks/summary_all_10.md`, and `benchmarks/stats_all_10.json`.
