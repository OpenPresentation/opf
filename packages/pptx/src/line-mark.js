// The export starts a left-to-right line whose first letter is Hebrew or Arabic with a left-to-right mark, in the run of that phrase
// (markRightToLeftPhrases in native-language-provenance.js). Only such a run states the same language in lang and altLang, so an author's
// own mark, which stands in the run before the phrase, stays.
export const LEFT_TO_RIGHT_MARK = '\u200E';
export const withoutLineMarks = xml => !xml.includes(LEFT_TO_RIGHT_MARK) ? xml
  : xml.replace(/(<a:rPr\b[^>]*\slang="(he-IL|ar-SA)" altLang="\2"(?:(?!<a:t>)[\s\S])*<a:t>)\u200E/g, '$1');
