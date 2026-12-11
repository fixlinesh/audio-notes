# Paired Acoustic Filtering & ASR Benchmark (webrtc, geminiRuns=5, T=0.2, oracleFree=true)

| Recording ID | Lang | Zone | Dur (s) | Ref Words | P90/P10 Raw -> HPF (dB) | Gemini Raw WER (%) | Gemini HPF WER (%) | Gemini Errs (R->H) | Whisper-Large-v3T WER (R->H) | Whisper-Base WER (R->H) | KSC2-kk-small (R->H) |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| WB_EN_ON | English | WebRTC_ON | 39.85 | 79 | 28.11 -> 27.93 | 6.83±0.69 | 6.83±2.12 | 5.4 -> 5.4 | 12.66 -> 12.66 | 24.05 -> 22.78 | — |
| WB_EN_OFF | English | WebRTC_OFF | 40.28 | 79 | 13.31 -> 13.35 | 5.06±1.27 | 4.81±1.06 | 4 -> 3.8 | 10.13 -> 10.13 | 16.46 -> 16.46 | — |
| WB_RU_ON | Russian | WebRTC_ON | 33.96 | 68 | 31.08 -> 30.99 | 8.53±0.66 | 7.94±1.97 | 5.8 -> 5.4 | 8.82 -> 8.82 | 36.76 -> 36.76 | — |
| WB_RU_OFF | Russian | WebRTC_OFF | 32.94 | 68 | 16.27 -> 17.05 | 11.17±1.31 | 7.94±2.23 | 7.6 -> 5.4 | 14.71 -> 14.71 | 36.76 -> 32.35 | — |
| WB_KZ_ON | Kazakh | WebRTC_ON | 33.79 | 55 | 33.15 -> 33 | 6.91±1.52 | 7.27±2.23 | 3.8 -> 4 | 45.45 -> 43.64 | 125.45 -> 132.73 | 38.18 -> 41.82 |
| WB_KZ_OFF | Kazakh | WebRTC_OFF | 30.72 | 55 | 14.8 -> 15 | 10.91±3.4 | 6.91±1.99 | 6 -> 3.8 | 54.55 -> 54.55 | 105.45 -> 116.36 | 43.64 -> 45.45 |
| **English Mean±SD** | **English** | **N=2** | 40.06 ± 0.3 | 79 ± 0 | 20.71 ± 10.47 -> 20.64 ± 10.31 | 5.95 ± 1.25 | 5.82 ± 1.43 | 4.7 ± 0.99 -> 4.6 ± 1.13 | 11.39 ± 1.79 -> 11.39 ± 1.79 | 20.26 ± 5.37 -> 19.62 ± 4.47 | — |
| **Russian Mean±SD** | **Russian** | **N=2** | 33.45 ± 0.72 | 68 ± 0 | 23.67 ± 10.47 -> 24.02 ± 9.86 | 9.85 ± 1.87 | 7.94 ± 0 | 6.7 ± 1.27 -> 5.4 ± 0 | 11.77 ± 4.16 -> 11.77 ± 4.16 | 36.76 ± 0 -> 34.55 ± 3.12 | — |
| **Kazakh Mean±SD** | **Kazakh** | **N=2** | 32.25 ± 2.17 | 55 ± 0 | 23.98 ± 12.98 -> 24 ± 12.73 | 8.91 ± 2.83 | 7.09 ± 0.25 | 4.9 ± 1.56 -> 3.9 ± 0.14 | 50 ± 6.43 -> 49.09 ± 7.71 | 115.45 ± 14.14 -> 124.54 ± 11.58 | 40.91 ± 3.86 -> 43.64 ± 2.57 |

## Paired Wilcoxon Signed-Rank & Sign Test Summary (Raw vs. 120 Hz HPF)

- **geminiWer (N=6, n_eff=5, exact_twosided)**: improved=4, worsened=1, tied=1 | W=2, exact p=0.19 (0.1875), approx p=0.138, Sign test p=0.38
- **geminiErr (N=6, n_eff=5, exact_twosided)**: improved=4, worsened=1, tied=1 | W=1.5, exact p=0.19 (0.1875), approx p=0.1025, Sign test p=0.38
- **whisperLargeWer (N=6, n_eff=1, exact_twosided)**: improved=1, worsened=0, tied=5 | W=0, exact p=1.00 (1), approx p=0.3173, Sign test p=1.00
- **whisperLargeErr (N=6, n_eff=1, exact_twosided)**: improved=1, worsened=0, tied=5 | W=0, exact p=1.00 (1), approx p=0.3173, Sign test p=1.00
- **whisperBaseWer (N=6, n_eff=4, exact_twosided)**: improved=2, worsened=2, tied=2 | W=3, exact p=0.63 (0.625), approx p=0.4652, Sign test p=1.00
- **whisperBaseErr (N=6, n_eff=4, exact_twosided)**: improved=2, worsened=2, tied=2 | W=3, exact p=0.63 (0.625), approx p=0.4652, Sign test p=1.00
- **whisperKkWer (N=2, n_eff=2, exact_twosided)**: improved=0, worsened=2, tied=0 | W=0, exact p=0.50 (0.5), approx p=0.1797, Sign test p=0.50
- **whisperKkErr (N=2, n_eff=2, exact_twosided)**: improved=0, worsened=2, tied=0 | W=0, exact p=0.50 (0.5), approx p=0.1797, Sign test p=0.50