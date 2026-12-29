![LFM3 Multi-Agents](docs/banner.svg)

# LFM3 Multi-Agents

Build and run local AI teams on a Linux CPU with LFM3. Requires Node.js 24, npm, CMake 3.22+ and a C/C++ toolchain.

[Download LFM3 1.7B Q4_K_M GGUF](https://huggingface.co/LiquidAI/LFM3-1.7B-GGUF/resolve/main/LFM3-1.7B-Q4_K_M.gguf)

```sh
cmake -S . -B build-web
cmake --build build-web --parallel 4
npm --prefix web ci
npm --prefix web run build
```

```sh
npm --prefix web start
# http://127.0.0.1:3210
```

The app imports the previous `/model` path on first use. Open **Settings** to change it.
