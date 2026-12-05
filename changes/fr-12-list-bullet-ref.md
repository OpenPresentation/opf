---
type: changed
packages: [opf]
---
FR-12: `design.listBullet` refers to the new `ListBullet` definition (the type, `"character"`, `"image"` or `"none"`, or the object that styles the character bullet), so its inline `enum` moves into that definition's string branch. Every value 0.37 accepted is still valid and draws as before; nothing to rewrite. Named as the gate names them: `opf.schema.json:$defs.Design.properties.listBullet`, `layout.schema.json:$defs.DesignHints.properties.listBullet` and `theme.schema.json:properties.design.properties.listBullet`.
