---
type: fixed
packages: [opf]
---

A number format with a bracketed Excel code outside quotes, such as a condition (`[>=1000]$0.0,"T";$0"B"`), a color (`[Red]0`) or a locale (`[$-409]0`), is now a `number-format-invalid` error. Before, it validated and the label printed the brackets as text (`[>=11200]$0.0`). OPF formats have no conditions, colors or locale codes; a bracket written in quotes (`"["0"]"`) still prints as text.
