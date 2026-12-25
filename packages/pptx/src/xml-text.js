// Text for the parts OPF writes itself: XML entities, and no character XML 1.0 forbids (controls, lone surrogates).
const ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const ENTITIES = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'};

export const escapeXmlText = value => value === undefined || value === null ? '' : String(value).replace(ILLEGAL, '').replace(/[&<>"']/g, char => ENTITIES[char]);

/** The list level of a paragraph from its `lvl` attribute: 0 to 8, the levels PowerPoint has. A file can name any number. */
export const paragraphLevel = value => {
  const level = Math.trunc(Number(value ?? 0));
  return level > 0 ? Math.min(level, 8) : 0;
};
