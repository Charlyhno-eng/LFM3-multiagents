# LFM3 chat baseline and quality audit

Working tree at 6afc012 including the local Q5_K and direct reply changes. Native Release on i7-1195G7. The desktop remained active. No MINI overrides. Read the standard GGUF once before two independent launches. Each launch keeps one conversation across three prompts.

```sh
cmake --build build --target LFM3ngine-bench --parallel 4
model="$HOME/Documents/Autres/IA-models/LFM3-1.7B-Q4_K_M.gguf"
cat "$model" >/dev/null
for i in 1 2
do
  taskset -c 0-3 build/LFM3ngine-bench --model "$model" --threads 4 --context 32000 --seed 412 --max-tokens 256 \
    --prompt "Explique en français pourquoi les villes restent chaudes la nuit en été." \
    --prompt "Propose deux solutions pour rafraîchir une cour d’école et explique leurs limites." \
    --prompt "Écris une fonction Python qui calcule la moyenne des températures par jour à partir de couples (jour, température). Donne un exemple."
done
```

## Interpretation of the original build

- Generation includes hidden tokens in the sampled count and elapsed time. The forced closing token consumes a slot without increasing that count. At this cap, 96 hidden tokens and one forced close leave 159 visible tokens. The terminal defaults to 1,024. The first sampled token can precede visible text.
- Q3 packing reuses calibration from the first prompt batch until reset. [Prior full-vocabulary measurements](lfm3-correction-2026-12-12.md) show perplexity rising from 12.68 to 14.84 and correct next-token predictions falling from 518 to 503 out of 1,024. These development samples cannot establish chat accuracy.
- Vocabulary filtering assigns 512 candidates per worker at four threads, plus end tokens. A [historical probe](lfm3-progressive-reads-2026-12-12.md#final-binary-check) found a rank-49 candidate below the progressive cutoff. The sampler cannot recover a missing candidate. Full logits in grammar mode bypass this filter but leave Q3 active.
- Q8 K/V storage changes numerical precision. Its impact on answer quality was not isolated. A reset for insufficient space drops the whole prior conversation and is reported to the interface.

## Results

| Turn | Run 1 tok/s | Run 2 tok/s | Run 1 first sample (s) | Run 2 first sample (s) |
| --- | ---: | ---: | ---: | ---: |
| Urban heat | 24.88 | 26.70 | 1.49 | 1.55 |
| Schoolyard | 24.88 | 25.27 | 0.77 | 0.95 |
| Python | 26.92 | 23.53 | 0.90 | 0.88 |

Each turn sampled 255 tokens. Pooled decode after the first sample was 25.52 then 25.10 tok/s, or 25.31 overall using the rounded rates. All three replies were truncated in each launch. The Python answer stopped at the example heading. Use these runs for throughput only. Context occupancy was not logged.

## Isolated Q3 check

Recompiled the CPU translation unit with MINI_Q3_DECODE set to zero in a temporary header and linked the same benchmark objects. Kept Q8 attention and vocabulary filtering. Ran tests/compare_logic.py on CPUs 0–3 with the reference first, then the current build for each set, greedy seed 412, 32,768 context and 224 tokens per set. Decode was 21.82 → 23.56 and 21.46 → 27.73 tok/s. Both sets changed text. All four replies stopped at 223 sampled tokens. Each build completed only five of ten answers across both sets. No accuracy ranking is possible from this test. Keep runtime unchanged.

## Cumulative removal trial

Used the same two-launch command above. The intermediate build retained full SIMD support for vocabulary filtering. Discarded an earlier intermediate build that also switched the GFNI unpacker to its fallback. The final build removes the projection hooks from the CPU backend and uses the remaining context as the default generation budget. Explicit benchmark caps and caller limits still apply. The 1,024-token history reservation only affects when to reset history.

The first two intermediate trials were followed by the final build and the corrected intermediate runs. Desktop activity and CPU speed can vary. The two modified builds can spend the entire 256-token cap on hidden reasoning. This changes subsequent history and makes these rates unsuitable for comparing visible throughput or accuracy. The cap also masks the effect of removing the default reply length limit.

Without `--max-tokens`, the final build completed the first urban heat prompt in 1,009 sampled tokens including reasoning, at 18.58 tok/s with 0.47 s to first sample. This example ended below the previous default. Keep the final configuration as requested.

| Build | Launch 1 by turn (tok/s) | Launch 2 by turn (tok/s) | Pooled tok/s |
| --- | --- | --- | ---: |
| Original | 24.88, 24.88, 26.92 | 26.70, 25.27, 23.53 | 25.31 |
| Remove Q3 and forced reasoning cutoff | 18.98, 22.31, 21.74 | 18.47, 19.17, 20.68 | 20.12 |
| Also score all vocabulary and lift default reply cap | 16.93, 18.21, 19.16 | 18.88, 19.39, 17.78 | 18.35 |

All twelve modified turns had zero visible output under the explicit cap. The retired disk cache check passed and a grammar constrained to Paris emitted Paris.
