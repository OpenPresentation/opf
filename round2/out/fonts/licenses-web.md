# Font licenses checked on the web (2026-12-03)

One search, read-only. Primary = the family's own repository or its Google Fonts license page; secondary = a listing that copies the google/fonts repository's license files.

| Family | License | Source | Note |
| --- | --- | --- | --- |
| Inter | OFL-1.1 | primary: github.com/rsms/inter LICENSE.txt; fonts.google.com Inter license page | "Inter" is a Reserved Font Name: a subset or modified build must not keep the name |
| DM Sans | OFL-1.1 | primary: fonts.google.com DM Sans license page (github.com/googlefonts/dm-fonts) | |
| Sora | OFL-1.1 | primary: fonts.google.com Sora license page | |
| Manrope | OFL-1.1 | primary: github.com/googlefonts/manrope | |
| Lato | OFL-1.1 (RFN) | secondary listing of google/fonts | confirm with the file when bundling |
| Roboto Slab | Apache-2.0 | secondary | |
| Space Grotesk, Space Mono, Epilogue, Geist, Schibsted Grotesk, Jost | OFL-1.1 | secondary | |
| Satoshi, Cabinet Grotesk | not one of OPF's four | (fonts.json, inferred) | not bundleable |

All of the families named above except Satoshi and Cabinet Grotesk can be bundled under OPF's policy (OFL-1.1, Apache-2.0, MIT, UFL-1.0), once the bundling PR records the license file it ships. Reserved Font Names matter where OPF subsets fonts: check how the existing packs handle RFN families (Playfair Display, Raleway, Source Sans 3 already have one).
