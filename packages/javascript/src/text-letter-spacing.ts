// The scripts letterSpacing leaves alone (LH-189's display letterSpacing, the eyebrow's, and FR-13's author letterSpacing), in a module of its own so
// validation (check-document) reads the same rule as the engine without loading the composition.
/**
 * LH-189: whether display text takes the display pitch and tightens its letterSpacing: it has a letter or a digit, and every character is a
 * letter of a script with case the deck's faces draw (Latin, Greek, Cyrillic), a combining mark, an ASCII digit, punctuation, a space or a
 * plain symbol of figures (TRACKED_SYMBOLS). Letter spacing would break the joining of a cursive script or the even rhythm of full-width text,
 * those scripts' tall marks or full-em glyphs need the body pitch between lines, and the characters script faces draw (Armenian, Arabic-Indic
 * and Myanmar digits, emoji, mathematical letters) are pinned to measured advances, which carry no letterSpacing.
 */
export function displayTracks(text: string): boolean { return /[\p{L}\p{N}]/u.test(text) && !UNTRACKED_TEXT.test(text); }
/**
 * FR-13: whether an author's letterSpacing on `text` is dropped: only when the text holds a letter of a joining script (Arabic, Syriac, N'Ko,
 * Mongolian and the others whose letters connect), where letter spacing would pull the joined letters apart. Everything else keeps the
 * author's letterSpacing: line breaks, tabs, arrows, symbols, emoji, and scripts that do not join (Hebrew, CJK, Thai, Devanagari). This is
 * narrower than the engine's own display letterSpacing (displayTracks), which an author's choice overrides.
 */
export function letterSpacingDropped(text: string): boolean { return JOINING_TEXT.test(text); }
/** A letter or mark of a script whose letters join (cursive connection): letterSpacing breaks the joins. */
export const JOINING_TEXT = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}\p{Script=Mongolian}\p{Script=Mandaic}\p{Script=Manichaean}\p{Script=Psalter_Pahlavi}\p{Script=Hanifi_Rohingya}\p{Script=Sogdian}\p{Script=Old_Uyghur}\p{Script=Adlam}\p{Script=Phags_Pa}]/u;
const TRACKED_SYMBOLS = '$€£¥%+\\-−±×÷=<>&@#*/\\\\|~^°';
export const UNTRACKED_TEXT = new RegExp(`[^\\p{Script=Latin}\\p{Script=Greek}\\p{Script=Cyrillic}\\p{Mn}\\p{Me}0-9\\p{P}\\p{Zs}${TRACKED_SYMBOLS}]`, 'u');
