# Paired Acoustic Filtering & ASR Benchmark (all_10, geminiRuns=5, T=0.2, oracleFree=true)

| Recording ID | Lang | Zone | Dur (s) | Ref Words | P90/P10 Raw -> HPF (dB) | Gemini Raw WER (%) | Gemini HPF WER (%) | Gemini Errs (R->H) | Whisper-Large-v3T WER (R->H) | Whisper-Base WER (R->H) | KSC2-kk-small (R->H) |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| EN_01_STATS | English | Quiet | 89.09 | 208 | 27.58 -> 27.59 | 6.92±2.08 | 6.92±1.42 | 14.4 -> 14.4 | 8.17 -> 8.65 | 24.52 -> 23.08 | — |
| EN_02_SOURCES | English | Moderate | 127.47 | 282 | 30.29 -> 30 | 10.78±1.05 | 12.27±1.14 | 30.4 -> 34.6 | 10.64 -> 17.73 | 21.63 -> 21.28 | — |
| EN_03_MUSEUM | English | Noisy_1 | 152.41 | 275 | 28.47 -> 28.77 | 7.35±0.54 | 6.33±0.75 | 20.2 -> 17.4 | 5.45 -> 5.82 | 12.36 -> 18.55 | — |
| EN_04_BUMPS | English | Noisy_2 | 137.9 | 299 | 29.92 -> 30.44 | 9.43±0.49 | 8.36±0.94 | 28.2 -> 25 | 9.7 -> 9.36 | 22.41 -> 20.74 | — |
| RU_01_QUIET | Russian | Quiet | 113.76 | 164 | 38.18 -> 40.38 | 2.56±0.9 | 3.17±1 | 4.2 -> 5.2 | 8.54 -> 8.54 | 16.46 -> 18.29 | — |
| RU_02_MODERATE | Russian | Moderate | 105.96 | 173 | 15 -> 20.18 | 12.37±2.47 | 10.17±2.23 | 21.4 -> 17.6 | 12.14 -> 12.14 | 41.62 -> 42.2 | — |
| RU_03_NOISY | Russian | Noisy | 109.86 | 197 | 7.5 -> 12.48 | 9.64±0.95 | 10.76±1.1 | 19 -> 21.2 | 11.68 -> 11.17 | 41.62 -> 40.61 | — |
| KZ_01_QUIET | Kazakh | Quiet | 174.9 | 190 | 56.78 -> 58.06 | 10.84±1.61 | 14.21±4.81 | 20.6 -> 27 | 26.32 -> 27.37 | 115.79 -> 177.37 | 26.84 -> 27.89 |
| KZ_02_MODERATE | Kazakh | Moderate | 130.86 | 144 | 15 -> 20.06 | 19.72±3.13 | 24.72±1.26 | 28.4 -> 35.6 | 54.17 -> 55.56 | 162.5 -> 142.36 | 38.19 -> 43.75 |
| KZ_03_NOISY | Kazakh | Noisy | 184.5 | 185 | 7.5 -> 12.43 | 41.19±3.55 | 41.19±8.34 | 76.2 -> 76.2 | 75.14 -> 76.22 | 202.16 -> 201.62 | 41.62 -> 82.7 |
| **English Mean±SD** | **English** | **N=4** | 126.72 ± 27.09 | 266 ± 39.96 | 29.07 ± 1.26 -> 29.2 ± 1.29 | 8.62 ± 1.81 | 8.47 ± 2.67 | 23.3 ± 7.38 -> 22.85 ± 9.01 | 8.49 ± 2.27 -> 10.39 ± 5.13 | 20.23 ± 5.39 -> 20.91 ± 1.87 | — |
| **Russian Mean±SD** | **Russian** | **N=3** | 109.86 ± 3.9 | 178 ± 17.06 | 20.23 ± 15.99 -> 24.35 ± 14.41 | 8.19 ± 5.06 | 8.03 ± 4.22 | 14.87 ± 9.32 -> 14.67 ± 8.39 | 10.79 ± 1.96 -> 10.62 ± 1.86 | 33.23 ± 14.53 -> 33.7 ± 13.37 | — |
| **Kazakh Mean±SD** | **Kazakh** | **N=3** | 163.42 ± 28.6 | 173 ± 25.24 | 26.43 ± 26.55 -> 30.18 ± 24.44 | 23.92 ± 15.6 | 26.71 ± 13.6 | 41.73 ± 30.1 -> 46.27 ± 26.28 | 51.88 ± 24.49 -> 53.05 ± 24.52 | 160.15 ± 43.23 -> 173.78 ± 29.79 | 35.55 ± 7.74 -> 51.45 ± 28.2 |

## Paired Wilcoxon Signed-Rank & Sign Test Summary (Raw vs. 120 Hz HPF)

- **geminiWer (N=10, n_eff=8, exact_twosided)**: improved=3, worsened=5, tied=2 | W=11, exact p=0.38 (0.3828), approx p=0.327, Sign test p=0.73
- **geminiErr (N=10, n_eff=8, exact_twosided)**: improved=3, worsened=5, tied=2 | W=12, exact p=0.46 (0.4609), approx p=0.4008, Sign test p=0.73
- **whisperLargeWer (N=10, n_eff=8, exact_twosided)**: improved=2, worsened=6, tied=2 | W=5, exact p=0.08 (0.0781), approx p=0.0687, Sign test p=0.29
- **whisperLargeErr (N=10, n_eff=8, exact_twosided)**: improved=2, worsened=6, tied=2 | W=5, exact p=0.09 (0.0859), approx p=0.064, Sign test p=0.29
- **whisperBaseWer (N=10, n_eff=10, exact_twosided)**: improved=6, worsened=4, tied=0 | W=27, exact p=1.00 (1), approx p=0.9594, Sign test p=0.75
- **whisperBaseErr (N=10, n_eff=10, exact_twosided)**: improved=6, worsened=4, tied=0 | W=25.5, exact p=0.86 (0.8613), approx p=0.8379, Sign test p=0.75
- **whisperKkWer (N=3, n_eff=3, exact_twosided)**: improved=0, worsened=3, tied=0 | W=0, exact p=0.25 (0.25), approx p=0.1088, Sign test p=0.25
- **whisperKkErr (N=3, n_eff=3, exact_twosided)**: improved=0, worsened=3, tied=0 | W=0, exact p=0.25 (0.25), approx p=0.1088, Sign test p=0.25