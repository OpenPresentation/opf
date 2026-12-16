---
type: added
packages: [gallery]
native: none
native-reason: New theme records only; no existing record or deck changes, and no deck in the repository names the new themes yet.
---
DD-04: three new themes, the first wave of the design defaults. `studio` is a calm light theme: warm off-white content slides, deep ink for covers and closings, a sea-green section slide and a sand statement slide, set in Figtree (`colorScheme: "studio"`, `fontScheme: "figtree"`). `night` is a dark theme on warm charcoal with off-white text in Red Hat Display and Red Hat Text and one citron accent, with a lighter panel and two light grounds that can break the run (`night`, `redhat`). `gazette` is an editorial theme: paper cream, brown-black text, Lora headings over Figtree, deep moss covers and closings and a muted brick accent (`gazette`, `lora-figtree`). Each names its ground and four variants (`studio`: `light`, `sand`, `accent`, `ink`; `night`: `dark`, `panel`, `light-break`, `light`; `gazette`: `light`, `cream`, `accent`, `moss`); the two deep variants of `studio` and `gazette` lead with `accent2`, and the two light variants of `night` with `accent6`. `minimal`, `classic` and `bold` are unchanged, and the engine default theme is unchanged.
