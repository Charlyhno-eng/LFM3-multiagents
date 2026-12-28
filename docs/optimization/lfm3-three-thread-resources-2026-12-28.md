# CPU and memory with three decode threads, 2026-12-28

## Method

Temporary native Release builds on the i7-1195G7, CPUs 0–3, warm standard LFM3 1.7B Q4_K_M, automatic four prompt workers and three decode workers, Q8_0 KV, context 32,000 and seed 412. Each paired build logged every sampled ID, including hidden reasoning and end markers. Compared stdout byte for byte separately. CPU seconds include user and system time from launch through exit. TTFT measures the first sample after model opening, including hidden tokens. It does not measure the first visible word. Rates pool decode intervals after the first token. Desktop load varied.

- Short test asked “Explique pourquoi le ciel est bleu.” then “Et au coucher du soleil ?” with 48 tokens each. Order was baseline, shared tail, yield, yield, shared tail, baseline.
- Full test asked “En deux phrases, pourquoi la nuit tombe-t-elle ?” with a 1,024 token limit. The answer finished in 441 tokens.
- Guide test used the first 2,300 bytes of docs/linux.md followed by “ Résume ce guide.” then “Donne un exemple concret.” with 40 tokens each. The two prefill endpoints were 648 and 666 positions. The short and guide caps ended during reasoning. These runs check token stability and timing only.
- Code test asked “Écris une fonction Python qui calcule la moyenne de trois nombres. Réponds uniquement avec le code.” then “Ajoute un exemple d’appel.” with 768 tokens per turn.

## CPU

The scheduler trial extended the four-worker Q4_K/Q6_K shared tail to three workers for matrices with at least 2,048 rows. Each worker reads a contiguous prefix and claims smaller chunks at the end. SIMD arithmetic stayed unchanged. The separate barrier trial called sched_yield after every 128 spins.

| Short test | tok/s | TTFT first / next (s) | CPU s | Wall s |
|---|---:|---:|---:|---:|
| Baseline | 15.40 | 0.525 / 0.260 | 21.47 | 7.16 |
| Shared tail | 16.69 | 0.550 / 0.210 | 20.01 | 6.65 |
| Yield | 15.47 | 0.460 / 0.195 | 20.84 | 6.97 |

Yield reduced full reply throughput from 18.48 to 16.80 tok/s and increased CPU from 73.41 to 79.65 s. First sample went from 0.53 to 0.46 s and peak RSS from 1,123.05 to 1,123.04 MiB. Reject.

The full order was baseline, shared tail, yield, shared tail, baseline. Shared tail first improved decode from 18.48 to 19.03 tok/s, then fell from 17.85 to 17.11 in reverse order. Pooled throughput went from 18.16 to 18.02 tok/s, mean TTFT from 0.495 to 0.525 s, CPU from 74.46 to 75.00 s, wall from 25.01 to 25.20 s and peak RSS from 1,123.07 to 1,123.15 MiB. On the guide in ABBA order, decode went from 18.29 to 14.20 tok/s, TTFT from 2.775 / 0.205 to 2.990 / 0.240 s, CPU from 24.74 to 29.41 s and wall from 7.45 to 8.99 s. Reject.

All candidate ID streams and visible outputs matched their references across the 23 inference runs including controls. This preserves existing flaws too. The full explanation of night loosely refers to Earth's shadow instead of clearly describing local rotation away from sunlight.

## Terminal

An isolated ncurses replay called render_chat with a 100 × 30 terminal and output to /dev/null. Each simulated 20 s hidden segment had 160 update opportunities. Rendering at the first event and once per second instead of every 125 ms reduced process CPU from 2.15 to 0.26 ms per segment (100 segments per pass, ABBA). This excludes inference, terminal emulator and event loop costs. Keep responsive metrics.

## Buffer reuse and KV reclamation

The prompt and answer arrays already persist between turns. One temporary build also retained the compute scratch after a large prefill. A second build kept the original scratch policy and called MADV_DONTNEED only on whole 4 KiB pages after the highest occupied KV cell when removing the generation sequence. This test assumes one unified stream and non-transposed values. Each of these builds and its reference sampled Anonymous from /proc/self/smaps_rollup after each reply. The guide order was reference, retain, discard KV, discard KV, retain, reference.

| Guide test | tok/s | TTFT first / next (s) | CPU s | Wall s | Peak RSS MiB | Anonymous after turn one MiB |
|---|---:|---:|---:|---:|---:|---:|
| Reference | 17.75 | 2.83 / 0.22 | 25.42 | 7.68 | 1206.03 | 58.60 |
| Retain scratch | 19.22 | 3.13 / 0.19 | 25.59 | 7.65 | 1206.70 | 159.70 |
| Discard unused KV | 17.67 | 2.80 / 0.18 | 25.22 | 7.62 | 1206.02 | 58.17 |

Keep the existing scratch policy. Retention cost about 101 MiB between turns and both initial TTFTs were higher. KV reclamation recovered only about 0.43 MiB after 39 decoded positions. The two throughput comparisons went in opposite directions.

The code conversation finished after 367 and 499 tokens. Generation started at 118 and 183 positions and reached 485 and 682. The KV trial reduced anonymous memory by 4.21 and 5.67 MiB after each turn. Peak RSS changed from 1,127.27 to 1,126.95 MiB. Pooled decode went from 18.85 to 18.77 tok/s, first samples from 0.52 / 0.35 to 0.62 / 0.39 s, CPU from 140.34 to 141.42 s and wall from 47.04 to 47.38 s. This single pair cannot establish a causal slowdown. It also cannot establish stable performance. Reject the change. Both Python blocks parsed, the returned expression was (a + b + c) / 3, and the example correctly gave 4.0 for 2, 4 and 6.
