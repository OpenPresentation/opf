import assert from 'node:assert/strict';
import test from 'node:test';
import {composeSlide, fitRichText, fitText} from '../dist/composition.js';

// #1315: display text in Chinese or Japanese, written without spaces, is balanced as a heading of words is: the same number of lines, of
// even length, broken between phrases where that costs little, and never a character or two alone on the last line.
const measure = (text, size) => [...text].reduce((sum, character) => sum + (character.codePointAt(0) < 0x100 ? .5 : 1), 0) * size;
const lines = (text, characters, balance = true) => fitText(text, {x: 0, y: 0, width: characters * 40, height: 2000}, 40, 40, measure, undefined, balance).lines.map(line => line.trim());

test('a line breaks between phrases, not in a word, and no stub is left', () => {
  assert.deepEqual(lines('新しい価格プランで解約率が大きく下がりました', 21, false), ['新しい価格プランで解約率が大きく下がりまし', 'た'], 'the greedy wrap');
  assert.deepEqual(lines('新しい価格プランで解約率が大きく下がりました', 21), ['新しい価格プランで', '解約率が大きく下がりました']);
  assert.deepEqual(lines('顧客オンボーディングのプロセスを三つのステップに簡素化した', 21), ['顧客オンボーディングのプロセスを', '三つのステップに簡素化した'], 'a Katakana word stays whole');
  assert.deepEqual(lines('我们在第三季度将客户流失率降低了百分之十二，超出了年初的目标', 20), ['我们在第三季度将客户流失率降低了', '百分之十二，超出了年初的目标']);
  assert.deepEqual(lines('2024年の売上は前年比で26%増の3億円に達し、過去最高を更新しました', 20), ['2024年の売上は前年比で26%増の', '3億円に達し、過去最高を更新しました'], 'a figure keeps its unit');
});

test('the text, the number of lines and the box are kept at every width', () => {
  const texts = ['固定した背景の色は、テーマの色を変えても、元の色のまま残ります。', 'OPF は JSON 形式で保存されるので、エージェントも人も編集できる', '「はい」と答えた人は（全体の）3割でした。ちょっと少ないですか？', '北京、上海、广州和深圳的用户增长最快'.repeat(4)];
  for (const text of texts) for (let width = 6; width <= 40; width++) {
    const greedy = lines(text, width, false), balanced = lines(text, width);
    assert.equal(balanced.length, greedy.length, `${width}: ${balanced.join('|')}`);
    assert.equal(balanced.join('').replaceAll(' ', ''), text.replaceAll(' ', ''));
    for (const line of balanced) {
      assert.ok(measure(line, 40) <= width * 40 + .01, `${width}: ${line}`);
      assert.doesNotMatch(line, /^[、。，）」？ー]/u, `${width}: ${balanced.join('|')}`);
    }
  }
});

test('runs of rich text break at the same places, and text without Chinese or Japanese is as before', () => {
  const runs = [{text: '新しい価格プランで解'}, {text: '約率が大きく', bold: true}, {text: '下がりました'}];
  const rich = fitRichText(runs, {x: 0, y: 0, width: 840, height: 800}, 40, 40, {balance: true, style: {fontFamily: 'Noto Sans JP', fontWeight: 400, italic: false}});
  assert.deepEqual(rich.lines, ['新しい価格プランで', '解約率が大きく下がりました']);
  assert.deepEqual(lines('고객 이탈률을 크게 낮추고 목표를 넘었습니다', 14, false).length, lines('고객 이탈률을 크게 낮추고 목표를 넘었습니다', 14).length);
  assert.deepEqual(lines('Solid backgrounds use fixed hex colors.', 14), ['Solid backgrounds', 'use fixed hex colors.']);
});

test('a slide title and a message are balanced', () => {
  const title = '新しい価格プランで解約率が大きく下がりましたので報告します';
  const item = composeSlide({title, items: ['一つ']}).items.find(entry => entry.path.endsWith('title'));
  assert.ok(item.text.lines.length > 1);
  assert.ok([...item.text.lines.at(-1)].length > 3, item.text.lines.join('|'));
});
