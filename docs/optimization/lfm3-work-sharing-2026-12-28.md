# Four-worker decode and exact sampling

The reference is the local build after removal of Q3, approximate vocabulary scoring and the two generation caps. Both versions use the standard LFM3 1.7B Q4_K_M GGUF, GCC native Release, i7-1195G7, CPUs 0–3, four workers, context 32,000 and seed 412. The desktop remained active. Rates use pooled token intervals after each first sample.

## Experiments

- Discarded scheduling variant. For single-vector Q4_K and Q6_K products with at least 2,048 output rows on four workers, give each worker a contiguous range in the first half. Workers then claim blocks from the remaining half instead of the last eighth. Aim for eight blocks per worker after the fixed portion, with a 32-row minimum. Each output row still has one owner and the dot product is unchanged.
- Retained sampler change. Compare 32 vocabulary scores per AVX2 iteration using one cutoff and four vectors. Process matching lanes in token order. A stale cutoff can admit extra candidates for inspection. The heap rechecks them against the current minimum. All logits are still computed. The scalar tail and NaN fallback remain active.

## Checks

A temporary sampler probe on 128 steps of a French Linux cache explanation ran each scan 16 times per step in alternating order. Mean scan time was 26.17 → 19.27 µs. The heap token IDs matched. This saving alone is small beside the full decode time.

For end-to-end checks of the combined experimental build, temporary builds logged every sampled ID before stop handling and the prompt position before generation. Each pair used the same prompts, limits and logging. Short turns used the urban heat prompt from the [baseline](lfm3-baseline-2026-12-28.md), then “Donne deux solutions pour une école.” Longer turns used “Résume en français ce guide technique.” plus the first 5,500 bytes of docs/linux.md, then “Explique la commande /model.” The short limits measure hidden reasoning and can leave the visible reply empty.

| Workload | Reference tok/s | Candidate tok/s | First sample s | Wall s | Peak RSS MiB |
| --- | ---: | ---: | --- | --- | --- |
| 111 / 131 positions, 144 tokens each, ABBA | 17.74 | 18.52 | 0.51 → 0.54 | 17.06 → 16.43 | 1,121 → 1,121 |
| 1,446 / 1,465 positions, 160 tokens each, BA | 18.22 | 18.29 | 6.06 → 6.15 | 23.94 → 23.96 | 1,215 → 1,215 |
| 107 positions, complete 582-token reply, AB | 19.47 | 19.43 | 0.47 → 0.49 | — | — |

The final prompt was “En deux phrases, pourquoi la nuit tombe-t-elle ?” with a 1,024-token test cap. Both replies ended naturally. Visible output matched byte for byte. All 1,478 sampled tokens across the paired checks matched, plus the final stop token. A separate 50,000-case comparison of the old and new AVX2 scan, including scalar tails, ties, infinities and NaNs, matched heap contents or fallback decisions.

Initial two-turn screening with 112 tokens per turn and reversed pair order gave 15.85 → 17.86 tok/s for the combined change. A more aggressive dynamic schedule gave 17.65 → 17.39. Discarded alternate weight prefetch patterns because the initial improvement failed to hold when switching strategies within a reply. Two preliminary prefetch probes overlapped briefly and were excluded from the final comparisons.

## Decision

With the new sampler held fixed, switched schedules in ABBA order within each reply. Each schedule covered 240 decode intervals on each prompt. The proposed schedule gave 17.53 → 17.30 tok/s for merging sorted lists in C and 16.67 → 16.52 for urban heat. Reverted the schedule. Keep the four-vector sampler scan alone. Its local saving of about 7 µs per token is much smaller than the variation in total token time.

Final sampler-only ABBA with “Explique pourquoi les nuits sont chaudes en ville en été.” and “Propose deux solutions pour une école.”, 112 tokens each, gave 17.69 → 16.38 tok/s pooled. Pair directions disagreed. First sample averaged 0.47 → 0.51 s, wall 13.45 → 14.48 s, peak RSS about 1,120 MiB each. Rechecking the full reply against the recorded reference gave 19.47 → 16.95 tok/s at different times with all 582 IDs, stop and visible bytes identical. No sustained throughput improvement established.
