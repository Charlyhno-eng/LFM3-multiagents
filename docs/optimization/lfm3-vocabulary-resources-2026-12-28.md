# Vocabulary memory and startup CPU, 2026-12-28

Native Release on i7-1195G7, CPUs 0–3, four threads, warm LFM3 1.7B Q4_K_M, 32,000 context, seed 412. All comparisons use the initial build as reference. The desktop remained active. Small differences in decode or TTFT are inconclusive. The benchmark reports first sample after model opening and includes hidden reasoning. Short capped runs can produce no visible text.

## Changes

Store both BPE merge fields in 32 bits with a checked limit of 4,294,967,295 bytes for the combined merge strings. A missing separator uses the reserved maximum left length. The merge record shrinks from 16 to 8 bytes on this host. During token piece cache construction, copy printable ASCII bytes 0x21 through 0x7e directly, handling an optional leading U+0120 as one space. Keep the existing decoder for all other cases. The cache remains available throughout generation.

A temporary C++ harness loaded the GGUF vocabulary and compared length-prefixed pieces with special tokens enabled for every ID against the original implementation. All 128,000 matched.

For startup, an empty benchmark question triggers the normal validation error after model opening and before inference. Median process user plus system time including close across eight launches each (ABBA then BAAB three times) was 222.85 → 207.22 ms. This measures startup and teardown only.

## Rejected trial

Deferring the piece cache to the first grammar lookup and decoding visible pieces individually saved about 6.3 MiB peak RSS in normal chat, including the compact merge records. Two 64-token turns in ABBA then BAAB order gave 17.52 → 16.70 tok/s pooled and mean first sample 0.513 → 0.545 s on the initial turn. A longer prompt favored the candidate. A complete 582-token reply matched but compilation overlapped part of the candidate run, so its timing is excluded. Discard this variant given the mixed results and the additional work on visible tokens.

## Eager cache with ASCII shortcut

- Short ABBA, “Explique pourquoi le ciel est bleu.” then “Et au coucher du soleil ?”, 104 initial positions, 40 tokens per turn. Pooled decode 16.64 → 18.92 tok/s, mean TTFT 0.54 → 0.55 s then 0.19 → 0.18 s. Mean wall time 5.66 → 5.10 s. Mean peak RSS 1,144,882 → 1,142,564 KiB.
- Longer BA, first 5,200 bytes of the pre-change optimization summary plus “ Résume ce rapport.” then “Quelle est la conclusion ?”, 1,561 initial positions, 24 tokens per turn. Pooled decode 15.69 → 19.32 tok/s, TTFT 6.93 → 6.75 s then 0.22 → 0.25 s. Wall 10.31 → 9.58 s. Peak RSS 1,245,640 → 1,243,220 KiB.
- Grammar smoke test, “Réponds oui ou non.” with root allowing only oui or non. Both returned non. Single first sample 0.51 → 0.58 s.
- Process start to first stdout byte, “Bonjour”, one-token cap (skips reasoning), 20 warm launches per binary in alternating blocks. Median 690 → 686 ms, mean 699 → 702 ms.
- “En deux phrases, pourquoi la nuit tombe-t-elle ?”, 107 initial positions, 1,024 cap, 582 tokens and identical visible bytes in all four runs. The first baseline also served the deferred-cache trial. The two comparisons in opposite orders gave 17.35 → 16.45 and 19.05 → 17.15 tok/s. Pooled 18.16 → 16.79 tok/s. Mean first sample 0.460 → 0.565 s, wall 32.75 → 35.48 s, user plus system CPU 128.56 → 138.70 s, peak RSS 1,151,660 → 1,149,348 KiB.

## Decision

Restore the original backend. The compact records and ASCII shortcut saved 2.26 MiB on the complete reply and reduced startup CPU by 7%. The measured slowdown on both complete comparisons outweighs these savings under the no-regression requirement. Host variability and the small sample prevent attributing the slowdown to a particular change.
