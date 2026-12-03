# Fonts in the 200 decks vs OPF 0.37.1

Sources: `out2/inventory/part-0*.json` (`fonts_pages`, `chars_by_font`), OPF 0.37.1 source (`packages/render/fonts/*/PROVENANCE.json`, `OFL.txt`, `@expo-google-fonts/*` peers in `packages/render/package.json` and the installed packages, `packages/gallery/catalog/font-schemes/`, `spec/reference/font-policy.json`). Script: `tools2/fonts_study.py`.

**Counting rule.** Embedded names were normalized to families (subset prefix, weight/style suffix, `NNpt` optical-size tag and `Variable` removed; `ProximaNovaA` merged into Proxima Nova). The inventory marks many named fonts as `Type3|emb` (for example Satoshi, Geist, Myriad Pro, Funnel Display, Bebas Neue, all Material Symbols). The task said to ignore Type3 entries; because a Type3 entry still names the family (dropping them would erase Satoshi, Geist and others that decks really use), the tables give both: **Decks** counts every named family, **Type0 only** counts decks where at least one face of the family is a Type0/TrueType-style entry. One entry named `false` (one deck) is dropped. Weights are from the name suffix (Book=400, Medium=500, SemiBold/Demi=600, Bold=700, ExtraBold=800, Black/Heavy=900); the count is decks using that weight.

Result: 92 text families in 200 decks (67 with a Type0 entry). 'Kind' labels are my reading of the design, not measured.

## 1. Icon fonts (separate)

- Material Symbols Outlined: 15 decks (all Type3 entries). Not a text family; OPF ships its own SVG icons (no icon font needed).
- Emoji/CJK/system fallbacks among text families: Noto Color Emoji (1 deck; OPF peer `noto-color-emoji`), Noto Sans CJK jp (1 deck; closest OPF peer Noto Sans JP), Liberation Sans (1), Lucida Grande (1).

## 2. Top 40 families

Bundled = vendored in `packages/render/fonts` or a peer package of `@openpresentation/opf-render` 0.37.1. License column: "verified" = a record in ROOT/opf-src or installed packages says it; "inferred" = no file here says it, my belief only.

| # | Family | Decks | Type0 only | Weights used (decks) | Bundled in 0.37.1 | Pack, weights | License | Closest bundled permissive alternative |
|---:|---|---:|---:|---|---|---|---|---|
| 1 | Roboto | 50 | 50 | 300:7, 400:39, 700:39, 900:13 | yes | peer @expo-google-fonts/roboto 0.4.3; 100-900 (+italics) | MIT AND OFL-1.1 (package.json of installed peer) (verified) | itself |
| 2 | Source Sans Pro | 42 | 42 | 300:2, 400:41, 600:18, 700:3, 900:11 | yes | render/fonts/source-sans-3; 400,700 | OFL-1.1 (PROVENANCE.json; reserved name "Source") (verified) | Source Sans 3 (renamed successor of Source Sans Pro) |
| 3 | Lato | 21 | 21 | 400:21, 700:16, 900:4 | no | - | OFL-1.1 (inferred, unverified) | Carlito (Lato-derived design, OFL-1.1, 400/700); Open Sans |
| 4 | DM Sans | 16 | 16 | 300:1, 400:14, 500:3, 600:5, 700:8, 800:1, 900:3 | no | - | OFL-1.1 (inferred, unverified) | Figtree (400/700); Red Hat Text |
| 5 | Montserrat | 16 | 16 | 300:5, 400:14, 500:7, 600:8, 700:8, 900:1 | yes | render/fonts/montserrat; 400,700,900 | OFL-1.1 (PROVENANCE.json) (verified) | itself |
| 6 | Inter | 14 | 14 | 400:10, 500:7, 600:6, 700:7, 800:1 | no | - | OFL-1.1 (inferred, unverified) | Intos (Inter-derived outlines, OFL-1.1, 400/700, bundled); Roboto |
| 7 | Playfair Display | 10 | 10 | 400:7, 600:1, 800:1, 900:8 | yes | render/fonts/playfair-display; 400,700 | OFL-1.1 (PROVENANCE.json) (verified) | itself |
| 8 | Raleway | 9 | 9 | 400:7, 500:3, 600:6, 700:3, 800:4, 900:2 | yes | render/fonts/raleway; 400,700 | OFL-1.1 (PROVENANCE.json) (verified) | itself |
| 9 | Satoshi | 7 | 0 | 400:6, 500:4, 700:7, 900:2 | no | - | Fontshare ITF Free Font License (not one of OFL/Apache/MIT/UFL) (inferred, unverified) | Red Hat Display; Figtree |
| 10 | Epilogue | 6 | 5 | 400:4, 600:4, 700:4, 800:4, 900:1 | no | - | OFL-1.1 (inferred, unverified) | Work Sans; Red Hat Display (300/400/600/700) |
| 11 | Poppins | 6 | 6 | 400:2, 700:6, 900:3 | yes | render/fonts/poppins; 400,700 | OFL-1.1 (PROVENANCE.json) (verified) | itself |
| 12 | Space Mono | 6 | 6 | 400:4, 700:4 | no | - | OFL-1.1 (inferred, unverified) | Roboto Mono (peer, 100-700) |
| 13 | Bebas Neue | 5 | 0 | 700:5 | yes | render/fonts/bebas-neue; 400 (single cut; dataset "Bold" is the same face) | OFL-1.1 (PROVENANCE.json) (verified) | itself |
| 14 | Geist | 5 | 0 | 400:4, 600:3, 700:3, 800:2 | no | - | OFL-1.1 (inferred, unverified) | Figtree; Roboto |
| 15 | Roboto Slab | 5 | 5 | 300:4, 400:3, 700:4 | no | - | Apache-2.0 (inferred, unverified) | Bitter (OFL-1.1, 400/700) |
| 16 | Space Grotesk | 5 | 4 | 300:1, 400:4, 500:1, 600:4, 700:2 | no | - | OFL-1.1 (inferred, unverified) | Red Hat Display; Figtree |
| 17 | Host Grotesk | 4 | 4 | 400:3, 500:1, 600:1, 700:2, 800:1 | no | - | OFL-1.1 (inferred, unverified) | Figtree; Red Hat Display |
| 18 | Manrope | 4 | 4 | 400:3, 500:2, 600:3, 700:1 | no | - | OFL-1.1 (inferred, unverified) | Figtree; Red Hat Display |
| 19 | Sora | 4 | 4 | 400:2, 600:3, 700:4, 800:4 | no | - | OFL-1.1 (inferred, unverified) | Red Hat Display; Figtree |
| 20 | Cabinet Grotesk | 3 | 0 | 400:2, 700:1, 800:1, 900:1 | no | - | Fontshare ITF Free Font License (inferred) (inferred, unverified) | Red Hat Display; Figtree |
| 21 | Euclid Circular A | 3 | 3 | 400:1, 500:2, 600:2, 700:3 | no | - | proprietary (Swiss Typefaces), not open (inferred, unverified) | Figtree; Red Hat Text |
| 22 | Funnel Display | 3 | 3 | 500:3 | no | - | OFL-1.1 (inferred, unverified) | Figtree; Work Sans |
| 23 | Futura BT | 3 | 0 | 300:1, 400:1, 500:1, 900:1 | no | - | proprietary (Bitstream/Monotype) (inferred, unverified) | Montserrat; Poppins |
| 24 | Jost | 3 | 3 | 300:1, 400:1, 500:2, 600:1, 900:2 | no | - | OFL-1.1 (inferred, unverified) | Figtree; Work Sans; Montserrat |
| 25 | Myriad Pro | 3 | 0 | 400:3, 700:3 | no | - | proprietary (Adobe) (inferred, unverified) | Source Sans 3 (400/700, same designer lineage); Open Sans |
| 26 | Proxima Nova | 3 | 1 | 400:2, 600:1, 700:3 | no | - | proprietary (Mark Simonson Studio) (inferred, unverified) | Montserrat; Figtree |
| 27 | Schibsted Grotesk | 3 | 3 | 400:3, 700:3, 800:3 | no | - | OFL-1.1 (inferred, unverified) | Figtree; Work Sans |
| 28 | Apercu Pro | 2 | 0 | 500:2, 700:2 | no | - | proprietary (Colophon) (inferred, unverified) | Figtree; Work Sans |
| 29 | Bricolage Grotesque | 2 | 2 | 400:1, 600:1, 700:2 | no | - | OFL-1.1 (inferred, unverified) | Red Hat Display; Work Sans |
| 30 | Carlito | 2 | 2 | 400:2 | yes | render/fonts/carlito; 400,700 | OFL-1.1 (OFL.txt; font-policy.json) (verified) | itself |
| 31 | Cormorant | 2 | 2 | 400:2, 500:1, 600:1, 700:1 | no | - | OFL-1.1 (inferred, unverified) | EB Garamond (400/700) |
| 32 | DM Mono | 2 | 2 | 400:2 | no | - | OFL-1.1 (inferred, unverified) | Roboto Mono (peer) |
| 33 | Frick | 2 | 0 | 400:2 | no | - | unknown (a foundry face; not verified) (inferred, unverified) | Figtree |
| 34 | Google Sans Flex | 2 | 2 | 400:2, 500:2 | no | - | OFL-1.1 (inferred, unverified) | Figtree; Roboto |
| 35 | Gotham | 2 | 2 | 400:1, 500:2, 700:2 | no | - | proprietary (Hoefler&Co.) (inferred, unverified) | Montserrat; Red Hat Display |
| 36 | Lekton | 2 | 2 | 400:1, 700:1 | no | - | OFL-1.1 (inferred, unverified) | Roboto Mono (peer) |
| 37 | LT Superior Mono | 2 | 0 | 500:1, 600:1, 700:1 | no | - | proprietary (Lineto) (inferred, unverified) | Roboto Mono (peer) |
| 38 | Mona Sans | 2 | 2 | 600:1, 700:2 | no | - | OFL-1.1 (inferred, unverified) | Red Hat Display; Figtree |
| 39 | Nunito Sans | 2 | 2 | 500:1, 700:2 | no | - | OFL-1.1 (inferred, unverified) | Figtree; Work Sans |
| 40 | Orelega One | 2 | 2 | 400:2 | no | - | OFL-1.1 (inferred, unverified) | Anton (display); Bitter |

Notes:
- OPF drawn weights are 400 and 700 for almost every pack (Montserrat adds 900; Red Hat Display 300/400/600/700; the Roboto peers 100-900). Medium (500) and SemiBold (600) cuts used by the dataset (DM Sans, Inter, Montserrat, Raleway, Epilogue, Manrope, Sora and others) have no bundled face except through Roboto or Red Hat Display.
- Source Sans Pro (42 decks) is bundled only as Source Sans 3, its renamed successor: 400/700 are there, but the dataset also uses SemiBold (18 decks), Black (11) and Light (2).
- Bebas Neue is one cut; the dataset name "BebasNeueBold" is the same design.
- Inter: not bundled, but the Intos pack (OFL-1.1, Inter-derived outlines, with Display, Narrow and Serif siblings) is the nearest bundled face.
- Satoshi, Euclid Circular A, Gotham, Recoleta: not under OPF-accepted licenses (inferred); decks use them but OPF must not bundle them.

### Families ranked 41 and beyond

| # | Family | Decks | Bundled |
|---:|---|---:|---|
| 41 | Quicksand | 2 | no |
| 42 | Radio Canada Big | 2 | no |
| 43 | Recoleta | 2 | no |
| 44 | Sentient | 2 | no |
| 45 | Work Sans | 2 | yes |
| 46 | Aboreto | 1 | no |
| 47 | Airbnb Cereal App | 1 | no |
| 48 | Anton | 1 | yes |
| 49 | Apfel Grotezk | 1 | no |
| 50 | Arbutus Slab | 1 | no |
| 51 | Arimo | 1 | yes |
| 52 | Avenir Next | 1 | no |
| 53 | Big Shoulders | 1 | no |
| 54 | Cal Sans | 1 | no |
| 55 | Chivo | 1 | no |
| 56 | Circus Of Innocents | 1 | no |
| 57 | Clash Grotesk | 1 | no |
| 58 | Darker Grotesque | 1 | no |
| 59 | DM Serif Display | 1 | no |
| 60 | EB Garamond | 1 | yes |
| 61 | Erode | 1 | no |
| 62 | Faculty Glyphic | 1 | no |
| 63 | Forum | 1 | no |
| 64 | Fraunces | 1 | no |
| 65 | Gayathri | 1 | no |
| 66 | Helvetica Neue | 1 | no |
| 67 | IBM Plex Sans | 1 | no |
| 68 | Jet Brains Mono | 1 | no |
| 69 | Knockout | 1 | no |
| 70 | Lexend | 1 | no |
| 71 | Liberation Sans | 1 | no |
| 72 | Literata | 1 | no |
| 73 | Lora | 1 | yes |
| 74 | LT Superior | 1 | no |
| 75 | Lucida Grande | 1 | no |
| 76 | Noto Color Emoji | 1 | no |
| 77 | Noto Sans CJ Kjp | 1 | no |
| 78 | Noto Serif | 1 | no |
| 79 | Open Sans | 1 | yes |
| 80 | Prata | 1 | no |
| 81 | Rubik | 1 | no |
| 82 | Server Mono | 1 | no |
| 83 | SF Pro Display | 1 | no |
| 84 | SF Pro Text | 1 | no |
| 85 | Soulway Demo | 1 | no |
| 86 | Source Serif 4 | 1 | no |
| 87 | Spline Sans Mono | 1 | no |
| 88 | Switzer | 1 | no |
| 89 | Trocchi | 1 | no |
| 90 | Untitled Sans | 1 | no |
| 91 | Woodford Bourne | 1 | no |
| 92 | Zalando Sans Expanded | 1 | no |

## 3. OPF font schemes

93 font-scheme records, 29 Latin. Families (of any script group) that appear as `major` or `minor`, among the dataset families:

| Dataset family | Schemes naming it (id:role) |
|---|---|
| Roboto | roboto:major, roboto:minor |
| Montserrat | montserrat:major, montserrat:minor |
| Raleway | raleway:major, raleway:minor |
| Poppins | poppins:major, poppins:minor |
| Open Sans | open-sans:major, open-sans:minor |

Latin schemes (major / minor):

| id | major | minor |
|---|---|---|
| aptos | Aptos Display | Aptos |
| arial | Arial Black | Arial |
| bookman | Bookman Old Style | Bookman Old Style |
| calibri | Calibri | Calibri |
| century-schoolbook | Century Schoolbook | Century Schoolbook |
| consolas | Consolas | Consolas |
| constantia | Constantia | Constantia |
| courier-new | Courier New | Courier New |
| garamond | Garamond | Garamond |
| georgia | Georgia | Georgia |
| grandview | Grandview Display | Grandview |
| impact | Impact | Grandview |
| lucida-sans | Lucida Sans | Lucida Sans |
| montserrat | Montserrat | Montserrat |
| open-sans | Open Sans | Open Sans |
| poppins | Poppins | Poppins |
| pt-serif | PT Serif | PT Serif |
| raleway | Raleway | Raleway |
| roboto | Roboto | Roboto |
| rockwell | Rockwell | Rockwell |
| seaford | Seaford Display | Seaford |
| segoe-ui-light | Segoe UI Semilight | Segoe UI Light |
| segoe-ui | Segoe UI Semibold | Segoe UI |
| skeena | Skeena Display | Skeena |
| tahoma | Tahoma | Tahoma |
| tenorite | Tenorite Display | Tenorite |
| times-new-roman | Times New Roman | Times New Roman |
| trebuchet-ms | Trebuchet MS | Trebuchet MS |
| verdana | Verdana | Verdana |

Dataset top-40 families used by no scheme record at all: Source Sans Pro, Lato, DM Sans, Inter, Playfair Display, Satoshi, Epilogue, Space Mono, Bebas Neue, Geist, Roboto Slab, Space Grotesk, Host Grotesk, Manrope, Sora, Cabinet Grotesk, Euclid Circular A, Funnel Display, Futura BT, Jost, Myriad Pro, Proxima Nova, Schibsted Grotesk, Apercu Pro, Bricolage Grotesque, Carlito, Cormorant, DM Mono, Frick, Google Sans Flex, Gotham, Lekton, LT Superior Mono, Mona Sans, Nunito Sans, Orelega One.

## 4. Pairings (two most-used families per deck by character count)

Method: per deck (183 decks), sum `chars_by_font` over slides by family (icon fonts excluded), take the two largest; decks with one family are single-family. Decks whose text is outlined or in unnamed Type3 programs have no usable `chars_by_font`; for those the pair is the set of embedded named families (can be longer than two), flagged in fonts.json (`decks_pair_from_embedded_names_fallback_ids`). 'Exact scheme' = a Latin scheme record whose major/minor set equals the pair (for a single family, major=minor=that family or a scheme using it for both).

| Pair (unordered) | Decks | Exact OPF scheme | Both bundled | Either in any scheme |
|---|---:|---|---|---|
| Source Sans Pro | 14 | none | yes | Source Sans Pro:- |
| Roboto | 14 | roboto | yes | Roboto:roboto/roboto |
| Lato + Roboto | 9 | none | no | Lato:-, Roboto:roboto/roboto |
| Raleway | 6 | raleway | yes | Raleway:raleway/raleway |
| Inter | 6 | none | no | Inter:- |
| DM Sans | 6 | none | no | DM Sans:- |
| Montserrat | 6 | montserrat | yes | Montserrat:montserrat/montserrat |
| Montserrat + Source Sans Pro | 5 | none | yes | Montserrat:montserrat/montserrat, Source Sans Pro:- |
| Lato | 5 | none | no | Lato:- |
| Epilogue | 4 | none | no | Epilogue:- |
| Roboto + Source Sans Pro | 4 | none | yes | Roboto:roboto/roboto, Source Sans Pro:- |
| Playfair Display + Roboto | 4 | none | yes | Playfair Display:-, Roboto:roboto/roboto |
| Space Grotesk | 4 | none | no | Space Grotesk:- |
| Roboto + Roboto Slab | 4 | none | no | Roboto:roboto/roboto, Roboto Slab:- |
| Poppins + Roboto | 3 | none | yes | Poppins:poppins/poppins, Roboto:roboto/roboto |
| Playfair Display + Source Sans Pro | 3 | none | yes | Playfair Display:-, Source Sans Pro:- |
| Myriad Pro | 3 | none | no | Myriad Pro:- |
| Geist | 3 | none | no | Geist:- |
| Schibsted Grotesk | 3 | none | no | Schibsted Grotesk:- |
| Recoleta + Roboto | 2 | none | no | Recoleta:-, Roboto:roboto/roboto |
| Radio Canada Big | 2 | none | no | Radio Canada Big:- |
| Work Sans | 2 | none | yes | Work Sans:- |
| Euclid Circular A | 2 | none | no | Euclid Circular A:- |
| Google Sans Flex | 2 | none | no | Google Sans Flex:- |
| Cormorant + Manrope | 2 | none | no | Cormorant:-, Manrope:- |
| Source Sans Pro + Space Mono | 2 | none | no | Source Sans Pro:-, Space Mono:- |
| Sora | 2 | none | no | Sora:- |
| Futura BT | 2 | none | no | Futura BT:- |

Pairs seen once (76 distinct) are in fonts.json. Decks with a single family: 107.
Decks whose pair (or single family) has an exact Latin scheme: 27 of 200.
