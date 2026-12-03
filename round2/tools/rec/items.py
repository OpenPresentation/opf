"""Round 2 recommendation items: definitions, gap mapping and reach/value over both rounds.

Run: venv/Scripts/python.exe -I tools2/rec/items.py <ROOT>
Reads out2/agg/slides-final.json, writes out2/rec/format-engine.json and out2/rec/_metrics.json.
"""
import json, os, sys, collections

ROOT = sys.argv[1]
S = json.load(open(os.path.join(ROOT, 'out2/agg/slides-final.json'), encoding='utf-8'))

RANK = {'not-possible': 0, 'close-drawn': 1, 'close-visible': 2, 'close-minor': 3, 'exact': 4}
# Prediction against recreation (out2/agg/final.md): predicted grade -> counts of recreated grade
# (exact, close-minor, close-visible, close-drawn, not-possible)
CONF = {
    'exact': [2, 3, 4, 1, 0],
    'close-minor': [0, 8, 20, 5, 0],
    'close-visible': [0, 4, 17, 16, 0],
    'close-drawn': [0, 0, 2, 15, 0],
    'not-possible': [0, 0, 0, 2, 0],
}
LOSS = [0, 1, 2, 3, 4]  # 4 - rank for exact, close-minor, close-visible, close-drawn, not-possible


def expected_loss(pred):
    row = CONF[pred]
    n = sum(row)
    return sum(c * l for c, l in zip(row, LOSS)) / n


def sid(r):
    return f"{r['deck']} s-{int(r['slide']):02d}"


def gaps_of(r):
    g = set(r['allGaps'])
    if r['source'] == 'recreated' and r['round'] == 2:
        g |= set(r.get('recreatedGaps') or [])
    return g


# Recreation findings of round 2 without a gap id (seen or measured by the recreation agents and reviewers).
RF = {
    'RF01': ('Heading block sits 13-30 px lower or further in than the design; no key sets the heading inset, per-side slide margin or heading-to-body gap',
             ['E012 s-15', 'E026 s-04', 'E028 s-10', 'E029 s-09', 'E037 s-11', 'E043 s-08', 'E053 s-06', 'E060 s-13', 'E080 s-01', 'E080 s-05',
              'E081 s-01', 'E086 s-16', 'E088 s-06', 'E093 s-04', 'E094 s-04', 'E103 s-01', 'E124 s-02', 'E146 s-09', 'E150 s-11', 'E163 s-10',
              'E166 s-18', 'E179 s-09', 'E183 s-08', 'E184 s-03', 'E184 s-17']),
    'RF02': ('Line height does not follow the run size (small runs keep the role pitch; a big run leaks its pitch into the next paragraph; wrapped titles loose)',
             ['E016 s-17', 'E093 s-04', 'E124 s-02', 'E169 s-19', 'E178 s-05']),
    'RF03': ('Chart defects: funnel ignores colors; at.point refused on bar charts with colors/highlight or stacked; category label line breaks ignored; transparent series drawn gray; reference line drawn short',
             ['E012 s-15', 'E013 s-08', 'E044 s-10', 'E089 s-24', 'E164 s-17']),
    'RF04': ('Custom layout defects: a media region before the title draws the picture over the slide; placement and grid cells refuse each other',
             ['E103 s-01', 'E187 s-07', 'E086 s-16', 'E139 s-01']),
    'RF05': ('Wrapping: a word wider than its box is broken mid-word with no finding; one-line subtitles and foot lines wrap at the reading measure',
             ['E027 s-01', 'E026 s-18', 'E139 s-08', 'E149 s-07']),
    'RF06': ('Eyebrow follows contentAlignment, not titleAlignment; its color is silently replaced when the primary is under contrast',
             ['E117 s-04', 'E081 s-01', 'E101 s-10', 'E111 s-10', 'E132 s-01']),
    'RF07': ('Overlays at a contained picture use the composed box, not the drawn frame', ['E111 s-10']),
    'RF08': ('Overlays cannot be grouped: drawn figures export as dozens of loose shapes', ['E040 s-16', 'E052 s-11', 'E117 s-10']),
    'RF09': ('Overlays cannot anchor to a table cell or column', ['E074 s-13', 'E197 s-06']),
    'RF10': ('opf convert refuses to overwrite an existing file without --force and says little in a script', ['E028 s-10', 'E053 s-06', 'E080 s-01', 'E086 s-16']),
    'RF11': ('Overlay padding given as fractions silently gives no inset (it is reference px)', ['E005 s-13']),
    'RF12': ('Font families and weights of the dataset are not in the font policy or not bundled (Lato, DM Sans, Inter, Light/Black weights)',
             ['E012 s-15', 'E029 s-09', 'E041 s-16', 'E052 s-11', 'E093 s-04', 'E122 s-08', 'E133 s-07', 'E146 s-09', 'E169 s-19', 'E177 s-14',
              'E188 s-05', 'E195 s-07', 'E199 s-09']),
    'RF13': ('Footer furniture: image size fixed, no backing tag, slide number clipped by a frame overlay', ['E142 s-12', 'E194 s-04', 'E194 s-15']),
    'RF14': ('Lists: numbering on every level (no numbered first level over bullets); a description cannot hold sub-bullets', ['E110 s-07', 'E005 s-13']),
    'RF15': ('A transparent fill is contrast-checked as black', ['E129 s-11']),
    'RF16': ('No solid icon style (bundled sets are outline icons)', ['E078 s-09']),
    'RF17': ('Body text grows past the design size until maxFontSizePx is set', ['E026 s-04', 'E083 s-02', 'E195 s-11']),
    'RF18': ('Faint seams between filled cells of one column', ['E074 s-13']),
    'RF19': ('Chart text keeps the secondary text color on a mid-tone gradient; no chart text color', ['E179 s-09']),
    'RF20': ('An invalid custom layout (reserved region name, size out of range, a fourth nesting level) makes opf validate exit with internal-error', ['E037 s-11', 'E104 s-09', 'E182 s-03']),
}

C = lambda r, p, e, i: {'renderer': r, 'pptx': p, 'editor': e, 'importer': i}

ITEMS = [
    # ---------------- format ----------------
    dict(id='F1', sec='format', title='A surface on any block, group or layout region (fill, stroke, radius, padding, variant, picture)', program='FR + FA', phase=1,
         closes=['G01', 'G02', 'G03', 'N03'], rf=[], breaking='yes: emphasis: true -> surface: emphasis; design.contentBox -> design.surface',
         cost=C('medium', 'small (p:sp or p:pic behind the group)', 'medium', 'medium (card groups read back as surfaces; ends import/content-card-reflow)'),
         existing=['LH-131 (done, automatic featured card)', 'LH-22, LH-24 (done, card fill and inset)', 'opf#1281 (parked)']),
    dict(id='F2', sec='format', title='Horizontal text alignment on blocks, shape blocks and overlays', program='FR', phase=1,
         closes=['G10'], rf=[], breaking='no',
         cost=C('small', 'small (a:pPr algn)', 'small', 'small (algn read back)'), existing=[]),
    dict(id='F3', sec='format', title='Display titles keep their asked size (heading box grows)', program='DD + FR', phase=1,
         closes=['G06'], rf=[], breaking='behavior change of Slide.title fitting (no rename)',
         cost=C('medium', 'small', 'small', 'small'), existing=['LH-188, LH-189 (in progress)', 'opf#1301', 'opf#1422']),
    dict(id='F4', sec='format', title='Markers and icon chips: chip shape, size, color, none; marker color and badge; icons on shapes; numbering per level', program='FR', phase=1,
         closes=['G12', 'G13', 'G15', 'N31', 'N34'], rf=['RF14', 'RF16'], breaking='no',
         cost=C('medium', 'small (ellipse/roundRect + glyph custGeom; a:buClr, a:buSzPct)', 'small', 'small'), existing=['opf#1307', 'LH-14 (icons)']),
    dict(id='F5', sec='format', title='Typography keys: weight, tracking, caps, line spacing; eyebrow style', program='FR + DD', phase=1,
         closes=['G08', 'N30'], rf=['RF06'], breaking='no',
         cost=C('medium (faces per weight)', 'small (spc, cap, a:lnSpc); weights by face name: medium', 'small', 'small'),
         existing=['LH-189 (in progress)', 'opf#1422', 'opf#1283']),
    dict(id='F6', sec='format', title='Rules under the heading and between blocks', program='FR + LH', phase=1,
         closes=['G11'], rf=[], breaking='yes: HeadingRegion.rule boolean -> above | below | none',
         cost=C('small', 'small (a:cxnSp or line p:sp)', 'small', 'small'), existing=[]),
    dict(id='F7', sec='format', title='Metric value color and label place; ring and bar gauges', program='FR', phase=2,
         closes=['G05', 'G31', 'N22'], rf=[], breaking='no',
         cost=C('small to medium', 'small (blockArc / rect presets, as the half gauge)', 'small', 'small'), existing=['FR-07 (done: half gauge)']),
    dict(id='F8', sec='format', title='Chart colors: author colors kept by default, per-point colors, highlight colors; export equals preview (merges round 1 E1)', program='DD + FR', phase=1,
         closes=['G23', 'G24', 'G25'], rf=[], breaking='default change: author colors are no longer darkened (a warning remains)',
         cost=C('small', 'small (c:varyColors, c:dPt; export uses the preview background)', 'small', 'medium (read c:dPt and colors back: import/chart-option-adapted)'), existing=[]),
    dict(id='F9', sec='format', title='Chart axes, gridlines, data labels and heading', program='FR', phase=2,
         closes=['G26', 'G27', 'G28', 'N20'], rf=['RF19'], breaking='no',
         cost=C('medium', 'small, but outside doughnut labels need c:dLbl manualLayout: medium', 'small', 'small'), existing=['opf#1277', 'opf#1295', 'LH-110 (reference lines)']),
    dict(id='F10', sec='format', title='Pictures on the overlay layer (illustrations, frames, collages); per-side inset of placed pictures', program='FR', phase=2,
         closes=['G17', 'G18', 'G21'], rf=[], breaking='yes: ImagePlacement.inset boolean -> number | per-side object',
         cost=C('medium', 'small (p:pic with prstGeom)', 'medium', 'small'), existing=['LH-34 (image callouts)', 'SH-27 (done, signed overlay origins)']),
    dict(id='F11', sec='format', title='Block anchor, cross-axis alignment and distribution (phase 1); spans and stagger (phase 2)', program='FR + LH', phase=1,
         closes=['G43'], rf=[], breaking='no',
         cost=C('large (composition solver)', 'none', 'medium', 'none'), existing=['LH-194 (done, short blocks centered)', 'opf#1281 (parked)', 'opf#1402', 'opf#1412']),
    dict(id='F12', sec='format', title='Bubble chart, labeled scatter with quadrant lines, radial bar chart', program='FR', phase=3,
         closes=['G29', 'G30', 'N07', 'N29'], rf=[], breaking='no',
         cost=C('medium', 'small (c:bubbleChart; radial bar as a multi-series c:doughnutChart, inferred)', 'small', 'small'), existing=['LH-110 (reference lines)']),
    dict(id='F13', sec='format', title='Tables: table-level style, column widths, row height, icon cells, featured column, cell corner text', program='FR', phase=2,
         closes=['G41', 'N11', 'N18'], rf=['RF09'], breaking='no',
         cost=C('medium', 'small (a:gridCol w, a:tr h; icons as cell pictures are not native: medium)', 'small', 'small'), existing=['opf#1294', 'FR-07 (done: colorScale)']),
    dict(id='F14', sec='format', title='Overlay anchors: corners, outset, clip to a block, table cells, a picture\'s drawn frame', program='FR + SH', phase=3,
         closes=['G14', 'N32'], rf=['RF07', 'RF09'], breaking='no',
         cost=C('small', 'small (positioned shapes; clipping is precomputed geometry)', 'small', 'none'), existing=['SH-04, SH-25 (done)']),
    dict(id='F15', sec='format', title='Radial and path gradients on slide backgrounds', program='FA', phase=2,
         closes=['G22'], rf=[], breaking='no (part of opf#1275 if the fill vocabulary is unified)',
         cost=C('small', 'small (a:gradFill a:path on p:bg)', 'small', 'small'), existing=['opf#1275 (parked)']),
    dict(id='F16', sec='format', title='Quote marks, frame and attribution mark', program='FR + LH', phase=3,
         closes=['G51', 'N19'], rf=[], breaking='no',
         cost=C('small', 'small (wedgeRectCallout preset; p:pic for the mark)', 'small', 'small'), existing=[]),
    dict(id='F17', sec='format', title='Title-less slides and a title below the body', program='FA + LH', phase=1,
         closes=['G49'], rf=[], breaking='no (titlePosition gains a value)',
         cost=C('small', 'small (hidden title placeholder keeps the outline)', 'small', 'small'), existing=[]),
    dict(id='F18', sec='format', title='Pattern scale: dropped (route: a tiled picture background exists)', program='-', phase=0,
         closes=['G52'], rf=[], breaking='no', cost=C('none', 'none', 'none', 'none'), existing=[]),
    dict(id='F19', sec='format', title='Heading block placement: per-side slide margins, heading inset, heading-to-body gap, a mark in the heading group, bleeding tiles', program='DD + FR', phase=1,
         closes=['N05', 'N12'], rf=['RF01'], breaking='yes: composition.padding number -> number | per-side object',
         cost=C('small to medium', 'none (geometry), small for the mark (p:pic)', 'small', 'none'), existing=['LH-62, LH-147 (decided: heading keeps the top margin)']),
    dict(id='F20', sec='format', title='Deck-level decoration (shapes on every slide, written on the slide master); footer furniture style', program='FR + CE', phase=2,
         closes=['N01'], rf=['RF13'], breaking='no',
         cost=C('small', 'small (shapes in the master or layout spTree)', 'medium', 'medium (master shapes read back as deck decoration)'), existing=['CE-13 (brand-kit composition)']),
    dict(id='F21', sec='format', title='Chart annotations between two points (bracket, change label)', program='FR + SH', phase=3,
         closes=['N08'], rf=[], breaking='no',
         cost=C('medium', 'medium (shapes grouped with the chart frame; not a chart element)', 'small', 'small'), existing=['SH-25 (done, point anchors)', 'opf#1295']),
    dict(id='F22', sec='format', title='Series style: dash, outline-only and translucent fills, stacked combo, emphasized doughnut slice', program='FR', phase=2,
         closes=['N04', 'N14', 'N17', 'N26'], rf=[], breaking='no',
         cost=C('medium', 'small (c:spPr a:prstDash, a:noFill, alpha; combo stacked grouping) ; larger slice radius: no native element (drawn)', 'small', 'small'), existing=[]),
    dict(id='F23', sec='format', title='Pictogram (unit) chart', program='FR', phase=2,
         closes=['N02', 'N35'], rf=[], breaking='no',
         cost=C('medium', 'medium (a group of glyph custGeom; no native chart)', 'small', 'medium'), existing=[]),
    dict(id='F24', sec='format', title='Text on a curve (DrawingML text warp)', program='SH', phase=3,
         closes=['N21'], rf=[], breaking='no',
         cost=C('medium (warp)', 'small (a:prstTxWarp)', 'small', 'small'), existing=[]),
    dict(id='F25', sec='format', title='A size on picture and shape blocks in a composed slide', program='FR + LH', phase=1,
         closes=['G44'], rf=[], breaking='no',
         cost=C('medium', 'none', 'small', 'small'), existing=['LH-187 (done, side portraits)']),
    # ---------------- layouts ----------------
    dict(id='L1', sec='layouts', title='New arrangements: stairs, hub and spoke, nested circles, linked rings, converging bands, honeycomb, path, funnel bands', program='LH + SH', phase=2,
         closes=['G32', 'G33', 'G34', 'G35', 'G37', 'G38', 'N09', 'N24'], rf=[], breaking='no',
         cost=C('medium each', 'native shapes and glued connectors; SmartArt where it matches (SH-19)', 'medium', 'medium'), existing=['opf#1310', 'SH-19, SH-24 (done)']),
    dict(id='L2', sec='layouts', title='Richer arrangement entries: description, icon, picture, color per node, node style, phase labels', program='LH + SH', phase=2,
         closes=['G39', 'N06', 'N16', 'N27'], rf=[], breaking='no',
         cost=C('medium', 'small to medium', 'small', 'small'), existing=['LH-198 (done)', 'opf#1304']),
    dict(id='L3', sec='layouts', title='Heading placement and cover records; start column share; nesting limit', program='LH', phase=1,
         closes=['G42', 'G50'], rf=[], breaking='titlePosition string -> string | object (additive)',
         cost=C('small', 'none', 'small', 'none'), existing=['opf#1282']),
    dict(id='L4', sec='layouts', title='Timeline styles: stems, ring markers, edge-to-edge axis, caps, phase segments, icons, gantt rows', program='LH + FR', phase=2,
         closes=['G36', 'G40', 'N10', 'N25', 'N28'], rf=[], breaking='no',
         cost=C('medium', 'small (shapes); gantt as native stacked bar with a no-fill series: small', 'small', 'small'), existing=['LH-16 (review, durations)', 'LH-41', 'LH-121']),
    dict(id='L5', sec='layouts', title='Board and bento records (kanban columns of cards, spans) once F1 and F11 exist', program='LH', phase=3,
         closes=['N15'], rf=[], breaking='no', cost=C('small (records)', 'none', 'none', 'none'), existing=[]),
    # ---------------- engine ----------------
    dict(id='E2', sec='engine', title='Big numerals and sized runs in groups reach display size', program='DD + LH', phase=1,
         closes=['G07'], rf=[], breaking='no', cost=C('small to medium', 'none', 'none', 'none'), existing=['LH-101 (in progress)', 'LH-188 (in progress)']),
    dict(id='E3', sec='engine', title='Shape and overlay text fit: honor the run size in a box 1.3x its height, no false overflow, preview and export agree under the floor', program='DD', phase=1,
         closes=['G45'], rf=[], breaking='no', cost=C('medium', 'small', 'none', 'none'), existing=['LH-190, LH-191 (open)', 'SH-11 (done)']),
    dict(id='E4', sec='engine', title='Group headings: no silent eyebrow inference, no silent icon drop (role key)', program='DD + LH', phase=1,
         closes=['G09', 'G16'], rf=[], breaking='no', cost=C('small to medium', 'none', 'small', 'none'), existing=['opf#1307']),
    dict(id='E5', sec='engine', title='Chart defects: number format literals, sibling axes, funnel colors, point anchors on bar charts, label breaks, transparent series', program='engine bugs', phase=1,
         closes=['G47'], rf=['RF03'], breaking='no', cost=C('small each', 'small', 'none', 'none'), existing=[]),
    dict(id='E7', sec='engine', title='Picture and option defects (header bold:false, arrowheads, maxFontSizePx on tables, scrims, seams)', program='engine bugs', phase=1,
         closes=['G46', 'G48'], rf=['RF18'], breaking='no', cost=C('small each', 'small', 'none', 'none'), existing=[]),
    dict(id='E8', sec='engine', title='Line height follows the run size', program='DD', phase=1,
         closes=[], rf=['RF02'], breaking='no', cost=C('small', 'small (a:lnSpc per paragraph)', 'none', 'none'), existing=['LH-189 (display leading)']),
    dict(id='E9', sec='engine', title='Custom layout defects (media region before the title; placement with cells)', program='engine bugs', phase=1,
         closes=[], rf=['RF04'], breaking='no', cost=C('small', 'none', 'none', 'none'), existing=[]),
    dict(id='E10', sec='engine', title='Wrapping and measure: no mid-word break without a finding; one-line foot and subtitle lines', program='DD + LH', phase=2,
         closes=[], rf=['RF05'], breaking='no', cost=C('small', 'none', 'none', 'none'), existing=['LH-10 (reading measure, reopened)']),
    dict(id='E11', sec='engine', title='Eyebrow follows the title alignment; its color is never replaced silently', program='DD', phase=1,
         closes=[], rf=['RF06'], breaking='no', cost=C('small', 'small', 'none', 'none'), existing=[]),
    # ---------------- export ----------------
    dict(id='X1', sec='export', title='Native numbering, chart-bound callouts, native body text and one title placeholder', program='SH + NT', phase=2,
         closes=['G53', 'G54', 'G55'], rf=[], breaking='no', cost=C('none', 'small to medium each', 'none', 'small'), existing=['opf#1292', 'opf#1295', 'SH-25']),
    dict(id='X2', sec='export', title='Overlay groups written as p:grpSp', program='SH', phase=3,
         closes=[], rf=['RF08'], breaking='no', cost=C('small', 'small (p:grpSp)', 'small', 'small'), existing=['SH-07 (diagram groups)']),
    # ---------------- exclusions ----------------
    dict(id='D1', sec='exclusions', title='Custom-path picture masks (kept excluded)', program='-', phase=0, closes=['G19'], rf=[], breaking='no',
         cost=C('-', '-', '-', '-'), existing=['docs/image-treatments.md']),
    dict(id='D2', sec='exclusions', title='Picture effects: reopen shadow only (native a:outerShdw on p:pic); keep blur, soft edge, reflection excluded', program='SH', phase=3,
         closes=['G20', 'N23'], rf=[], breaking='no', cost=C('small (shadow)', 'small (a:effectLst on p:pic)', 'small', 'small'), existing=['SH-03 (effects on shapes, done)']),
    dict(id='D4', sec='exclusions', title='Word cloud: no construct (overlay text is the route)', program='-', phase=0, closes=['N13'], rf=[], breaking='no',
         cost=C('-', '-', '-', '-'), existing=[]),
    dict(id='D5', sec='exclusions', title='Live media: countdown timer, full-bleed video playback (out of scope for a still deck format)', program='-', phase=0, closes=['N33', 'N36'], rf=[], breaking='no',
         cost=C('-', '-', '-', '-'), existing=[]),
    # ---------------- importer (native/report.md run 1: 44 PowerPoint copies, 27 direct imports; native/report2.md run 2: 80 recreation exports, PowerPoint copy and OPF export each imported) ----------------
    dict(id='I1', sec='importer', title='Deck and slide variant survive import (light1 lost in 15 of 15 run 2 decks, dark2 in 4 of 4; slide variants 4 of 8)', program='SH + NT', phase=1, closes=[], rf=[], breaking='no',
         cost=C('none', 'small (write variant where the importer reads it)', 'none', 'small'), existing=['SH-05 (done, shape import)']),
    dict(id='I2', sec='importer', title='Card groups and slide structure survive import (63 content-card-reflow in run 1; 9 content-structure-changed in 8 decks in run 2)', program='SH + FR', phase=2, closes=[], rf=[], breaking='no',
         cost=C('none', 'small', 'none', 'medium (needs F1 to have a target)'), existing=[]),
    dict(id='I3', sec='importer', title='Chart colors, highlight, data labels and legend survive import (run 2: 13 of 13 color lists dropped, highlight moved)', program='NT', phase=1, closes=[], rf=[], breaking='no',
         cost=C('none', 'none', 'none', 'small to medium'), existing=['NT-20 (series order)']),
    dict(id='I4', sec='importer', title='Imported pictures resolve beside the imported file (96 relative refs in run 1, 58 in 28 decks in run 2)', program='NT', phase=1, closes=[], rf=[], breaking='no',
         cost=C('none', 'none', 'none', 'small (extract media next to the deck or inline as assets)'), existing=[]),
    dict(id='I5', sec='importer', title='Layout choices survive import: cover picture side, table position, body text style (42 unsupported-body-text-style)', program='NT', phase=2, closes=[], rf=[], breaking='no',
         cost=C('none', 'small (write the choice into the layout record tags)', 'none', 'medium'), existing=['opf#1292']),
    dict(id='I6', sec='importer', title='Harmless PowerPoint rewrites do not trip provenance checks (every table; escaped $ in a number format; zero srcRect edges); a chart highlight was lost this way', program='NT', phase=1, closes=[], rf=[], breaking='no',
         cost=C('none', 'none', 'none', 'small (normalize before comparing)'), existing=[]),
    dict(id='I7', sec='importer', title='Custom geometry imports in command order; no custom-geometry shape dropped (run 2: paths regrouped by type, icons become zigzags; 22 shapes dropped in 6 decks)', program='SH + NT', phase=1, closes=[], rf=[], breaking='no',
         cost=C('none', 'none', 'none', 'small (keep a:path child order; read every command)'), existing=['SH-05 (done, shape import)']),
    # ---------------- PowerPoint fidelity ----------------
    dict(id='P1', sec='powerpoint', title='Embed the bundled open faces a deck uses (opt-in export option)', program='NT + FF', phase=2, closes=[], rf=[], breaking='no',
         cost=C('none', 'medium (p:embeddedFontLst with obfuscated font parts, OFL/Apache faces only)', 'small (option)', 'small (ignore or keep the parts)'), existing=['FF-13 (done: a PowerPoint SaveAs embed attempt, not an export path)', 'FF-31']),
    dict(id='P2', sec='powerpoint', title='Text colors on dark and accent surfaces agree (eyebrow, chart text)', program='NT + DD', phase=1, closes=[], rf=['RF19'], breaking='no',
         cost=C('small (chart text color)', 'small (c:txPr on dark surfaces; eyebrow color resolved once)', 'none', 'none'), existing=[]),
    dict(id='P3', sec='powerpoint', title='Regular weight is written where the placeholder default is bold (b="0" on titles; run 2: 17 runs in 15 decks drawn bold)', program='NT', phase=1, closes=[], rf=[], breaking='no',
         cost=C('none', 'small', 'none', 'none'), existing=['changes/fix-native-body-alignment-weight-color.md (opf#1552, native body runs only)']),
    dict(id='P4', sec='powerpoint', title='Table header bold:false honored (the header-flag loss of run 1 was not reproduced in run 2)', program='NT', phase=1, closes=[], rf=[], breaking='no',
         cost=C('small', 'small', 'none', 'small'), existing=[]),
    dict(id='P5', sec='powerpoint', title='Font coverage: the open families and weights the dataset uses most (Lato, DM Sans, Inter, light and black weights) in the policy and the packs', program='FF', phase=2, closes=[], rf=['RF12'], breaking='no',
         cost=C('small per family (bundle, license record)', 'none (the name is written as chosen)', 'none', 'none'), existing=['FF-31 (font policy)', 'font tracker']),
    dict(id='P6', sec='powerpoint', title='First-line placement matches PowerPoint (text 1 to 6 px higher in PowerPoint on 36 of 99 slides, never lower)', program='NT + DD', phase=2, closes=[], rf=[], breaking='no',
         cost=C('small to medium (first baseline from ascent and line gap as PowerPoint places it)', 'none', 'none', 'none'), existing=['NT-15']),
    dict(id='P7', sec='powerpoint', title='Shape text size and chart axis scale written as the preview draws them (preview fits shape text, export writes authored size, up to a third different; no axis max or major unit written)', program='NT + DD', phase=1, closes=[], rf=[], breaking='no',
         cost=C('none', 'small (write the fitted size or normAutofit fontScale; c:scaling max and c:majorUnit)', 'none', 'small'), existing=['E3', 'F9']),
    # ---------------- validation ----------------
    dict(id='V1', sec='validation', title='Contrast checks see author surfaces and alpha (was round 1 E6)', program='DD', phase=1, closes=['G04'], rf=['RF15'], breaking='no',
         cost=C('small (validator)', 'none', 'none', 'none'), existing=[]),
    dict(id='V2', sec='validation', title='Silent substitutions become findings (mid-word break, eyebrow color replaced, chart option ignored)', program='DD', phase=1, closes=[], rf=[], breaking='no',
         cost=C('small', 'none', 'none', 'none'), existing=['FR-11 (finding wording)']),
    dict(id='V3', sec='validation', title='An invalid custom layout is a finding, not internal-error', program='engine bugs', phase=1, closes=[], rf=['RF20'], breaking='no',
         cost=C('small', 'none', 'none', 'none'), existing=[]),
    dict(id='V4', sec='validation', title='Hints for unit slips: overlay padding under 1 reads as a fraction', program='DD', phase=2, closes=[], rf=['RF11'], breaking='no',
         cost=C('small', 'none', 'none', 'none'), existing=[]),
    dict(id='V5', sec='validation', title='A drawn figure is reported: a slide whose core is many text overlays gets an info finding naming the construct that would hold it', program='DD', phase=3, closes=[], rf=['RF08'], breaking='no',
         cost=C('small', 'none', 'none', 'none'), existing=[]),
    dict(id='V6', sec='validation', title='opf convert says why it did not write (existing output) and exits non-zero', program='CLI', phase=1, closes=[], rf=['RF10'], breaking='no',
         cost=C('none', 'none', 'none', 'none'), existing=[]),
]


def compute(item):
    closes = set(item['closes'])
    slides, decks, value, valcal, full, recreated = 0, set(), 0.0, 0.0, 0, []
    r1, r2 = 0, 0
    for r in S:
        g = gaps_of(r)
        reach_g = set(r['allGaps'])
        hit = g & closes
        if reach_g & closes:
            slides += 1
            decks.add(r['deck'])
            if r['round'] == 1:
                r1 += 1
            else:
                r2 += 1
        if not hit:
            continue
        share = len(hit) / len(g)
        loss = 4 - RANK[r['grade']]
        value += loss * share
        if r['source'] == 'predicted':
            valcal += expected_loss(r['grade']) * share
        else:
            valcal += loss * share
        if hit == g:
            full += 1
        if r['source'] == 'recreated':
            recreated.append(sid(r))
    rf_slides = []
    for f in item['rf']:
        rf_slides += RF[f][1]
    rec_all = sorted(set(recreated) | set(rf_slides))
    return dict(reachSlides=slides, reachR1=r1, reachR2=r2, reachDecks=len(decks), value=round(value, 1),
                valueCalibrated=round(valcal, 1), full=full, recreated=rec_all,
                recreatedR1=sum(1 for x in rec_all if x.startswith('D')), recreatedR2=sum(1 for x in rec_all if x.startswith('E')))


out, metrics = [], {}
assigned = collections.Counter()
for it in ITEMS:
    m = compute(it)
    for g in it['closes']:
        assigned[g] += 1
    metrics[it['id']] = m
    out.append({
        'id': it['id'], 'section': it['sec'], 'title': it['title'], 'program': it['program'], 'phase': it['phase'],
        'closes': it['closes'], 'findings': it['rf'],
        'reachSlides': m['reachSlides'], 'reachDecks': m['reachDecks'], 'value': m['value'], 'valueCalibrated': m['valueCalibrated'],
        'full': m['full'], 'recreated': m['recreated'], 'breaking': it['breaking'], 'cost': it['cost'], 'existing': it['existing'],
    })

allgaps = {g for r in S for g in r['allGaps']}
missing = sorted(g for g in allgaps if g not in assigned)
dup = sorted(g for g, c in assigned.items() if c > 1)
print('unassigned gaps:', missing, 'assigned twice:', dup)
json.dump(metrics, open(os.path.join(ROOT, 'out2/rec/_metrics.json'), 'w', encoding='utf-8'), indent=1)
json.dump({'rf': {k: {'what': v[0], 'slides': v[1]} for k, v in RF.items()}}, open(os.path.join(ROOT, 'out2/rec/_findings.json'), 'w', encoding='utf-8'), indent=1)
json.dump(out, open(os.path.join(ROOT, 'out2/rec/format-engine.json'), 'w', encoding='utf-8'), indent=1)
for it in sorted(out, key=lambda x: -x['valueCalibrated']):
    m = metrics[it['id']]
    print(f"{it['id']:4} reach {it['reachSlides']:4} (r1 {m['reachR1']:3} r2 {m['reachR2']:4}) decks {it['reachDecks']:3} value {it['value']:6} cal {it['valueCalibrated']:6} full {it['full']:3} rec r1 {m['recreatedR1']:2} r2 {m['recreatedR2']:2}  {it['title'][:60]}")


# ---- second estimate: extrapolated from the recreated samples (round 1: 125 of 198; round 2: 99 of 2557) ----
REC = {sid(r): r for r in S if r['source'] == 'recreated'}


def sample_value(it):
    closes = set(it['closes'])
    rfs = set()
    for f in it['rf']:
        rfs |= set(RF[f][1])
    v1 = v2 = 0.0
    n1 = n2 = 0
    for k, r in REC.items():
        g = gaps_of(r)
        hit = g & closes
        extra = 1 if k in rfs else 0
        if not hit and not extra:
            continue
        share = (len(hit) + extra) / (len(g) + extra) if (len(g) + extra) else 1
        loss = 4 - RANK[r['grade']]
        if r['round'] == 1:
            v1 += loss * share; n1 += 1
        else:
            v2 += loss * share; n2 += 1
    return round(v1 * 198 / 125 + v2 * 2557 / 99, 1), round(n1 * 198 / 125 + n2 * 2557 / 99)


for o in out:
    it = next(i for i in ITEMS if i['id'] == o['id'])
    sv, sr = sample_value(it)
    o['valueSample'] = sv
    o['reachSample'] = sr
json.dump(out, open(os.path.join(ROOT, 'out2/rec/format-engine.json'), 'w', encoding='utf-8'), indent=1)
print()
for o in sorted(out, key=lambda x: -max(x['valueCalibrated'], x['valueSample'])):
    print(f"{o['id']:4} cal {o['valueCalibrated']:6} sample {o['valueSample']:7} reachSample {o['reachSample']:5} reach {o['reachSlides']}")


# ---- the reviewers' "single change that would move it up a grade" (recreate2/*/review.md), first change named, mapped to items ----
SINGLE = {
    'E005 s-13': 'F4', 'E009 s-14': 'F11', 'E010 s-10': 'F1', 'E012 s-15': 'L1', 'E013 s-08': 'F8', 'E016 s-12': 'F4', 'E016 s-17': 'F22',
    'E022 s-12': 'F2', 'E026 s-04': 'F4', 'E026 s-18': 'F1', 'E027 s-01': 'F3', 'E027 s-08': 'E4', 'E028 s-10': 'F7', 'E029 s-09': 'F25',
    'E036 s-03': 'L4', 'E037 s-11': 'F7', 'E039 s-03': 'F12', 'E040 s-16': 'F23', 'E041 s-16': 'F2', 'E043 s-08': 'F24', 'E044 s-10': 'L4',
    'E052 s-11': 'F1', 'E053 s-06': 'F1', 'E058 s-05': 'F8', 'E058 s-06': 'F12', 'E060 s-13': 'F4', 'E068 s-09': 'F11', 'E070 s-07': 'L2',
    'E074 s-13': 'F13', 'E077 s-07': 'F8', 'E078 s-09': 'F11', 'E080 s-01': 'F19', 'E080 s-05': 'F7', 'E081 s-01': 'F5', 'E082 s-06': 'L2',
    'E083 s-02': 'F4', 'E086 s-16': 'F4', 'E088 s-06': 'L4', 'E089 s-05': 'F9', 'E089 s-24': 'F9', 'E093 s-04': 'F25', 'E093 s-08': 'F12',
    'E094 s-04': 'F19', 'E101 s-10': 'F12', 'E103 s-01': 'F5', 'E103 s-09': 'F16', 'E104 s-09': 'F1', 'E106 s-02': 'F25', 'E106 s-04': 'F8',
    'E108 s-41': 'L3', 'E110 s-07': 'F4', 'E111 s-10': 'F10', 'E114 s-02': 'F4', 'E116 s-01': 'F3', 'E116 s-10': 'F8', 'E117 s-04': 'E11',
    'E117 s-10': 'F24', 'E119 s-12': 'L4', 'E121 s-01': 'F3', 'E122 s-08': 'E2', 'E124 s-02': 'E8', 'E124 s-05': 'L4', 'E126 s-25': 'F3',
    'E129 s-11': 'F10', 'E132 s-01': 'F6', 'E133 s-07': 'F11', 'E139 s-01': 'F3', 'E139 s-08': 'F8', 'E142 s-12': 'F8', 'E146 s-09': 'F25',
    'E147 s-01': 'F3', 'E149 s-07': 'F1', 'E150 s-11': 'L1', 'E162 s-02': 'F5', 'E163 s-10': 'F25', 'E164 s-17': 'F8', 'E166 s-18': 'L1',
    'E169 s-19': 'E8', 'E175 s-03': 'F25', 'E176 s-06': 'F5', 'E177 s-14': 'F11', 'E178 s-05': 'F3', 'E178 s-10': 'L4', 'E179 s-09': 'P2',
    'E179 s-15': 'F1', 'E182 s-03': 'F4', 'E183 s-08': 'F25', 'E184 s-03': 'F11', 'E184 s-17': 'L2', 'E185 s-05': 'F15', 'E187 s-07': 'E9',
    'E188 s-05': 'L1', 'E188 s-12': 'F4', 'E194 s-04': 'F8', 'E194 s-15': 'F11', 'E195 s-07': 'F1', 'E195 s-11': 'F4', 'E197 s-06': 'F13',
    'E199 s-09': 'F23',
}
missing_single = sorted(set(sid(r) for r in S if r['source'] == 'recreated' and r['round'] == 2) - set(SINGLE))
print('single-change map missing:', missing_single, 'mapped', len(SINGLE))
single = collections.Counter(SINGLE.values())
SAMPLE_FIRST = {'E3', 'E5', 'E7', 'E8', 'E9', 'E10', 'E11', 'X1', 'X2', 'F19', 'F8', 'E2', 'E4'}
for o in out:
    o['singleChange'] = single.get(o['id'], 0)
    if o['id'] in SAMPLE_FIRST:
        o['lift'] = o['valueSample']
        o['liftBasis'] = 'sample'
    elif o['valueSample'] == 0 or o['valueCalibrated'] == 0:
        o['lift'] = max(o['valueSample'], o['valueCalibrated'])
        o['liftBasis'] = 'one estimate'
    else:
        o['lift'] = round((o['valueCalibrated'] + o['valueSample']) / 2, 1)
        o['liftBasis'] = 'mean'
ranked = [o for o in out if o['section'] in ('format', 'layouts', 'engine', 'export') and o['phase']]
ranked.sort(key=lambda x: -x['lift'])
for i, o in enumerate(ranked, 1):
    o['rank'] = i
json.dump(out, open(os.path.join(ROOT, 'out2/rec/format-engine.json'), 'w', encoding='utf-8'), indent=1)
print()
for o in ranked[:30]:
    print(f"{o['rank']:2} {o['id']:4} lift {o['lift']:6} ({o['liftBasis']}) cal {o['valueCalibrated']} sample {o['valueSample']} reach {o['reachSlides']}/{o['reachDecks']} sampleReach {o['reachSample']} single {o['singleChange']} phase {o['phase']}")
