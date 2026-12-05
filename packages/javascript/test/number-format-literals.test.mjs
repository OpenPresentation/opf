// FR-20 (E5): quoted text and backslash escapes in a number format are literal text, read as Excel reads them: the quotes and the
// backslash are not printed, a quoted or escaped '%' does not scale, and the export writes the same text into the Excel code.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { formatDataNumber, fromExcelNumberFormat, numberFormatError, toExcelNumberFormat } from "../dist/index.js";

describe("number format literals print without their quotes or backslash", () => {
  test("a quoted suffix and an escaped suffix", () => {
    assert.equal(formatDataNumber(12, '$#,##0"m"'), "$12m");
    assert.equal(formatDataNumber(1234, '$#,##0"m"'), "$1,234m");
    assert.equal(formatDataNumber(12, "0\\k"), "12k");
    assert.equal(formatDataNumber(12.5, '0.0" kg/day"'), "12.5 kg/day");
  });
  test("a quoted prefix may hold placeholder characters", () => {
    assert.equal(formatDataNumber(5, '"No. "0'), "No. 5");
    assert.equal(formatDataNumber(7, '"#"0'), "#7");
    assert.equal(formatDataNumber(7, "\\#0"), "#7");
  });
  test("a quoted or escaped percent sign prints and does not scale; a bare one scales", () => {
    assert.equal(formatDataNumber(12, '0"%"'), "12%");
    assert.equal(formatDataNumber(12, "0\\%"), "12%");
    assert.equal(formatDataNumber(0.12, "0%"), "12%");
  });
  test("a quoted ';' does not start a section", () => {
    assert.equal(formatDataNumber(5, '0" a;b"'), "5 a;b");
    assert.equal(formatDataNumber(-5, '0" up";0" down"'), "5 down");
  });
  test("an escaped quote prints a quote", () => {
    assert.equal(formatDataNumber(5, '0\\"'), '5"');
  });
  test("formats without quotes or backslashes print as before", () => {
    assert.equal(formatDataNumber(1234.5, "#,##0.0M"), "1,234.5M");
    assert.equal(formatDataNumber(3, "#,##0 units"), "3 units");
    assert.equal(formatDataNumber(-0.05, "+0%;-0%"), "-5%");
  });
  test("an unclosed quote or a trailing backslash is an invalid format", () => {
    assert.match(numberFormatError('0"m') ?? "", /quote that is not closed/);
    assert.match(numberFormatError("0\\") ?? "", /backslash/);
    assert.equal(numberFormatError('$#,##0"m"'), undefined);
    assert.equal(numberFormatError("0\\k"), undefined);
    assert.equal(formatDataNumber(5, '0"m'), "5");
  });
});

describe("the export writes the same literal text into the Excel code", () => {
  test("quoted and escaped text stays quoted", () => {
    assert.equal(toExcelNumberFormat('$#,##0"m"'), '$#,##0"m"');
    assert.equal(toExcelNumberFormat("0\\k"), '0"k"');
    assert.equal(toExcelNumberFormat('"No. "0'), '"No. "0');
    assert.equal(toExcelNumberFormat('0"%"'), '0"%"');
    assert.equal(toExcelNumberFormat('0\\"'), '0\\"');
    assert.equal(toExcelNumberFormat('0" a;b"'), '0" a;b"');
    assert.equal(toExcelNumberFormat('0"m'), "General");
  });
  test("formats without quotes export as before", () => {
    assert.equal(toExcelNumberFormat("#,##0.0M"), '#,##0.0"M"');
    assert.equal(toExcelNumberFormat("0%"), "0%");
    assert.equal(toExcelNumberFormat("$#,##0"), "$#,##0");
  });
  test("import reads Excel literals back into a format that prints the same text", () => {
    assert.equal(fromExcelNumberFormat('0" items"'), "0 items");
    assert.equal(fromExcelNumberFormat('"No. "0'), "No\\. 0");
    assert.equal(formatDataNumber(5, fromExcelNumberFormat('"No. "0')), "No. 5");
    assert.equal(fromExcelNumberFormat('0\\"'), '0\\"');
    for (const format of ['$#,##0"m"', "0\\k", '"No. "0', '0.0" kg/day"', "#,##0.0M"]) {
      const back = fromExcelNumberFormat(toExcelNumberFormat(format));
      assert.ok(back, `${format} reads back`);
      for (const value of [0, 5, 1234.56]) assert.equal(formatDataNumber(value, back), formatDataNumber(value, format), `${format} at ${value}`);
    }
  });
});
