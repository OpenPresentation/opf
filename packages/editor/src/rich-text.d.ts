export type TextRun = string | {text:string; bold?:boolean; italic?:boolean; underline?:boolean; strikethrough?:boolean; color?:string; fontFamily?:string; fontSize?:number; link?:string; superscript?:boolean; subscript?:boolean; fontWeight?:number; letterSpacing?:number; caps?:'all'|'small'|'none'; [key:string]:unknown};
export interface TextRunFormat {
  bold?:boolean|null; italic?:boolean|null; underline?:boolean|null; strikethrough?:boolean|null;
  superscript?:boolean|null; subscript?:boolean|null; color?:string|null; fontFamily?:string|null;
  fontSize?:number|null; link?:string|null;
  /** FR-13: 100 to 900 in steps of 100; wins over bold. */
  fontWeight?:number|null;
  /** FR-13: letter spacing in em, -0.1 to 0.5. */
  letterSpacing?:number|null;
  caps?:'all'|'small'|'none'|null;
}
export declare function richTextContent(value:string|TextRun[]):string;
/** Nonempty UTF-16 range on grapheme boundaries; null removes an override. */
export declare function formatRichTextRange(value:string|TextRun[],start:number,end:number,format:TextRunFormat):TextRun[];
export declare function replaceRichTextRange(value:string|TextRun[],start:number,end:number,replacement:string):TextRun[];
/** Preserve run metadata and untouched source line endings. Change offsets use the textarea's LF-normalized UTF-16 text; inserted newlines follow the source's first ending. */
export declare function updateRichTextInput(value:string|TextRun[],nextText:string,change?:{start:number;end:number;inputType?:string}):TextRun[];
