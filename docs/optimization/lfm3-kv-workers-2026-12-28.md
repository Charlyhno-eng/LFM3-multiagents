# Long-context KV access and three-worker scheduling, 2026-12-28

Native Release on the i7-1195G7, CPUs 0–3, automatic four prompt and three decode workers, standard LFM3 1.7B Q4_K_M, direct chat, 32,000 context, seed 412. Temporary benchmarks switched between reference A and variants B and C after each 16 decode intervals. Each 288-interval cycle used ABCCBA, BCAACB, CABBAC. Rates pool equal numbers of intervals. The two prompts asked for a terminal code review and a testing guide. The tests shared prompt processing, so TTFT is per turn and cannot establish differences between variants.

| Occupied positions at reports | B | C | A tok/s | B tok/s | C tok/s | TTFT (s) |
| --- | --- | --- | ---: | ---: | ---: | --- |
| 9,226–9,814 | 16-position KV tiles | Rotate four heads across workers in each chunk | 15.89 | 15.59 | 15.27 | 46.88 / 0.71 |
| 5,482–6,646 | Skip fully masked prefixes | Also share sliding attention across workers | 16.75 | 16.97 | 16.38 | 25.36 / 0.35 |
| 14,910–15,498 | Skip fully masked prefixes | Also share sliding attention across workers | 12.90 | 13.35 | 14.05 | 87.50 / 1.22 |

The first run included 33,000 characters of terminal_chat.c. The second used 20,000 characters, with two cycles per turn. The third used terminal_chat.c, main.c and benchmark.c in full. Prompt processing excluded model loading.

At a padded length of 5,120, full attention assigned 1,707, 1,707 and 1,522 unmasked positions to the three workers. Sliding attention assigned 0, 0 and 256. The targeted variants scanned the mask in groups of 32 and skipped only complete tiles of negative infinity. The shared variant assigned one, one and two KV heads to the workers in the last chunk, preserving the existing partial sums and reduction order. Separate checks at 4,952–5,028 occupied positions compared all 16 heads across three chunks for over 700 attention calls per variant. Each partial buffer matched the reference byte for byte.

The long control used C–A–A–C blocks of eight intervals, 17 blocks per turn, through position 16,010. TTFT was 88.02 / 1.14 s. Pooled throughput rose from 14.21 to 14.95 tok/s. The first turn gave 16.36 → 16.31 and the second 12.56 → 13.80. Only 15 of 34 blocks improved. The initial decision was to keep the existing engine given the inconsistent gains and the shorter-context regression.

On user request, enable C for three-worker Q8 decode starting at 15,000 padded KV positions. This threshold avoids the 6K regression. The measurements above used the prototype without the threshold.
