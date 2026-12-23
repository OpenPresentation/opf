---
type: added
packages: [opf, cli, mcp, editor]
---
A key that sounds right but isn't OPF now gets an answer instead of "Review it against this object's schema". `opf/schema` says where the content goes and offers a fix that moves it with every value kept: `list` on a slide or block is `items`; `value`, `label` and a metric's other fields on a block go inside `metric`; `content` and region names such as `body` and `lead` on a slide go into `blocks`, the name as the block's `region`; `background` on a slide, and `theme`, `colorScheme`, `fontScheme` or `background` on the deck, go inside `design`; `speakerNotes` is `notes`. The fixes are not marked safe, so `opf fix` doesn't apply them on its own.
