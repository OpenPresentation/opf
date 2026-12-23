---
type: fixed
packages: [opf]
---

A number format with a bracketed Excel code outside quotes, such as a condition (`[>=1000]$0.0,"T";$0"B"`), a color (`[Red]0`) or a locale (`[$-409]0`), is now a `number-format-invalid` error. Before, it validated and the label printed the brackets as text (`[>=11200]$0.0`). An unclosed `[` is an error too. OPF formats have no conditions, colors or locale codes; every other bracket still prints as text, such as a unit (`0 [kg]`), a bracketed value (`[0]`) or a quoted bracket (`"["0"]"`).
