---
type: changed
packages: [opf]
native: none
native-reason: PowerPoint breaks its own lines; the change is where the drawn preview and measured heights break one long token.
---
A token too long for its line (an email address, a compound with hyphens) breaks after a `-`, `@`, `_` or `.` in the second half of the line when it has one, instead of wherever the line is full.
