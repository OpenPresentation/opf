---
type: changed
packages: [opf, editor]
---
FR-16: the icon-set ids `var` and `asset` are reserved. An icon `var:<name>` is no longer read as icon `<name>` of a set named `var`: the schema's `IconReference` and the engine's icon parser refuse it (`asset:<id>` stays an SVG source), so `var:organization` without `.logo` is invalid, while a slide's `icon` still takes the organization logo (`var:organization.logo.icon`). An embedded set (`catalogs.<group>.iconSets`) cannot be named `var` or `asset`. Two new invalid conformance cases.
