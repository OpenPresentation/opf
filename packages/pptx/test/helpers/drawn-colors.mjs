// An exported package as it is drawn, for tests that ask which color something has and not how the color is written. The export writes a gray
// between the text and the background, and a tint of an accent, as a theme color with transforms (src/color-map-follow.js), and leaves out a slide
// background that repeats the master's. `unzipDrawn` is fflate's unzipSync with those colors as the literal RRGGBB they give on their slide and
// each slide's background stated. A plain theme color stays a theme color. How the colors are written is tested in color-map-follow.mjs.
import {unzipSync} from 'fflate';
import {clrMapOf, colorsInXml, themeColorsOf} from './scheme-colors.mjs';

const decoder = new TextDecoder(), encoder = new TextEncoder();
const FOLLOWS = /<a:schemeClr val="\w+">(?=(?:<a:hue(?:Off)? [^>]*\/>)?<a:sat)(?:<a:(?:hue|hueOff|sat|satMod|lumMod|lumOff) val="-?\d+"\/>)+((?:<a:alpha val="\d+"\/>)?)<\/a:schemeClr>/g;

// `literalChartexText` also writes every text color of a chartex part and its style part as its literal and their other roles as the theme slot
// they name, for tests that compare the two parts' colors. `masters` writes the colors of the slide masters, the layouts and the table styles as drawn too.
export function unzipDrawn(bytes, {literalChartexText = false, masters = false} = {}) {
  const entries = unzipSync(bytes), read = path => entries[path] ? decoder.decode(entries[path]) : undefined;
  const themeXml = read('ppt/theme/theme1.xml');
  if (!themeXml) return entries;
  const theme = themeColorsOf(themeXml), master = clrMapOf(read('ppt/slideMasters/slideMaster1.xml') ?? '');
  const targets = path => [...(read(path.replace(/([^/]+)$/, '_rels/$1.rels')) ?? '').matchAll(/<Relationship\b[^>]*\bTarget="\.\.\/([^"]+)"/g)].map(match => `ppt/${match[1]}`);
  const flat = (path, map) => {
    const xml = read(path);
    entries[path] = encoder.encode(xml.replace(FOLLOWS, (color, alpha) => `<a:srgbClr val="${colorsInXml(color, theme, map)[0].hex}">${alpha}</a:srgbClr>`.replace(/("\d+"|"[\dA-F]{6}")><\/a:srgbClr>$/, '$1/>')));
  };
  for (const path of Object.keys(entries).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name))) {
    let xml = read(path);
    const map = {...master, ...clrMapOf(xml)};
    if (!/<p:bg>/.test(xml)) {
      const layout = targets(path).find(name => /slideLayout\d+\.xml$/.test(name)), above = [layout, layout && targets(layout).find(name => /slideMaster\d+\.xml$/.test(name))];
      const background = above.map(name => name && /<p:bg>[\s\S]*?<\/p:bg>/.exec(read(name))?.[0]).find(Boolean)
        ?.replace(/<p:bgRef idx="1001">([\s\S]*?)<\/p:bgRef>/, '<p:bgPr><a:solidFill>$1</a:solidFill><a:effectLst/></p:bgPr>').replace(/<a:schemeClr val="(\w+)"\/>/, '<a:schemeClr val="$1"></a:schemeClr>');
      if (background) { xml = xml.replace(/<p:cSld\b[^>]*>/, open => `${open}${background}`); entries[path] = encoder.encode(xml); }
    }
    flat(path, map);
    for (const part of targets(path).filter(name => /^ppt\/(?:charts\/chart|diagrams\/)/.test(name) && entries[name])) {
      flat(part, map);
      for (const style of targets(part).concat([...(read(part.replace(/([^/]+)$/, '_rels/$1.rels')) ?? '').matchAll(/Target="((?:style|colors)\d+\.xml)"/g)].map(match => `ppt/charts/${match[1]}`))) if (/style\d+\.xml$/.test(style) && entries[style]) flat(style, map);
    }
  }
  if (masters && entries['ppt/tableStyles.xml']) flat('ppt/tableStyles.xml', master);
  if (masters) for (const path of Object.keys(entries).filter(name => /^ppt\/slide(?:Master|Layout)s\/slide(?:Master|Layout)\d+\.xml$/.test(name))) flat(path, {...master, ...clrMapOf(read(path))});
  if (literalChartexText) {
    const SLOTS = {bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2'};
    for (const path of Object.keys(entries).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name))) {
      const map = {...SLOTS, ...master, ...clrMapOf(read(path))};
      for (const part of targets(path).filter(name => /chartEx\d+\.xml$/.test(name))) {
        const styles = [...(read(part.replace(/([^/]+)$/, '_rels/$1.rels')) ?? '').matchAll(/Target="(style\d+\.xml)"/g)].map(match => `ppt/charts/${match[1]}`);
        for (const name of [part, ...styles]) entries[name] = encoder.encode(read(name)
          .replace(/<cx:txPr>[\s\S]*?<\/cx:txPr>|<cx:rich>[\s\S]*?<\/cx:rich>|<cs:fontRef\b[\s\S]*?<\/cs:fontRef>|<cs:defRPr\b[\s\S]*?<\/cs:defRPr>/g, text => text.replace(/<a:schemeClr val="\w+"\s*(?:\/>|>[\s\S]*?<\/a:schemeClr>)/g, color => `<a:srgbClr val="${colorsInXml(color, theme, map)[0].hex}"/>`))
          .replace(/<a:schemeClr val="(bg1|tx1|bg2|tx2)"/g, (_, role) => `<a:schemeClr val="${map[role]}"`));
      }
    }
  }
  return entries;
}
