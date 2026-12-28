# LFM3 Studio

Application web locale pour composer et faire travailler des équipes d’agents sur CPU avec LFM3. Installation sous Linux avec Node.js 24, npm, CMake 3.22+ et un compilateur C/C++.

[Télécharger LFM3 1.7B Q4_K_M GGUF](https://huggingface.co/LiquidAI/LFM3-1.7B-GGUF/resolve/main/LFM3-1.7B-Q4_K_M.gguf)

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

L’ancien réglage `/model` est repris au premier lancement. Pour le modifier, ouvrez **Paramètres**.
