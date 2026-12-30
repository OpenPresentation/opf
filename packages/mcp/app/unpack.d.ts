/** The bytes whose raw DEFLATE form `text` holds. */
export declare const unpackBytes: (text: string) => Uint8Array;
/** The value whose JSON text, compressed with raw DEFLATE, `text` holds. */
export declare const unpackJson: (text: string) => unknown;
