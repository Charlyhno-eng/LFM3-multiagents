# Concurrent worker capacity, 2026-12-29

## Method

Linux Mint 22, Core i7-1195G7, 4 cores, 8 logical CPUs, 15.4 GiB RAM. Existing native web worker binary with LFM3 1.7B Q4_K_M, 8192 context, two threads per process, seed 412 and default OS scheduling. Workers share the same mapped GGUF. Each worker received a distinct natural explanation, prose or coding prompt at a synchronized start. The first three requested an explanation of CPU caches, a bicycle maintenance guide and a Python CSV analysis. Every worker emitted 48 token events with visible output. The test used the native worker pipe directly and excluded planning and synthesis.

Throughput counts events during the common decode interval, from the latest first token to the earliest finish. Wall time includes prompt processing and waits for the last worker. TTFT is the latest first token. CPU includes all programs. PSS is the sum of proportional resident memory for loaded workers after each batch, including idle workers, from Linux smaps_rollup. It counts shared pages proportionally. Peak memory, full context occupancy, desktop latency and response quality were not measured.

The first single worker batch warmed the pool. Each larger batch added workers on demand. A second pool started at 16 for the last two measurements. Desktop programs were left alone. To simulate a busy workstation, four extra processes each touched 768 MiB and ran a CPU loop. This tests competing resources without reproducing a specific application.

## Ordinary desktop load

| Agents | Mean tok/s | Slowest tok/s | Combined tok/s | CPU % | Wall s | TTFT s | PSS MiB |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 23.76 | 23.76 | 23.76 | 28.8 | 2.45 | 0.47 | 1097 |
| 2 | 13.12 | 12.81 | 26.24 | 55.1 | 4.18 | 0.75 | 1151 |
| 3 | 9.74 | 9.66 | 29.22 | 78.5 | 5.65 | 1.21 | 1205 |
| 4 | 6.51 | 6.47 | 26.03 | 97.9 | 8.23 | 1.40 | 1259 |
| 5 | 5.36 | 4.86 | 26.78 | 98.2 | 10.05 | 1.75 | 1311 |
| 6 | 4.46 | 3.60 | 26.76 | 96.1 | 12.13 | 1.99 | 1364 |
| 8 | 3.19 | 2.49 | 25.52 | 98.7 | 16.85 | 3.06 | 1470 |
| 12 | 1.73 | 1.25 | 20.78 | 99.0 | 29.33 | 5.05 | 1679 |
| 16 | 1.11 | 0.73 | 17.75 | 99.6 | 45.08 | 6.86 | 1887 |
| 22 | 0.66 | 0.47 | 14.55 | 99.9 | 74.85 | 9.23 | 2200 |

## Four busy threads and 3 GiB extra RAM

| Agents | Mean tok/s | Slowest tok/s | Combined tok/s | CPU % | Wall s | TTFT s | PSS MiB |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 19.99 | 19.99 | 19.99 | 79.0 | 3.08 | 0.73 | 1151 |
| 2 | 13.01 | 12.73 | 26.03 | 99.4 | 4.50 | 0.86 | 1151 |
| 3 | 7.65 | 7.05 | 22.95 | 99.5 | 7.48 | 1.59 | 1205 |
| 2 | 12.15 | 12.02 | 24.30 | 99.4 | 4.69 | 0.84 | 1205 |
| 1 | 20.08 | 20.08 | 20.08 | 79.8 | 3.08 | 0.74 | 1205 |

## Decision

Keep the desktop responsive with two workers on this host and one under the simulated load. Three had the highest aggregate rate in the short sweep, while the earlier 160-token test favored two. Individual rates dropped at three in both tests. Four already occupied nearly all CPU time. The 22-worker batch reached the conservative idle memory budget for full contexts. Short requests use less memory. We stopped there as the slowest worker fell below half a token per second. These figures apply to shared weights and cannot predict how many different GGUF files fit.

In an isolated application test with three specialists answering a French question about cloud formation, Auto started two workers and queued one at ordinary load. It started one and queued two under the simulated load. Both tasks completed, including final synthesis, in 12.24 and 17.08 seconds respectively.
