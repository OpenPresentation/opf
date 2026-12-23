// The package as an export from before opf#1847 wrote it: the chart data records hold no stated colors, data labels or legend, so the
// importer reads what the native chart shows.
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';

export function withoutChartLook(bytes) {
  const files = unzipSync(bytes);
  for (const path of Object.keys(files).filter(name => /^ppt\/tags\/opfData\d+\.xml$/.test(name))) files[path] = strToU8(strFromU8(files[path]).replace(/val="([0-9A-F]+)"/, (_match, hex) => {
    const {options, look, ...record} = JSON.parse(Buffer.from(hex, 'hex').toString());
    return `val="${Buffer.from(JSON.stringify(record)).toString('hex').toUpperCase()}"`;
  }));
  return zipSync(files);
}
