---
type: changed
packages: [render]
---
fontkit 3.1.1 (was 3.0.0) measures text where HarfBuzz is not loaded. Text made only of digits and symbols in Inter (`$1,234.00`, `2026-12-22`) now measures as HarfBuzz and Chromium do; it was up to 1.3% narrow. Every bundled face then agrees with HarfBuzz on the probed samples, except across zero-width characters inside a Latin word.
