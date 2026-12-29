// DD-07b: the engine default before studio became it (the former minimal theme's navy dark2 ground on the pre-DD-01 cool-horizon slots).
// Tests whose subject is a deck on that ground name it here, so they keep testing what they were written for; a deck that names no theme
// now draws as studio.
export const FORMER_COLOR_SCHEME = Object.freeze({
  accent1: '#2874A6', accent2: '#1B4F72', accent3: '#5499C7', accent4: '#7BDBB2', accent5: '#3AC67A', accent6: '#24A89E',
  dark1: '#000000', dark2: '#011842', light1: '#FFFFFF', light2: '#F0F0F0', hyperlink: '#0000EE', followedHyperlink: '#551A8B',
});
export const FORMER_DESIGN = Object.freeze({background: 'dark2', colorScheme: FORMER_COLOR_SCHEME});
// The former default font scheme, Aptos Display over Aptos, named inline so no catalog is needed.
export const APTOS_FONT_SCHEME = Object.freeze({heading: 'Aptos Display', body: 'Aptos'});
// A deck that names neither a theme nor a font scheme, with the Aptos scheme named: the default its PowerPoint witnesses were measured on.
export const onAptos = deck => deck.design?.theme || deck.design?.fontScheme ? deck : {...deck, design: {...deck.design, fontScheme: APTOS_FONT_SCHEME}};
