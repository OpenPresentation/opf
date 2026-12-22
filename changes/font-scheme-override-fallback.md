---
type: fixed
packages: [render]
---
A deck that names a monospace or serif font scheme and overrides its heading or body family falls back to `sans-serif` for that family. The SVG gave it the record's generic family, so the `consolas` scheme with Aptos text fell back to `monospace`, and a vector PDF exported without Aptos drew all text in Roboto Mono, wider than its boxes. Code runs and a scheme's own faces keep their fallback; PNG output is unchanged.
