# SVG pictures that follow the theme in PowerPoint

Measured with PowerPoint 16.0.20625 on Windows, 2026-12-29, from `graphic-test/classes.pptx` (commit f2b65cad). Evidence only, not for merging.

## Findings

1. A shape follows the theme when it has the class `MsftOfcThm_<Slot>_Fill_v2` or `MsftOfcThm_<Slot>_Stroke_v2` **and** the SVG has a matching rule in its `<style>` block. Without the rule nothing followed. The names without `_v2` also worked.
2. The theme color wins on opening: the SVG says #1D6F78, but PowerPoint draws the theme's Accent 1, #0F5E6B.
3. `Text1` and `Background1` follow the slide's color mapping, so they swap on background style 4.
4. Opacity stays a separate attribute (`fill-opacity`, `stroke-opacity`) and is kept when the color changes.
5. Gradient stops never followed. Tried on `<stop>`: `Accent1_Stop`, `_Stop_v2`, `_Fill_v2`, `_Stop_Color_v2`, `_StopColor_v2`, `_GradientStop_v2`. `currentColor` turned black.
6. What works instead of a gradient: a flat shape with `Accent1_Fill_v2` and a `mask` that holds a white-to-transparent gradient. It faded and turned red with the theme.
7. A class on a `<g>` did not follow; the class has to be on the shape. A `_Fill_v2` class on a shape whose fill is a gradient replaces the gradient with a flat color.
8. Saving did not change the SVG of slide 1, but removed the PNG fallback pictures from the file.

## Slide 1, measured colors

| Square | a) opened | b) Accent 1 red | c) and style 4 | d) reopened |
| --- | --- | --- | --- | --- |
| 1 no class | 1D6F78 | 1D6F78 | 1D6F78 | 1D6F78 |
| 2 Accent1_Fill | 0F5E6B | FF0000 | FF0000 | FF0000 |
| 3 Accent1_Fill_v2 | 0F5E6B | FF0000 | FF0000 | FF0000 |
| 4 Accent1_Fill_v2, 40% | 99BBC0 | F99595 | 7C1E20 | 7C1E20 |
| 5 Accent1_Stroke | 0F5E6B | FF0000 | FF0000 | FF0000 |
| 6 Accent1_Stroke_v2, 50% | 82ABB1 | FA7C7C | 91191B | 91191B |
| 7 Text1_Fill_v2 | 243236 | 243236 | F5F8F8 | F5F8F8 |
| 8 Background1_Fill_v2 | F5F8F8 | F5F8F8 | 243236 | 243236 |
| 9 gradient, no class (corners) | 26747D to D4E3E5 | same | 1D6C75 to 233B40 | same as c |
| 10 gradient, Accent1_Stop | as 9 | as 9 | as 9 | as 9 |
| 11 gradient, Accent1_Stop_v2 | as 9 | as 9 | as 9 | as 9 |
| 12 fill / Text1_Stroke_v2 | 0F5E6B / 243236 | FF0000 / 243236 | FF0000 / F5F8F8 | FF0000 / F5F8F8 |

Squares 4, 6 and 9 to 11 are partly transparent, so their measured color includes the ground (F5F8F8, or 243236 on style 4). Pictures c and d are identical.

## What PowerPoint writes (slide 2)

The object model works on the graphic (shape type 28). PowerPoint rewrites the SVG, for example for Accent 2 (`s2-fill-accent2.svg`):

    <style>
    .MsftOfcThm_Accent2_Fill_v2 {
     fill:#D9962F; 
    }
    </style>
    <rect ... class="MsftOfcThm_Accent2_Fill_v2" fill="#D9962F"/>

- Line, Accent 3: `.MsftOfcThm_Accent3_Stroke_v2 { stroke:#5FA3A8; }`. Text 1: `.MsftOfcThm_Text1_Fill_v2 { fill:#243236; }`.
- Fill and line together: both classes, separated by a space.
- 60% lighter: `MsftOfcThm_Accent2_lumMod_40_lumOff_60_Fill_v2`, rule `fill:#F0D5AC`, attribute `fill="#D9962F"`.
- Setting a fill applies to every shape. It also filled the open path that had `fill="none"`, and dropped the circle's `fill-opacity="0.4"`.
- Setting `Fill.Transparency` to 0.5 wrote `fill-opacity="0.5"` on every shape. The class stayed the same.
- Setting only the line kept the fills and the circle's opacity, and added a stroke to shapes that had none.
- `Fill.TwoColorGradient` raised no error, but PowerPoint wrote a flat fill.
- All six flat variants followed a theme change after saving and reopening.

## Not done

Office's own icons: the object model has no call to insert one; only the Insert Icons window does it.

## Files

`a-` to `d-`: slide 1. `extra-*`: other class names, with and without a style block. `s2-*`: slide 2 and the SVG files PowerPoint wrote. `s1-saved.svg`: slide 1 after saving. `extra-names.svg` is a test file of mine, not written by PowerPoint.
