2027 IEEE 4th International Student Conference on Digital Generation  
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

***Abstract*—Multilingual engineering students frequently miss spoken derivations while taking notes in English lectures and reasoning in Kazakh or Russian, raising whether client-side browser audio preprocessing improves modern speech recognition. We present L-easy, an open-source progressive web application that disables default browser echo cancellation, noise suppression, and automatic gain control, logs uncalibrated digital loudness and dynamic range, toggles a 120 Hz Butterworth high-pass filter, and synthesizes structured trilingual study materials via schema-locked Gemini Flash APIs and PostgreSQL Row-Level Security. In an oracle-free fixed-temperature benchmark across ten disjoint English, Russian, and Kazakh tracks, 120 Hz filtering yielded no statistically significant word error rate reduction for Gemini 3.5 Flash Lite (exact Wilcoxon p equals 0.38), Whisper Large-v3-Turbo (p equals 0.08), Whisper Base (p equals 1.00), or a Kazakh Speech Corpus 2 tuned Whisper Small model (p equals 0.25). Raw Kazakh errors ranked 23.9 percent for Gemini, 35.6 percent for the Kazakh-tuned Whisper Small model, and 51.9 percent for Whisper Large-v3-Turbo. In a six-take Web Real-Time Communication (WebRTC) browser ablation, disabling WebRTC processing with 120 Hz filtering matched or improved Gemini accuracy across all three languages while WebRTC processing aided local Whisper on Russian and Kazakh. Pilot human evaluation scored six trilingual summaries 4.96 out of 5, and twelve audited consenting testers scored 70.6 on the System Usability Scale (95 percent confidence interval 60.5 to 80.8, p equals 0.58 versus 68.0). Code: https://github.com/fixlinesh/audio-notes (tag v1.0-ieee2027).**

***Keywords*—acoustic filtering; automatic speech recognition; educational technology; Kazakh; multilingual learning; Web Audio API**

---

## I. INTRODUCTION

University engineering lectures impose concurrent auditory listening, conceptual integration, and written note-taking demands that strain working memory [1], while spoken lecture rates of 135–160 words per minute outpace longhand writing [2]. At Astana IT University (AITU), courses are delivered in English (EN) while undergraduates conceptualize across Kazakh (KZ) and Russian (RU).

To ground design requirements in auditable data, we administered an anonymous Google Forms survey on 23 November 2026 featuring mandatory informed consent and an adult age gate (`benchmarks/survey_responses_verified.csv`). Of 15 timestamped submissions, 2 under-18 entries were automatically screened out, yielding *N* = 13 valid consenting adults aged 18–19 (mean 18.3 ± 0.5 years; 9 first-year and 4 second-year students across Computer Science, Software Engineering, and Data Science). **Table I** reports full response distributions: 84.6% (11/13) fall behind in English lectures at least sometimes, 100.0% (13/13) never or rarely re-listen to 50-minute raw audio, 69.2% (9/13) face trilingual Science, Technology, Engineering, and Mathematics (STEM) terminology gaps, and 92.3% (12/13) expressed interest in a tool described as combining recording, trilingual notes, quizzes, and an Artificial Intelligence (AI) tutor (though that item framed the target solution and *N* = 13 is a small pilot sample).

**TABLE I. Audited Undergraduate Lecture Needs Survey (N = 13, Aged 18–19)**

| Survey Item | Full Response Distribution (n / %) | Target Feature |
| :--- | :--- | :--- |
| Keep pace in EN lectures | Often miss 7 (53.8%), Sometimes 4 (30.8%), Keep up 2 (15.4%) | Live transcript |
| Re-listen 50-min audio | Never 6 (46.2%), Rarely 7 (53.8%), Frequently 0 (0%) | Structured notes |
| EN/RU/KZ STEM term gap | Often 3 (23.1%), Sometimes 6 (46.2%), No 4 (30.8%) | Trilingual glossary |
| Exam prep stress (1–5) | High 4–5: 4 (30.8%), Med 3: 2 (15.4%), Low 1–2: 7 (53.8%) | Active-recall quiz |
| Want integrated assistant | Yes 5 (38.5%), Probably yes 7 (53.8%), No 1 (7.7%) | Unified web app |

We design and evaluate **L-easy**, an open-source Progressive Web Application (PWA) for trilingual lecture capture (public repository `fixlinesh/audio-notes`, release tag v1.0-ieee2027), addressing three explicit research questions: (**RQ1**) Does a client-side 120 Hz Butterworth high-pass filter (HPF) significantly reduce Automatic Speech Recognition (ASR) Word Error Rate (WER) across English, Russian, and Kazakh audio? (**RQ2**) How does disabling browser Web Real-Time Communication (WebRTC) Digital Signal Processing (DSP)—specifically Echo Cancellation (EC), Noise Suppression (NS), and Automatic Gain Control (AGC)—affect acoustic floor levels and recognition accuracy compared with default browser capture? (**RQ3**) How do cloud and local Kazakh-adapted ASR baselines compare, and what quality and usability bounds emerge in pilot trilingual synthesis and cross-device testing?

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

Tier 1 (React 19, TypeScript, Vite 8 PWA) captures microphone streams or parses local PDFs via lazy-loaded `pdfjs-dist`. Tier 2 routes audio and text over HTTPS through stateless Vercel functions (`/api/transcribe`, `/api/summarize`, `/api/study`, `/api/chat`) enforcing Supabase JSON Web Token (JWT) validation and server-side API key isolation across Google Gemini 3.5 Flash, `gemini-3.5-flash-lite` [34], and Gemini 3.8 Flash. Tier 3 enforces strict `responseSchema` JSON contracts for synchronized English, Russian, and Kazakh summaries, glossaries, Fisher-Yates 8-item quizzes, flashcards, and a transcript-grounded tutor. Tier 4 persists user data in Supabase PostgreSQL 15.

### B. Uncalibrated Browser Telemetry and High-Pass Filtering
Because uncalibrated mobile microphones lack physical decibel Sound Pressure Level (dB SPL) reference, `Recording.tsx` requests `echoCancellation`, `noiseSuppression`, and `autoGainControl` set to `false` and computes digital Root Mean Square (RMS) loudness in decibels relative to full scale (dBFS):

$$L_{\text{dBFS}}(m) = 10 \log_{10} \left( \frac{1}{N} \sum_{n=0}^{N-1} x_m^2[n] + \varepsilon \right) \tag{1}$$

where $m$ indexes analysis frames, $N = 2048$ samples live at $f_s = 48\text{ kHz}$ ($N = 960$ for 20 ms benchmark frames), $x_m[n] \in [-1, 1]$ are normalized Pulse-Code Modulation (PCM) samples, and $\varepsilon = 10^{-10}$. Rather than claiming true separated signal-to-noise ratio, we define a frame-level full-bandwidth dynamic range proxy $DR_{90/10}$ across 20 ms frame powers $P(m)$:

$$DR_{90/10} = 10 \log_{10} (P_{90} / P_{10}) \tag{2}$$

where $P_{10}$ and $P_{90}$ are the 10th- and 90th-percentile frame powers. Note that any low-cut filter mechanically raises $DR_{90/10}$ when sub-cutoff rumble dominates $P_{10}$. When toggled on, a second-order Butterworth `BiquadFilterNode` applies the RBJ Audio EQ Cookbook transfer function [35]:

$$H(z) = \frac{b_0 + b_1 z^{-1} + b_2 z^{-2}}{1 + a_1 z^{-1} + a_2 z^{-2}} \tag{3}$$

with cutoff $f_c = 120\text{ Hz}$, $\omega_0 = 2\pi f_c / f_s$, $Q = 1/\sqrt{2} \approx 0.7071$, $\alpha = \sin(\omega_0)/(2Q)$, and $a_0 = 1 + \alpha$.

## IV. RELATIONAL DATA MODEL, SECURITY, AND ETHICS

Artifacts and logs persist in six normalized PostgreSQL 15 tables (**Fig. 2**) with `ON DELETE CASCADE` cleanup and database-engine Row-Level Security (RLS) (`ENABLE ROW LEVEL SECURITY` with scalar `USING ((select auth.uid()) = user_id)` policies [36]). Audio files sit in a private bucket accessed via 1-hour signed URLs, while prompts isolate transcripts inside `<transcript>` tags to mitigate prompt injection [37].

![Fig. 2. Six-entity PostgreSQL 15 ERD](figures/fig2_erd.png)
*Fig. 2. Six-entity PostgreSQL 15 Entity-Relationship Diagram (ERD) with Row-Level Security ownership and cascading deletes.*

This supervised undergraduate non-interventional evaluation was exempt from clinical Institutional Review Board review under university capstone rules. Consistent with Article 16(3)(1) of the Law of the Republic of Kazakhstan No. 94-V (21 May 2013), cross-border processing on US-hosted Google Gemini and Supabase Cloud proceeded only under explicit informed consent (`Informed_Consent_Form_L-easy.docx`), the mandatory 18+ digital gate, de-identification, and withholding all raw student recordings from public GitHub.

## V. EXPERIMENTAL EVALUATION

### A. Paired High-Pass Filtering and Multilingual Recognition Benchmark
On 11 December 2026, `scripts/wer_benchmark.mjs` evaluated Raw versus 120 Hz HPF pairs derived from identical 48 kHz mono WAV tracks using an **oracle-free protocol**: fixed temperature T = 0.20, no reference word counts, no length-based retries, deterministic silence-snapped windowing solely for tracks exceeding 90 s (≈55 s target windows, identical across Raw and HPF), pinned `gemini-3.5-flash-lite` (released 21 Jul 2026; 5 runs/condition) [34], and explicit language decoding on local Whisper Large-v3-Turbo (809M), Whisper Base (74M) [8], and KSC2-tuned `Jazira1992/kk-whisper-small` (244M, Open Neural Network Exchange [ONNX] q8) [38], scored by normalized Levenshtein WER:

$$\text{WER} = (S + D + I) / N_{\text{ref}} \times 100\% \tag{4}$$

where $S$, $D$, and $I$ denote substitutions, deletions, and insertions across $N_{\text{ref}}$ reference words. To eliminate pseudo-replication, we assembled ten genuinely independent source tracks (**Table III**): four real English student presentations (EN-1 to EN-4, 89–152 s, manually verified against presenter scripts without ASR drafts), plus **30 completely disjoint Google FLEURS [11] test utterances per language**, partitioned into three non-overlapping 10-utterance tracks (RU-1 to RU-3 and KZ-1 to KZ-3, 0.18 s −62 dBFS comfort dither) with deterministic seed 20270224 adding 50–112 Hz tones and sub-115 Hz pink noise targeting Moderate (≈15.0 dB) and Noisy (≈7.5 dB) zones.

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
To test **RQ2** inside Chrome (`public/webrtc_ablation.html`, `benchmarks/webrtc_session_meta.json`), one speaker read counterbalanced author-written technical passages (`benchmarks/webrtc_scripts.json`, 30.7–40.3 s, 55–79 words, take orders ON→OFF, OFF→ON, ON→OFF) under verified `track.getSettings()` (EC/NS/AGC all true vs. false, plus offline 120 Hz HPF). **Table IV** shows that WebRTC ON suppressed room noise floors by 6.1–11.7 dB (to −48.7…−53.8 dBFS vs. −42.2…−43.6 dBFS raw). Crucially, L-easy's WebRTC OFF + HPF mode matched or outperformed WebRTC ON on Gemini across all three languages (4.81% vs. 6.83% EN; 7.94% vs. 8.53% RU; 6.91% vs. 6.91% KZ), whereas WebRTC ON aided local Whisper on Russian (8.82% vs. 14.71%) and Kazakh (45.45% vs. 54.55% Large-v3-Turbo; 38.18% vs. 43.64% kk-whisper-small, which degraded slightly to 45.45% with HPF).

### C. Pilot Human Evaluation of Trilingual Study Synthesis
Adapting Kroll and Kraus [20], two co-authors independently rated six real `gemini-3.5-flash` (T = 0.20) study outputs (`benchmarks/synthesis_eval_outputs.json`: 1 EN, 2 RU, and 3 KZ summaries/glossaries) on 1–5 Likert scales across four criteria (48 ratings; `benchmarks/synthesis_eval_stats.json`). Mean quality scored **4.96 ± 0.20** (Factual Accuracy 5.00 ± 0.00, Completeness 4.92 ± 0.29, Hallucination-Free 5.00 ± 0.00, Language Quality 4.92 ± 0.29; EN 4.88, RU 5.00, KZ 4.96) with 83.3%–100% exact agreement (95.8% pooled) and 100% within-1 agreement; chance-corrected Krippendorff's $\alpha_{\text{ord}} = -0.022$ reflects ceiling-effect variance collapse, and quizzes and AI tutor dialogues were not externally evaluated in this pilot.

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

Key limitations include: small sample sizes ($N = 10$ benchmark tracks, $N = 6$ single-speaker WebRTC takes, $N = 13$ needs survey, $N = 12$ classmate SUS with 8/12 partial unmoderated completion), non-blinded co-author synthesis raters with ceiling-effect $\alpha_{\text{ord}}$ (and unrated quizzes/tutor), smartphone M4A capture on EN-1 to EN-4 versus live browser streams on WB-EN/RU/KZ, potential foundation-model pretraining overlap on public FLEURS [11], and closed API versioning mitigated by pinned model IDs (`gemini-3.5-flash-lite`, `gemini-3.5-flash`) and explicit experiment dates (11 Dec 2026).

## VII. CONCLUSION

We presented L-easy and an empirical evaluation of client-side audio preprocessing for English, Russian, and Kazakh lecture transcription. Under an oracle-free, non-pseudo-replicated benchmark, 120 Hz high-pass filtering did not significantly lower WER, whereas live WebRTC ablation revealed clear engine-dependent trade-offs between cloud multimodal ASR and local Whisper models, and KSC2 domain adaptation cut raw Kazakh Whisper errors from 51.88% to 35.55%. Future work will evaluate multi-room classroom Kazakh captures with blinded external synthesis raters and controlled learning trials.

## ACKNOWLEDGMENT

The authors thank Astana IT University participants for anonymous survey feedback and presentation scripts. Large language model assistance was used solely for language polishing, TypeScript refactoring checks, and table formatting; all experimental designs, scripts, statistical tests, and manual script-verified transcripts were authored and audited directly by the authors.

## REFERENCES

1. J. Sweller, J. J. G. van Merriënboer, and F. G. W. C. Paas, "Cognitive architecture and instructional design: 20 years later," *Educ. Psychol. Rev.*, vol. 31, no. 2, pp. 261–292, Jun. 2019, doi: 10.1007/s10648-019-09465-5.
2. A. Piolat, T. Olive, and R. T. Kellogg, "Cognitive effort during note taking," *Appl. Cogn. Psychol.*, vol. 19, no. 3, pp. 291–312, Apr. 2005, doi: 10.1002/acp.1086.
3. S. F. Boll, "Suppression of acoustic noise in speech using spectral subtraction," *IEEE Trans. Acoust., Speech, Signal Process.*, vol. 27, no. 2, pp. 113–120, Apr. 1979, doi: 10.1109/TASSP.1979.1163209.
4. Y. Ephraim and D. Malah, "Speech enhancement using a minimum-mean square error short-time spectral amplitude estimator," *IEEE Trans. Acoust., Speech, Signal Process.*, vol. 32, no. 6, pp. 1109–1121, Dec. 1984, doi: 10.1109/TASSP.1984.1164453.
5. W. Chan, N. Jaitly, Q. Le, and O. Vinyals, "Listen, attend and spell: A neural network for large vocabulary conversational speech recognition," in *Proc. IEEE Int. Conf. Acoust., Speech Signal Process. (ICASSP)*, Shanghai, China, pp. 4960–4964, Mar. 2016, doi: 10.1109/ICASSP.2016.7472621.
6. D. Amodei et al., "Deep Speech 2: End-to-end speech recognition in English and Mandarin," in *Proc. 33rd Int. Conf. Mach. Learn. (ICML)*, New York, NY, USA, vol. 48, pp. 173–182, Jun. 2016.
7. A. Baevski, Y. Zhou, A. Mohamed, and M. Auli, "wav2vec 2.0: A framework for self-supervised learning of speech representations," in *Adv. Neural Inf. Process. Syst. (NeurIPS)*, vol. 33, pp. 12449–12460, Dec. 2020.
8. A. Radford, J. W. Kim, T. Xu, G. Brockman, C. McLeavey, and I. Sutskever, "Robust speech recognition via large-scale weak supervision," in *Proc. 40th Int. Conf. Mach. Learn. (ICML)*, Honolulu, HI, USA, vol. 202, pp. 28492–28518, Jul. 2023.
9. Y. Khassanov, S. Mussakhojayeva, A. Mirzakhmetov, A. Adiyev, M. Nurpeiissov, and H. A. Varol, "A crowdsourced open-source Kazakh speech corpus and initial speech recognition baseline," in *Proc. 16th Conf. Eur. Chapter Assoc. Comput. Linguistics (EACL)*, Online, pp. 697–706, Apr. 2021, doi: 10.18653/v1/2021.eacl-main.58.
10. S. Mussakhojayeva, Y. Khassanov, and H. A. Varol, "KSC2: An industrial-scale open-source Kazakh speech corpus," in *Proc. Interspeech 2022*, Incheon, South Korea, pp. 1367–1371, Sep. 2022, doi: 10.21437/Interspeech.2022-421.
11. A. Conneau et al., "FLEURS: Few-shot learning evaluation of universal representations of speech," in *Proc. IEEE Spoken Lang. Technol. Workshop (SLT)*, Doha, Qatar, pp. 798–805, Jan. 2023, doi: 10.1109/SLT54892.2023.10023141.
12. Acoustical Society of America, *Acoustical Performance Criteria, Design Requirements, and Guidelines for Schools, Part 1: Permanent Schools*, ANSI/ASA Standard S12.60-2010/Part 1, 2010.
13. J. S. Bradley and H. Sato, "The intelligibility of speech in elementary school classrooms," *J. Acoust. Soc. Am.*, vol. 123, no. 4, pp. 2078–2086, Apr. 2008, doi: 10.1121/1.2839189.
14. B. M. Shield and J. E. Dockrell, "The effects of environmental and classroom noise on the academic attainments of primary school children," *J. Acoust. Soc. Am.*, vol. 123, no. 1, pp. 133–144, Jan. 2008, doi: 10.1121/1.2812596.
15. R. Ranchal et al., "Using speech recognition for real-time captioning and lecture transcription in the classroom," *IEEE Trans. Learn. Technol.*, vol. 6, no. 4, pp. 299–311, Oct.–Dec. 2013, doi: 10.1109/TLT.2013.21.
16. R. Shadiev, W.-Y. Hwang, N.-S. Chen, and Y.-M. Huang, "Review of speech-to-text recognition technology for enhancing learning," *Educ. Technol. Soc.*, vol. 17, no. 4, pp. 65–84, Oct. 2014.
17. A. Vaswani et al., "Attention is all you need," in *Adv. Neural Inf. Process. Syst. (NeurIPS)*, Long Beach, CA, USA, vol. 30, pp. 5998–6008, Dec. 2017.
18. J. Devlin, M.-W. Chang, K. Lee, and K. Toutanova, "BERT: Pre-training of deep bidirectional transformers for language understanding," in *Proc. NAACL-HLT*, Minneapolis, MN, USA, pp. 4171–4186, Jun. 2019, doi: 10.18653/v1/N19-1423.
19. Y. Hu et al., "MeetingBank: A benchmark dataset for meeting summarization," in *Proc. 61st Annu. Meeting Assoc. Comput. Linguistics (ACL)*, Toronto, Canada, pp. 16409–16423, Jul. 2023, doi: 10.18653/v1/2023.acl-long.906.
20. M. Kroll and K. Kraus, "Optimizing the role of human evaluation in LLM-based spoken document summarization systems," in *Proc. Interspeech 2024*, Kos, Greece, pp. 1935–1939, Sep. 2024, doi: 10.21437/Interspeech.2024-2268.
21. H. L. Roediger and J. D. Karpicke, "Test-enhanced learning: Taking memory tests improves long-term retention," *Psychol. Sci.*, vol. 17, no. 3, pp. 249–255, Mar. 2006, doi: 10.1111/j.1467-9280.2006.01693.x.
22. G. Kurdi, J. Leo, B. Parsia, U. Sattler, and S. Al-Emari, "A systematic review of automatic question generation for educational purposes," *Int. J. Artif. Intell. Educ.*, vol. 30, no. 1, pp. 121–204, Mar. 2020, doi: 10.1007/s40593-019-00186-y.
23. C.-Y. Lu and S.-E. Lu, "A survey of approaches to automatic question generation: From 2019 to early 2021," in *Proc. ROCLING*, Taoyuan, Taiwan, pp. 151–162, Oct. 2021.
24. L. Labadze, M. Grigolia, and L. Machaidze, "Role of AI chatbots in education: Systematic literature review," *Int. J. Educ. Technol. High. Educ.*, vol. 20, no. 56, pp. 1–17, Oct. 2023, doi: 10.1186/s41239-023-00426-1.
25. M. A. Kuhail, N. Alturki, S. Alramlawi, and K. Alhejori, "Interacting with educational chatbots: A systematic review," *Educ. Inf. Technol.*, vol. 28, no. 1, pp. 973–1018, Jan. 2023, doi: 10.1007/s10639-022-11177-3.
26. J. Nielsen, *Usability Engineering*. San Francisco, CA, USA: Morgan Kaufmann, 1994.
27. A. Kirkpatrick, J. O Connor, A. Campbell, and M. Cooper, "Web Content Accessibility Guidelines (WCAG) 2.1," W3C Recommendation, Jun. 2018. [Online]. Available: https://www.w3.org/TR/WCAG21/
28. J. Brooke, "SUS: A retrospective," *J. Usability Stud.*, vol. 8, no. 2, pp. 29–40, Feb. 2013.
29. A. Bangor, P. T. Kortum, and J. T. Miller, "An empirical evaluation of the System Usability Scale," *Int. J. Hum.-Comput. Interact.*, vol. 24, no. 6, pp. 574–594, Jul. 2008, doi: 10.1080/10447310802205776.
30. J. Sauro, *A Practical Guide to the System Usability Scale*. Denver, CO, USA: Measuring Usability LLC, 2011.
31. Soniox, "Lecture transcription in Kazakh — Soniox App," 2026. [Online]. Available: https://soniox.com/soniox-app/for/language-students-lecture-transcription-in-kazakh
32. Deepgram, "Nova-3 expansion: Kazakh language support," Sep. 2026. [Online]. Available: https://developers.deepgram.com/changelog/2026/9/3
33. AssemblyAI, "Kazakh speech-to-text models," 2026. [Online]. Available: https://www.assemblyai.com/languages/kazakh
34. Google Cloud, "Gemini 3.5 Flash-Lite model documentation," Jul. 2026. [Online]. Available: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-flash-lite
35. R. Bristow-Johnson, "Cookbook formulae for audio equalizer biquad filter coefficients," W3C Audio EQ Cookbook, 2005.
36. PostgreSQL Global Development Group, "Row Security Policies — PostgreSQL 15 Documentation," 2025. [Online]. Available: https://www.postgresql.org/docs/15/ddl-rowsecurity.html
37. OWASP Foundation, "LLM01:2025 Prompt Injection," *OWASP Top 10 for Large Language Model Applications*, 2025. [Online]. Available: https://genai.owasp.org/llm01-2025-prompt-injection/
38. Jazira1992, "kk-whisper-small: Fine-tuned Whisper Small on ISSAI KSC2 (ONNX)," Hugging Face, 2025. [Online]. Available: https://huggingface.co/Jazira1992/kk-whisper-small
