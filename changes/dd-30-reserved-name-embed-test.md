---
type: changed
packages: [pptx]
---
DD-30 (no output change): `embedFonts: "open"` is now tested against the OFL Reserved Font Name rule. Every bundled family whose name contains its own Reserved Font Name (Carlito, Lato, Lora, Merriweather Sans, Playfair Display, PT Serif, Raleway, Source Sans 3) goes into the PPTX as the whole pinned upstream file, byte for byte, under its upstream family name, never subset or renamed; the gazette theme's Lora is the default-catalog case. The PowerPoint driver's README notes that PowerPoint reports `Font.Embedded` false for an embedded family that is also a Microsoft 365 cloud font (Lora in the 0.38 showcase run), so a run's `details.fonts` is not a record of what the file embeds.
