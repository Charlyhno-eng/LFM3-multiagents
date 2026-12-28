# Inference thread count, 2026-12-28

The default chat uses a 32,000-token context. With eight logical CPUs and no tighter quota here, automatic selection gave four inference threads, including the calling thread. This is separate from the terminal UI. The original default used four for both prompt batches and single-token decoding.

## Method

Temporary benchmark binaries linked the native Release libraries on the i7-1195G7. Each logged sampled IDs including hidden reasoning, worker selection and cache type. Warm standard LFM3 1.7B Q4_K_M, CPU affinity 0–3, seed 412, 32,000 context. CPU seconds sum user and system time including startup. Decode rates pool intervals after the first token. TTFT measures the first sample after model opening. Desktop load varied, so small timing differences are inconclusive.

## Fixed thread counts

“Explique pourquoi le ciel est bleu.” then “Et au coucher du soleil ?”, 104 initial positions and 40 tokens per turn. Order was automatic, 3, 2, 2 Q8, 3 Q8, 4, 3 Q8, 4. Only temporary builds allowed Q8 below four workers.

| Threads | KV | Runs | tok/s | TTFT first / next (s) | CPU s | Wall s |
|---|---|---:|---:|---:|---:|---:|
| 4 | Q8 | 3 | 15.37 | 0.580 / 0.207 | 23.06 | 6.10 |
| 3 | F16 | 1 | 17.98 | 0.620 / 0.240 | 15.71 | 5.42 |
| 2 | F16 | 1 | 18.01 | 0.740 / 0.290 | 10.88 | 5.57 |
| 3 | Q8 | 2 | 15.15 | 0.650 / 0.240 | 18.24 | 6.27 |
| 2 | Q8 | 1 | 16.66 | 0.740 / 0.310 | 11.60 | 5.94 |

Both F16 runs diverged at the first sample of turn two. This indicates different output, without establishing any change in quality. All Q8 runs matched the 80 reference IDs.

## Four threads for prompt batches

Keep four workers available and Q8 selected. Set only the single-token thread count to 2 or 3. Same short prompts, decode thread order 2, 3, 4, 4, 3, 2. All IDs matched. Peak RSS stayed within 0.4 MiB across these six runs.

| Decode threads | tok/s | TTFT first / next (s) | CPU s | Wall s |
|---|---:|---:|---:|---:|
| 4 | 16.47 | 0.480 / 0.210 | 21.53 | 5.63 |
| 3 | 17.94 | 0.495 / 0.180 | 15.84 | 5.26 |
| 2 | 17.29 | 0.545 / 0.190 | 12.11 | 5.48 |

For the first 2,300 bytes of docs/linux.md plus “ Résume ce guide.” then “Explique la commande /model.”, initial occupancy was 648 positions. One run each in 4, 3, 2 order, 40 tokens per turn.

| Decode threads | tok/s | TTFT first / next (s) | CPU s | Wall s | First differing sample per turn |
|---|---:|---:|---:|---:|---|
| 4 | 16.58 | 2.78 / 0.22 | 30.57 | 7.97 | Reference |
| 3 | 18.23 | 2.87 / 0.20 | 25.22 | 7.58 | 8 / 29 |
| 2 | 17.40 | 2.77 / 0.19 | 20.94 | 7.67 | 6 / identical |

The optimized short attention kernel requires four workers. With longer histories the split-KV path also computes chunk boundaries from the number of threads. Changing how floating-point contributions are combined can change sampling even when the cache format stays the same.

## Complete response and decision

“En deux phrases, pourquoi la nuit tombe-t-elle ?”, 107 initial positions, 1,024 cap, one run per count in 2, 4, 3 order. All stopped naturally. Both alternatives first diverged at sample 218 and produced different visible answers. Total CPU and wall time include different response lengths.

| Decode threads | Tokens | tok/s | TTFT (s) | CPU s | Wall s |
|---|---:|---:|---:|---:|---:|
| 4 | 582 | 18.56 | 0.46 | 125.28 | 32.03 |
| 3 | 441 | 19.38 | 0.48 | 69.91 | 23.45 |
| 2 | 511 | 17.82 | 0.54 | 59.53 | 29.46 |

After reviewing the trade-off, the user chose three decode threads with four prompt threads. Automatic mode now uses this split whenever four workers are available. Smaller pools retain their existing count for both phases. Explicit benchmark counts still set both phases. Omit `--threads` with `--context 32000` to reproduce the new chat policy on this host. These tests establish neither equivalent quality nor a consistent speedup.
