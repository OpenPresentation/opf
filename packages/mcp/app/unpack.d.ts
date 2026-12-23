/** The bytes whose raw DEFLATE form `base64` holds. */
export declare const unpackBytes: (base64: string) => Uint8Array;
/** The value whose JSON text, compressed with raw DEFLATE, `base64` holds. */
export declare const unpackJson: (base64: string) => unknown;
