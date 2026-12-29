# Dependency notes

## officeParser (`fromOdp`)

`src/read.js` is adapted from [officeParser](https://github.com/harshankur/officeParser) 8.9.0 (commit [`3c536376`](https://github.com/harshankur/officeParser/commit/3c536376ca7f32a458b5644608dda0b80b3bfd47), MIT). It is not vendored: the parts `fromOdp` needs were rewritten as plain JavaScript on `Uint8Array` with the package's own ZIP reader (`src/input-safety.js`) and `@rgrove/parse-xml` (already a dependency), so officeParser, `@xmldom/xmldom` and Node's `Buffer` are not dependencies. Taken over: the style lookup through parent styles and the run formatting of `style:text-properties` (`OpenOfficeParser.ts`), lengths in points (`officeGenUtils.ts`), a shape's box, rotation, fill, line and preset (`placeOdpShape`, `shapeNames.ts`), the slide background, hidden slides and notes without the notes page's slide number, and the embedded chart's data table, title and type (`chartUtils.ts`). officeParser was chosen after a comparison of the MIT readers on 181 `.odp` files (99% of the words read, fonts and chart data kept); `@office-open/odp` rejected most LibreOffice files and `odf.js` read about two thirds of the words. Its license:

```text
MIT License

Copyright (c) 2019 Harsh Ankur

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
