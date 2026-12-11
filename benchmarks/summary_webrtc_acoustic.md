# Paired Acoustic Filtering & ASR Benchmark (webrtc_acoustic, geminiRuns=1, T=0.2, oracleFree=true)

| Recording ID | Lang | Zone | Dur (s) | Ref Words | P90/P10 Raw -> HPF (dB) | Gemini Raw WER (%) | Gemini HPF WER (%) | Gemini Errs (R->H) | Whisper-Large-v3T WER (R->H) | Whisper-Base WER (R->H) | KSC2-kk-small (R->H) |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| WB_EN_ON | English | WebRTC_ON | 39.85 | 79 | 28.11 -> 27.93 | undefined±undefined | undefined±undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined |
| WB_EN_OFF | English | WebRTC_OFF | 40.28 | 79 | 13.31 -> 13.35 | undefined±undefined | undefined±undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined |
| WB_RU_ON | Russian | WebRTC_ON | 33.96 | 68 | 31.08 -> 30.99 | undefined±undefined | undefined±undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined |
| WB_RU_OFF | Russian | WebRTC_OFF | 32.94 | 68 | 16.27 -> 17.05 | undefined±undefined | undefined±undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined |
| WB_KZ_ON | Kazakh | WebRTC_ON | 33.79 | 55 | 33.15 -> 33 | undefined±undefined | undefined±undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined |
| WB_KZ_OFF | Kazakh | WebRTC_OFF | 30.72 | 55 | 14.8 -> 15 | undefined±undefined | undefined±undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined | undefined -> undefined |
| **English Mean±SD** | **English** | **N=2** | 40.06 ± 0.3 | 79 ± 0 | 20.71 ± 10.47 -> 20.64 ± 10.31 | SKIPPED | SKIPPED | SKIPPED -> SKIPPED | SKIPPED -> SKIPPED | SKIPPED -> SKIPPED | — |
| **Russian Mean±SD** | **Russian** | **N=2** | 33.45 ± 0.72 | 68 ± 0 | 23.67 ± 10.47 -> 24.02 ± 9.86 | SKIPPED | SKIPPED | SKIPPED -> SKIPPED | SKIPPED -> SKIPPED | SKIPPED -> SKIPPED | — |
| **Kazakh Mean±SD** | **Kazakh** | **N=2** | 32.25 ± 2.17 | 55 ± 0 | 23.98 ± 12.98 -> 24 ± 12.73 | SKIPPED | SKIPPED | SKIPPED -> SKIPPED | SKIPPED -> SKIPPED | SKIPPED -> SKIPPED | SKIPPED -> SKIPPED |