---
type: fixed
packages: [opf]
---
The Ajv schema engine resolves the branches of a union against the schema they are written in. A layout record key that points into the document schema (such as `design.listBullet`) no longer makes `validate` throw "can't resolve reference" when the value takes one of the union's other branches; the precompiled engine already resolved them this way.
