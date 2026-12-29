// A deck that names no theme takes the look of the default theme (its cards, icons, bullets and labels). `bare(deck)` gives such a deck a
// theme with no look of its own, for tests of what the engine draws and writes by itself.
export const bare = (deck) => deck.design?.theme !== undefined ? deck : {
  ...deck,
  design: { ...deck.design, theme: 'custom:bare' },
  catalogs: { ...deck.catalogs, custom: { ...deck.catalogs?.custom, themes: { ...deck.catalogs?.custom?.themes, bare: { name: 'Bare' } } } },
};
