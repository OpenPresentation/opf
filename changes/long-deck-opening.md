---
type: fixed
packages: [editor, render]
---
A deck of more than 20 slides opens sooner in the editor when its fonts load on demand, and the page answers meanwhile. In our test, 100 slides took 2.9 seconds instead of 5.3, and 60 slides 3.1 instead of 4.0. (#2078)

`fonts.ensure(deck, { slide })` in the browser loads the faces one slide draws, ahead of the call for the whole deck.
