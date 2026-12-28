---
type: changed
packages: [editor]
---
The editor offers PowerPoint's four Background Styles where people look for them:
- The Design menu has a Background tab with Light 1, Light 2, Dark 2 and Dark 1, drawn in the deck's own colors. A choice sets `design.variant` for the deck in one undo step. New labels: `background`, `backgrounds`, `backgroundHint`; `count` and `applied` are also called with the kind `background`.
- Choosing a background removes the plain color the same scope set as its own `background`, which used to stay on the slide under text of the other tone. A picture, gradient or pattern stays. `setDesignVariant` and `prepareDesignVariant` take `keepBackground: true` to leave the color.
- `shadowed` also lists the slides that keep a solid background color of their own.
- The design controls call the section "Background style" (it was "Color variant"), and it and `VARIANT_BACKGROUND_SLOTS`, `VARIANT_SLOTS` and `THEME_BACKGROUND_SLOTS` are in PowerPoint's order: `light1`, `light2`, `dark2`, `dark1`.
