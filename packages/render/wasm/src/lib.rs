//! resvg as a small WebAssembly module with a plain C interface (no wasm-bindgen, no WASI): SVG text and font bytes in, PNG or RGBA
//! bytes out. `packages/render/src/raster-wasm.js` is its only caller. Nothing here reads a file or the network, and a picture is
//! read from a `data:` URL only.
use std::io::Cursor;
use std::sync::Arc;

use resvg::tiny_skia::{Color, Pixmap, Transform};
use resvg::usvg::{fontdb, ImageHrefResolver, Options, Tree};

/// What a call gives back: bytes, and the picture's size. The caller reads it with the `result_*` functions and frees it.
pub struct Output {
    failed: bool,
    bytes: Vec<u8>,
    width: u32,
    height: u32,
}

impl Output {
    fn boxed(bytes: Vec<u8>, width: u32, height: u32) -> *mut Output {
        Box::into_raw(Box::new(Output { failed: false, bytes, width, height }))
    }
    fn error(message: String) -> *mut Output {
        Box::into_raw(Box::new(Output { failed: true, bytes: message.into_bytes(), width: 0, height: 0 }))
    }
}

/// `length` bytes for the caller to fill. The call that receives them owns and frees them.
#[no_mangle]
pub extern "C" fn allocate(length: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; length].into_boxed_slice()) as *mut u8
}

unsafe fn take(pointer: *mut u8, length: usize) -> Vec<u8> {
    Box::from_raw(std::ptr::slice_from_raw_parts_mut(pointer, length)).into_vec()
}

unsafe fn take_text(pointer: *mut u8, length: usize) -> String {
    match String::from_utf8(take(pointer, length)) {
        Ok(text) => text,
        Err(error) => String::from_utf8_lossy(error.as_bytes()).into_owned(),
    }
}

#[no_mangle]
pub extern "C" fn result_failed(output: &Output) -> bool {
    output.failed
}
#[no_mangle]
pub extern "C" fn result_bytes(output: &Output) -> *const u8 {
    output.bytes.as_ptr()
}
#[no_mangle]
pub extern "C" fn result_length(output: &Output) -> usize {
    output.bytes.len()
}
#[no_mangle]
pub extern "C" fn result_width(output: &Output) -> u32 {
    output.width
}
#[no_mangle]
pub extern "C" fn result_height(output: &Output) -> u32 {
    output.height
}
#[no_mangle]
pub unsafe extern "C" fn result_free(output: *mut Output) {
    drop(Box::from_raw(output));
}

#[no_mangle]
pub extern "C" fn fonts_new() -> *mut Arc<fontdb::Database> {
    Box::into_raw(Box::new(Arc::new(fontdb::Database::new())))
}
#[no_mangle]
pub unsafe extern "C" fn fonts_free(fonts: *mut Arc<fontdb::Database>) {
    drop(Box::from_raw(fonts));
}

/// Adds the faces of a font file. Bytes that are no font add none.
#[no_mangle]
pub unsafe extern "C" fn fonts_add(fonts: &mut Arc<fontdb::Database>, pointer: *mut u8, length: usize) {
    Arc::make_mut(fonts).load_font_data(take(pointer, length));
}

#[no_mangle]
pub extern "C" fn fonts_count(fonts: &Arc<fontdb::Database>) -> usize {
    fonts.len()
}

/// The family names of face `index`, one per line.
#[no_mangle]
pub extern "C" fn fonts_families(fonts: &Arc<fontdb::Database>, index: usize) -> *mut Output {
    let names: Vec<&str> = fonts
        .faces()
        .nth(index)
        .map(|face| face.families.iter().map(|(name, _)| name.as_str()).collect())
        .unwrap_or_default();
    Output::boxed(names.join("\n").into_bytes(), 0, 0)
}

#[no_mangle]
pub extern "C" fn fonts_remove(fonts: &mut Arc<fontdb::Database>, index: usize) {
    let id = fonts.faces().nth(index).map(|face| face.id);
    if let Some(id) = id {
        Arc::make_mut(fonts).remove_face(id);
    }
}

/// The family every CSS generic name (`serif`, `monospace`, ...) stands for.
#[no_mangle]
pub unsafe extern "C" fn fonts_generic(fonts: &mut Arc<fontdb::Database>, pointer: *mut u8, length: usize) {
    let family = take_text(pointer, length);
    let database = Arc::make_mut(fonts);
    database.set_serif_family(family.as_str());
    database.set_sans_serif_family(family.as_str());
    database.set_cursive_family(family.as_str());
    database.set_fantasy_family(family.as_str());
    database.set_monospace_family(family.as_str());
}

/// Draws an SVG at `scale` over `background` (a CSS color): a PNG, or with `pixels` its RGBA bytes.
#[no_mangle]
pub unsafe extern "C" fn draw(
    fonts: &Arc<fontdb::Database>,
    svg: *mut u8,
    svg_length: usize,
    family: *mut u8,
    family_length: usize,
    background: *mut u8,
    background_length: usize,
    scale: f64,
    dpi: f32,
    pixels: bool,
) -> *mut Output {
    let svg = take_text(svg, svg_length);
    let family = take_text(family, family_length);
    let background = take_text(background, background_length);
    match draw_svg(fonts, &svg, family, &background, scale, dpi, pixels) {
        Ok((bytes, width, height)) => Output::boxed(bytes, width, height),
        Err(message) => Output::error(message),
    }
}

fn draw_svg(
    fonts: &Arc<fontdb::Database>,
    svg: &str,
    font_family: String,
    background: &str,
    scale: f64,
    dpi: f32,
    pixels: bool,
) -> Result<(Vec<u8>, u32, u32), String> {
    let options = Options {
        dpi,
        font_family,
        fontdb: fonts.clone(),
        image_href_resolver: ImageHrefResolver {
            resolve_data: ImageHrefResolver::default_data_resolver(),
            resolve_string: Box::new(|_, _| None),
        },
        ..Options::default()
    };
    let tree = Tree::from_str(svg, &options).map_err(|error| error.to_string())?;
    let color: svgtypes::Color = background.parse().map_err(|error: svgtypes::Error| error.to_string())?;
    let (from_width, from_height) = (f64::from(tree.size().width()), f64::from(tree.size().height()));
    let (width, height) = ((from_width * scale + 0.5).floor(), (from_height * scale + 0.5).floor());
    let mut pixmap = Pixmap::new(width as u32, height as u32)
        .ok_or_else(|| format!("a picture of {width} by {height} pixels cannot be drawn"))?;
    pixmap.fill(Color::from_rgba8(color.red, color.green, color.blue, color.alpha));
    let transform = Transform::from_scale((width / from_width) as f32, (height / from_height) as f32);
    resvg::render(&tree, transform, &mut pixmap.as_mut());
    let (width, height) = (pixmap.width(), pixmap.height());
    let bytes = if pixels { pixmap.take_demultiplied() } else { pixmap.encode_png().map_err(|error| error.to_string())? };
    Ok((bytes, width, height))
}

/// The largest picture `picture` reads: the limit the other hosts have.
const MAX_PIXELS: u64 = 40_000_000;

/// Reads a PNG, JPEG, WebP or GIF (its first frame) upright, as its EXIF `orientation` (1 to 8) says: RGBA bytes, or with `encoded` a PNG.
#[no_mangle]
pub unsafe extern "C" fn picture(pointer: *mut u8, length: usize, orientation: u32, encoded: bool) -> *mut Output {
    let result = decode(&take(pointer, length)).and_then(|(data, width, height)| {
        let (data, width, height) = upright(data, width, height, orientation);
        let bytes = if encoded { encode_png(&data, width, height)? } else { data };
        Ok((bytes, width, height))
    });
    match result {
        Ok((bytes, width, height)) => Output::boxed(bytes, width, height),
        Err(message) => Output::error(message),
    }
}

type Pixels = (Vec<u8>, u32, u32);

fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn check_size(width: u32, height: u32) -> Result<(), String> {
    if width == 0 || height == 0 {
        return Err("The picture has no size.".into());
    }
    if u64::from(width) * u64::from(height) > MAX_PIXELS {
        return Err("The picture is larger than 40 megapixels.".into());
    }
    Ok(())
}

fn decode(bytes: &[u8]) -> Result<Pixels, String> {
    if bytes.starts_with(b"\x89PNG") {
        decode_png(bytes)
    } else if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        decode_jpeg(bytes)
    } else if bytes.starts_with(b"GIF8") {
        decode_gif(bytes)
    } else if bytes.len() > 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
        decode_webp(bytes)
    } else {
        Err("The picture is not a PNG, JPEG, WebP or GIF.".into())
    }
}

fn decode_png(bytes: &[u8]) -> Result<Pixels, String> {
    let mut decoder = png::Decoder::new(Cursor::new(bytes));
    decoder.set_transformations(png::Transformations::normalize_to_color8());
    let mut reader = decoder.read_info().map_err(text)?;
    check_size(reader.info().width, reader.info().height)?;
    let mut data = vec![0; reader.output_buffer_size().ok_or("The picture is too large.")?];
    let frame = reader.next_frame(&mut data).map_err(text)?;
    data.truncate(frame.buffer_size());
    let data = match frame.color_type {
        png::ColorType::Rgba => data,
        png::ColorType::Rgb => opaque(&data),
        png::ColorType::Grayscale => data.iter().flat_map(|&gray| [gray, gray, gray, 255]).collect(),
        png::ColorType::GrayscaleAlpha => data.chunks_exact(2).flat_map(|p| [p[0], p[0], p[0], p[1]]).collect(),
        png::ColorType::Indexed => return Err("The picture's palette could not be read.".into()),
    };
    Ok((data, frame.width, frame.height))
}

fn decode_jpeg(bytes: &[u8]) -> Result<Pixels, String> {
    use zune_core::{colorspace::ColorSpace, options::DecoderOptions};
    let options = DecoderOptions::default().jpeg_set_out_colorspace(ColorSpace::RGBA);
    let mut decoder = zune_jpeg::JpegDecoder::new_with_options(Cursor::new(bytes), options);
    decoder.decode_headers().map_err(text)?;
    let (width, height) = decoder.info().map(|info| (u32::from(info.width), u32::from(info.height))).ok_or("The picture has no size.")?;
    check_size(width, height)?;
    if decoder.output_colorspace() != Some(ColorSpace::RGBA) {
        return Err("The picture's colors cannot be read as RGB.".into());
    }
    Ok((decoder.decode().map_err(text)?, width, height))
}

fn decode_gif(bytes: &[u8]) -> Result<Pixels, String> {
    let mut options = gif::DecodeOptions::new();
    options.set_color_output(gif::ColorOutput::RGBA);
    let mut decoder = options.read_info(bytes).map_err(text)?;
    let (width, height) = (u32::from(decoder.width()), u32::from(decoder.height()));
    check_size(width, height)?;
    let frame = decoder.read_next_frame().map_err(text)?.ok_or("The picture has no frame.")?;
    let (left, top, across) = (usize::from(frame.left), usize::from(frame.top), usize::from(frame.width));
    let mut data = vec![0; width as usize * height as usize * 4];
    let shown = across.min((width as usize).saturating_sub(left)) * 4;
    if shown > 0 {
        for (y, row) in frame.buffer.chunks_exact(across * 4).enumerate().take((height as usize).saturating_sub(top)) {
            let start = ((top + y) * width as usize + left) * 4;
            data[start..start + shown].copy_from_slice(&row[..shown]);
        }
    }
    Ok((data, width, height))
}

fn decode_webp(bytes: &[u8]) -> Result<Pixels, String> {
    let mut decoder = image_webp::WebPDecoder::new(Cursor::new(bytes)).map_err(text)?;
    let (width, height) = decoder.dimensions();
    check_size(width, height)?;
    let mut data = vec![0; decoder.output_buffer_size().ok_or("The picture is too large.")?];
    decoder.read_image(&mut data).map_err(text)?;
    let data = if decoder.has_alpha() { data } else { opaque(&data) };
    Ok((data, width, height))
}

fn opaque(rgb: &[u8]) -> Vec<u8> {
    rgb.chunks_exact(3).flat_map(|p| [p[0], p[1], p[2], 255]).collect()
}

/// The picture turned and mirrored as an EXIF orientation says.
fn upright(data: Vec<u8>, width: u32, height: u32, orientation: u32) -> Pixels {
    if !(2..=8).contains(&orientation) {
        return (data, width, height);
    }
    let (w, h) = (width as usize, height as usize);
    let turned = orientation >= 5;
    let (across, down) = if turned { (h, w) } else { (w, h) };
    let mut out = Vec::with_capacity(data.len());
    for y in 0..down {
        for x in 0..across {
            let (from_x, from_y) = match orientation {
                2 => (w - 1 - x, y),
                3 => (w - 1 - x, h - 1 - y),
                4 => (x, h - 1 - y),
                5 => (y, x),
                6 => (y, h - 1 - x),
                7 => (w - 1 - y, h - 1 - x),
                _ => (w - 1 - y, x),
            };
            let at = (from_y * w + from_x) * 4;
            out.extend_from_slice(&data[at..at + 4]);
        }
    }
    (out, across as u32, down as u32)
}

fn encode_png(data: &[u8], width: u32, height: u32) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    let mut encoder = png::Encoder::new(&mut bytes, width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header().map_err(text)?;
    writer.write_image_data(data).map_err(text)?;
    writer.finish().map_err(text)?;
    Ok(bytes)
}
