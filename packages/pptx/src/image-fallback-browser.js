// Decode only the supplied local bytes. No URL is fetched and no canvas is
// attached to the document. Animated WebP becomes its first decoded frame.
// CE-02: an edge server has no picture decoder of its own; `decode` is options.svgRasterizer.webpToPng, the host's.
export async function webpToPng(bytes, decode) {
  if (typeof createImageBitmap !== 'function' && typeof Image === 'undefined') {
    if (typeof decode !== 'function') throw new Error('This host has no image decoder: pass options.svgRasterizer from @openpresentation/opf-render/export-edge, or keep WebP pictures (imageFormat: "preserve").');
    return decode(bytes);
  }
  const blob = new Blob([bytes], {type:'image/webp'});
  let picture, objectUrl;
  try {
    if (typeof createImageBitmap === 'function') {
      picture = await createImageBitmap(blob);
    } else {
      objectUrl = URL.createObjectURL(blob);
      picture = new Image();
      picture.src = objectUrl;
      await picture.decode();
    }
    const width = picture.width || picture.naturalWidth;
    const height = picture.height || picture.naturalHeight;
    if (!width || !height || width * height > 40_000_000) throw new Error('Image dimensions exceed the 40 megapixel conversion limit.');
    const canvas = typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(width, height) : document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser has no 2D canvas.');
    context.drawImage(picture, 0, 0);
    const png = canvas.convertToBlob
      ? await canvas.convertToBlob({type:'image/png'})
      : await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('PNG encoding failed.')), 'image/png'));
    return new Uint8Array(await png.arrayBuffer());
  } finally {
    picture?.close?.();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

// A browser has no deterministic SVG rasterizer here: pass options.svgRasterizer (for example one that draws the SVG
// on a canvas) to export SVG pictures. Without it the SVG picture exports as the "Image unavailable" placeholder.
export async function svgToPng() {
  const unavailable = new Error('Browsers need options.svgRasterizer to export SVG pictures.');
  unavailable.code = 'svg-rasterizer-unavailable';
  throw unavailable;
}

export async function readLocalFile() {
  throw new Error('A browser cannot read a local file: pass the SVG as a data URI or through imageResolver.');
}

// A raster by path is a file of the page's own site.
export async function readImageFile(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`The image could not be loaded (${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}
