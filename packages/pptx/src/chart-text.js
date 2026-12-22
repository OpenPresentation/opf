// Text for the chart parts and workbooks OPF writes itself: XML entities, and no character XML 1.0 forbids (controls, lone surrogates).
const ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const ENTITIES = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'};

export const escapeChartText = value => value === undefined || value === null ? '' : String(value).replace(ILLEGAL, '').replace(/[&<>"']/g, char => ENTITIES[char]);
