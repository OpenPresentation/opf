/** A relative path with plain names and a supported image extension. */
const LOCAL_IMAGE = /^\.\/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*\.(?:png|jpe?g|gif|webp|svg)$/i;
const IMAGE_DATA = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/]*={0,2}$/;

export const isLocalImage = (value: string): boolean => value.length <= 200 && LOCAL_IMAGE.test(value);
export const isExampleImageData = (value: unknown): value is string => typeof value === "string" && IMAGE_DATA.test(value);
/** The most files one read_example_files call names. */
export const EXAMPLE_FILE_BATCH = 32;
