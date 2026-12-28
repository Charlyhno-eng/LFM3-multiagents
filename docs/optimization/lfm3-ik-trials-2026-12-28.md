# LFM3 CPU trials, 2026-12-28

## Method

Local LFM3 1.7B Q4_K_M, project revision 1907d8e, native Release, Core i7-1195G7, taskset CPUs 0–3, automatic four prompt and three decode workers, 32,000 context, direct chat, seed 412, 384-token safety cap. Separate temporary binaries used the same benchmark and model. All speed runs excluded compilation and logit tracing. Each launch included two consecutive turns. Decode excludes the first token. Pool both turns by decode time per launch, then average launches. CPU seconds and peak RSS cover the whole process including initialization and prompt processing.

Short prompts in order

1. Explique en trois phrases pourquoi un cache accélère la lecture sur disque.
2. Écris uniquement une fonction Python qui compte les voyelles dans une chaîne, sans distinction de casse.

Compare complete output bytes and, in separate checks, a 64-bit rolling hash of all float logit bytes before each sampling decision, including end of generation. A different hash alone does not demonstrate worse quality. It rules out claiming unchanged scores. The checks apply only to the tested prompts.

## Short replies

| Variant | Launches | tok/s | CPU s | Peak MiB, mean | First token s, turns 1 / 2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| A · Current | 4 | 26.00 | 18.05 | 1121.4 | 0.44 / 0.21 |
| F · Three-worker SwiGLU fusion | 4 | 25.65 | 18.34 | 1121.5 | 0.47 / 0.21 |
| M · Prefetch next row address with T1 on page changes | 4 | 25.51 | 18.34 | 1121.4 | 0.45 / 0.21 |
| D · Four workers for first 32 samples then three | 2 | 26.52 | 19.97 | 1121.5 | 0.44 / 0.21 |

Order A F M D D M F A M A F F A M. All 14 launches returned the same 96 and 37 tokens of visible text. F extended the existing four-worker short-context fusion to three workers, dividing 30 Q8_K blocks evenly. M kept the two-row lookahead but targeted the actual row instead of the page base. Both matched all 135 reference score hashes and neither won consistently. D changed scores at position 257 on turn two and consumed about 11% more process CPU time. Discard all three.

## IQK integration experiment

Compiled [ik_llama.cpp 8a61863](https://github.com/ikawrakow/ik_llama.cpp/tree/8a618637240ea5ccc8094817c0a8a030f2c74895) as a native Release shared GGML library. The temporary bridge initialized the fork's GGML tables and called its exported quantize_row_q8_2_x4 and iqk_mul_mat for contiguous single-vector F32 inputs, testing Q4_K alone, Q6_K alone and both. One worker packed the activation into a shared 32 KiB scratch area before the team barrier. GGUF weights stayed mapped in place. Prompt processing, other operators and sampling remained local. This measures the bridge and kernels in this application, not the fork's CLI. Excluded initial debugging runs before the fork's FP16 lookup tables were initialized.

All three combinations changed the first logit hash at position 113, even with matching opening words. A changed activation format can alter scores with identical weights.

| Single-vector path | tok/s | Reply lengths | Peak MiB, mean | First token s, turns 1 / 2 |
| --- | ---: | --- | ---: | ---: |
| Current | 25.49 | 96, 37 | 1121.4 | 0.45 / 0.21 |
| IQK Q4_K | 23.27 | 178, 72 | 1124.2 | 0.45 / 0.21 |
| IQK Q6_K | 24.76 | 117, 72 | 1123.7 | 0.44 / 0.21 |
| Both | 22.49 | 101, 37 | 1123.0 | 0.44 / 0.22 |

Run in table order then reverse. All variants were repeatable across launches but every IQK configuration changed visible output. Different lengths confound whole-process CPU comparisons. Decode used approximately three cores across variants. Keep the existing kernels.

## Masked tiles in Q8 attention

For wide softmax only, skip a complete 32-position tile before the KV head loop when every F16 mask entry equals negative infinity. This avoids repeated mask tests per group. Existing code already avoids reading K and V for masked positions. The change preserves the tile boundaries and operation order of all visible positions.

The first prompt combined “Résume en trois phrases les responsabilités de ce code C : ”, the first 18,300 bytes of src/engine.c and “ Réponds uniquement en trois phrases courtes, sans liste ni exemple.” The follow-up was “Donne deux pistes de tests unitaires en deux phrases.” Cap 768. All four ABBA launches matched byte for byte, 355 and 187 tokens, roughly 5.1–5.7K occupied. Per-launch throughput was 23.77, 24.33, 24.62 and 24.43 tok/s, averaging 24.10 → 24.47. Mean peak RSS stayed at 1,258 MiB. The first candidate prefill overlapped a separate IQK check and is excluded from startup and CPU comparisons. The clean second pair gave 20.42 → 20.19 s then 0.27 → 0.27 s to first token, and 148.92 → 147.52 process CPU seconds.

Separate trace runs omitted the final formatting instruction and used a cap of 384. All 622 score hashes matched, including a truncated first turn and a complete 237-token follow-up. Trace runs were for correctness only.

A second control selected the original and modified attention functions in the same process, alternating every eight decode intervals in ABBA then BAAB order on two launches. Count only complete 32-interval blocks within each turn. Both full responses matched the reference in both launches. The candidate won 17/32 blocks, with pooled 24.552 → 24.522 tok/s (−0.12%). The apparent gain between launches did not hold. Keep the existing attention path.
