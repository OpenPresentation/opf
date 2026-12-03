# Spread across the 200 decks (measured)

Per-deck values from `metrics.py` (`dataset-metrics.json`), one value per deck, then the distribution over decks. Decks are named by id only. p10, median and p90 are over the decks that have the value; `n` says how many. Sizes are on the 540-pt-high scale.

| measure | n | p10 | median | p90 | min | max | p90 / p10 |
|---|---|---|---|---|---|---|---|
| title size (pt, 540-pt page) | 200 | 30.0 | 37.5 | 40.2 | 28.1 | 81.2 | 1.3 |
| body size (pt) | 200 | 14.0 | 17.0 | 19.0 | 11.5 | 37.5 | 1.4 |
| words per slide (median of slides) | 200 | 15.0 | 24.5 | 36.5 | 2.5 | 66.0 | 2.4 |
| margin left (pt) | 200 | 37.5 | 59.0 | 123.9 | 37.5 | 237.6 | 3.3 |
| margin right (pt) | 200 | 68.0 | 106.2 | 177.8 | 14.9 | 446.4 | 2.6 |
| margin top (pt) | 200 | 33.3 | 35.6 | 81.9 | 26.7 | 311.1 | 2.5 |
| margin bottom (pt) | 200 | 54.6 | 93.9 | 131.5 | 11.0 | 205.9 | 2.4 |
| main-text margin left (pt) | 200 | 37.5 | 60.0 | 146.4 | 37.5 | 241.9 | 3.9 |
| main-text margin top (pt) | 200 | 33.3 | 35.6 | 98.6 | 26.7 | 311.1 | 3.0 |
| text colors per deck | 200 | 3 | 4 | 6 | 1 | 7 | 2.0 |
| shape colors per deck | 200 | 6 | 9 | 13.0 | 3 | 49.0 | 2.2 |
| raster colors per deck | 200 | 2 | 4 | 8 | 2 | 14.0 | 4.0 |
| dark-slide share | 200 | 0 | 0.255 | 0.86 | 0 | 1 | n/a |
| share of slides with a picture | 200 | 0.33 | 0.53 | 0.781 | 0 | 0.94 | 2.4 |
| mean picture area share | 200 | 0.084 | 0.204 | 0.415 | 0 | 0.814 | 5.0 |
| empty area share (boxes) | 200 | 0.424 | 0.611 | 0.772 | 0.036 | 0.897 | 1.8 |
| background colors per deck | 200 | 2 | 3 | 5 | 1 | 8 | 2.5 |

## Clusters (by thresholds on the per-deck values; a deck can be in several)

| cluster | decks | median title | median body | median words/slide | median dark share | median picture share | median left margin |
|---|---|---|---|---|---|---|---|
| dark decks (dark-slide share >= 0.6) | 43 | 37.5 | 17.0 | 26.0 | 0.85 | 0.55 | 60.0 |
| light decks (dark-slide share <= 0.05) | 33 | 37.5 | 18.0 | 22.0 | 0 | 0.5 | 69.8 |
| mixed (0.05 < dark share < 0.6) | 124 | 37.5 | 16.5 | 25.0 | 0.245 | 0.5 | 56.3 |
| photo-led (pictures on >= 70% of slides) | 42 | 37.5 | 15.2 | 27.2 | 0.22 | 0.775 | 48.8 |
| picture-heavy by area (mean picture area >= 0.35) | 29 | 37.5 | 15.5 | 28.5 | 0.33 | 0.75 | 57.6 |
| picture-free or nearly (pictures on <= 15% of slides) | 1 | 37.5 | 15.0 | 33.0 | 0 | 0 | 85.4 |
| text-dense (median >= 40 words per slide) | 17 | 37.5 | 15.0 | 45.0 | 0.33 | 0.6 | 37.5 |
| sparse (median <= 15 words per slide) | 21 | 37.5 | 16.5 | 13.5 | 0.14 | 0.53 | 81.0 |
| big-margin decks (left margin >= 100 pt) | 36 | 37.5 | 17.0 | 18.5 | 0.185 | 0.5 | 129.3 |
| tight-margin decks (left margin <= 40 pt) | 80 | 37.5 | 17.0 | 25.5 | 0.27 | 0.53 | 37.5 |
| many colors (shape colors >= 12) | 33 | 37.5 | 15.0 | 28.0 | 0.22 | 0.6 | 37.5 |
| few colors (shape colors <= 6) | 30 | 37.5 | 17.0 | 24.2 | 0.22 | 0.545 | 48.7 |
| varied tone (background luminance SD >= 0.3) | 129 | 37.5 | 16.5 | 25.0 | 0.3 | 0.53 | 56.4 |
| one tone (background luminance SD <= 0.1) | 22 | 37.5 | 15.0 | 25.0 | 0.92 | 0.5 | 67.4 |

## Members (deck ids)

- **dark decks (dark-slide share >= 0.6)** (43): E002, E007, E013, E025, E033, E040, E041, E042, E047, E050, E052, E053, E056, E058, E063, E067, E069, E080, E081, E084, E089, E090, E091, E101, E104, E105, E133, E134, E135, E148, E149, E150, E152, E154, E158, E160, E166, E169, E178, E180, E192, E195, E199
- **light decks (dark-slide share <= 0.05)** (33): E004, E005, E006, E010, E022, E024, E029, E039, E043, E049, E054, E071, E073, E078, E082, E083, E092, E097, E107, E110, E111, E116, E123, E141, E145, E156, E157, E161, E162, E172, E184, E191, E196
- **mixed (0.05 < dark share < 0.6)** (124): E001, E003, E008, E009, E011, E012, E014, E015, E016, E017, E018, E019, E020, E021, E023, E026, E027, E028, E030, E031, E032, E034, E035, E036, E037, E038, E044, E045, E046, E048, E051, E055, E057, E059, E060, E061, E062, E064, E065, E066, E068, E070, E072, E074, E075, E076, E077, E079, E085, E086, E087, E088, E093, E094, E095, E096, E098, E099, E100, E102, E103, E106, E108, E109, E112, E113, E114, E115, E117, E118, E119, E120, E121, E122, E124, E125, E126, E127, E128, E129, E130, E131, E132, E136, E137, E138, E139, E140, E142, E143, E144, E146, E147, E151, E153, E155, E159, E163, E164, E165, E167, E168, E170, E171, E173, E174, E175, E176, E177, E179, E181, E182, E183, E185, E186, E187, E188, E189, E190, E193, E194, E197, E198, E200
- **photo-led (pictures on >= 70% of slides)** (42): E001, E002, E003, E005, E013, E018, E019, E030, E032, E036, E051, E057, E063, E068, E071, E072, E073, E076, E080, E081, E100, E102, E103, E109, E110, E115, E116, E117, E120, E133, E134, E142, E143, E147, E160, E165, E168, E172, E178, E186, E187, E190
- **picture-heavy by area (mean picture area >= 0.35)** (29): E001, E002, E003, E005, E008, E013, E030, E032, E036, E045, E057, E063, E080, E081, E095, E102, E110, E115, E116, E120, E134, E140, E142, E143, E149, E160, E162, E196, E199
- **picture-free or nearly (pictures on <= 15% of slides)** (1): E054
- **text-dense (median >= 40 words per slide)** (17): E003, E017, E030, E033, E046, E072, E073, E087, E091, E092, E099, E119, E120, E148, E165, E178, E196
- **sparse (median <= 15 words per slide)** (21): E023, E034, E035, E047, E057, E058, E060, E068, E083, E107, E111, E115, E124, E126, E129, E145, E161, E172, E183, E187, E192
- **big-margin decks (left margin >= 100 pt)** (36): E001, E010, E016, E024, E034, E035, E037, E040, E048, E057, E058, E064, E068, E072, E078, E084, E090, E101, E112, E121, E124, E141, E145, E155, E157, E161, E163, E164, E167, E168, E176, E177, E186, E187, E199, E200
- **tight-margin decks (left margin <= 40 pt)** (80): E003, E007, E008, E011, E012, E014, E015, E019, E021, E025, E028, E029, E030, E031, E036, E041, E045, E046, E049, E056, E060, E061, E062, E065, E066, E070, E073, E074, E075, E076, E080, E081, E085, E091, E092, E097, E105, E107, E108, E109, E111, E113, E115, E117, E118, E119, E122, E123, E125, E128, E129, E130, E136, E137, E139, E142, E143, E144, E146, E147, E148, E149, E153, E156, E165, E166, E169, E171, E175, E179, E183, E184, E189, E190, E193, E194, E195, E196, E197, E198
- **many colors (shape colors >= 12)** (33): E007, E015, E018, E025, E030, E033, E038, E045, E051, E057, E060, E070, E073, E075, E076, E092, E093, E094, E113, E119, E126, E129, E135, E138, E147, E153, E154, E165, E169, E181, E184, E195, E196
- **few colors (shape colors <= 6)** (30): E006, E019, E032, E034, E037, E040, E047, E049, E056, E062, E071, E072, E081, E090, E110, E111, E116, E117, E118, E124, E158, E171, E174, E175, E178, E187, E190, E191, E192, E198
- **varied tone (background luminance SD >= 0.3)** (129): E001, E003, E008, E009, E011, E012, E013, E014, E015, E016, E017, E018, E019, E020, E021, E023, E025, E026, E027, E028, E030, E031, E032, E033, E036, E037, E038, E042, E044, E045, E046, E047, E050, E051, E052, E055, E057, E060, E061, E062, E063, E064, E065, E066, E067, E068, E070, E072, E074, E075, E076, E077, E079, E084, E085, E086, E087, E088, E091, E094, E096, E098, E100, E101, E102, E103, E104, E105, E106, E107, E108, E109, E113, E114, E115, E117, E118, E119, E120, E121, E122, E124, E125, E126, E127, E128, E129, E130, E132, E134, E136, E137, E138, E139, E140, E141, E143, E144, E146, E151, E155, E157, E159, E160, E164, E165, E167, E168, E169, E170, E171, E174, E175, E176, E177, E179, E180, E181, E182, E185, E186, E187, E188, E189, E190, E193, E194, E198, E200
- **one tone (background luminance SD <= 0.1)** (22): E002, E006, E007, E022, E024, E053, E054, E058, E080, E082, E089, E090, E116, E135, E145, E149, E158, E161, E162, E178, E184, E195

## Rank correlations between per-deck measures (Spearman, 200 decks)

| | dark share | picture share | words/slide | title size | body size | left margin | shape colors |
|---|---|---|---|---|---|---|---|
| dark share | 1.00 | -0.00 | 0.20 | 0.14 | -0.08 | -0.09 | 0.05 |
| picture share | -0.00 | 1.00 | 0.01 | 0.07 | 0.01 | -0.04 | 0.04 |
| words/slide | 0.20 | 0.01 | 1.00 | 0.03 | -0.15 | -0.27 | 0.12 |
| title size | 0.14 | 0.07 | 0.03 | 1.00 | -0.05 | -0.08 | 0.09 |
| body size | -0.08 | 0.01 | -0.15 | -0.05 | 1.00 | 0.04 | 0.02 |
| left margin | -0.09 | -0.04 | -0.27 | -0.08 | 0.04 | 1.00 | -0.16 |
| shape colors | 0.05 | 0.04 | 0.12 | 0.09 | 0.02 | -0.16 | 1.00 |
