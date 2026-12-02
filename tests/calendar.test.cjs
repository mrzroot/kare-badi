'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseNotice, weekdayCheck, makeCalendar } = require('../docs/core.js');
const { evaluate } = require('../benchmark/evaluate.cjs');

test('accepts a matching Persian weekday in spaced, joined and half-spaced forms', () => {
  for (const weekday of ['سه‌شنبه', 'سه شنبه', 'سهشنبه']) {
    const d = parseNotice('مهلت: ' + weekday + ' ۱۰ آذر ۱۴۰۵').date;
    assert.deepEqual(weekdayCheck(d), { expected: 'سه‌شنبه', stated: ['سه‌شنبه'], mismatch: false });
    assert.match(makeCalendar(d, 'نمونه', ''), /DTSTART;VALUE=DATE:20261201/);
  }
  const trailing = parseNotice('مهلت: ۱۰ آذر ۱۴۰۵ (چهارشنبه)').date;
  assert.equal(weekdayCheck(trailing).mismatch, true);
  const split = parseNotice('مهلت:\nروز سه‌شنبه ۱۰ آذر ۱۴۰۵').date;
  assert.equal(weekdayCheck(split).mismatch, false);
  assert.deepEqual(weekdayCheck(split).stated, ['سه‌شنبه']);
});

test('rejects weekday mismatches unless the numeric date is deliberately chosen', () => {
  for (const [text, expected, iso] of [
    ['مهلت: چهارشنبه ۱۰ آذر ۱۴۰۵', 'سه‌شنبه', '20261201'],
    ['مهلت: سه‌شنبه ۱۶ آذر ۱۴۰۵', 'دوشنبه', '20261207']
  ]) {
    const date = parseNotice(text).date;
    assert.equal(weekdayCheck(date).expected, expected);
    assert.equal(weekdayCheck(date).mismatch, true);
    assert.throws(() => makeCalendar(date, 'نمونه', ''), /Weekday mismatch/);
    assert.ok(makeCalendar(date, 'نمونه', '', 'none', { allowWeekdayMismatch: true }).includes('DTSTART;VALUE=DATE:' + iso));
  }
});

test('duplicate evidence is retained in both line orders, even with one timed occurrence', () => {
  const sources = ['زمان رویداد: سه‌شنبه ۱۰ آذر ۱۴۰۵، ساعت ۱۱:۳۰', 'زمان: چهارشنبه ۱۰ آذر ۱۴۰۵'];
  for (const lines of [sources, [...sources].reverse()]) {
    const result = parseNotice(lines.join('\n'));
    assert.equal(result.status, 'found');
    assert.deepEqual(result.date.evidence.map(x => x.source), lines);
    assert.equal(weekdayCheck(result.date).mismatch, true);
    assert.deepEqual(result.date.time, [11, 30]);
  }
});

test('the user-supplied year determines the weekday without silently moving the date', () => {
  const date = parseNotice('مهلت: چهارشنبه ۱۰ آذر').date;
  assert.equal(weekdayCheck(date), null);
  assert.equal(weekdayCheck({ ...date, year: 1405 }).mismatch, true);
  assert.doesNotThrow(() => makeCalendar({ ...date, year: 1406 }, 'نمونه', ''));
});

test('absent weekday still exports, distinct dates or explicit times remain ambiguous', () => {
  const noWeekday = parseNotice('مهلت: ۱۰ آذر ۱۴۰۵').date;
  assert.equal(weekdayCheck(noWeekday).mismatch, false);
  assert.doesNotThrow(() => makeCalendar(noWeekday, 'نمونه', ''));
  assert.equal(parseNotice('مهلت: ۱۰ آذر ۱۴۰۵\nمهلت: ۱۲ آذر ۱۴۰۵').status, 'ambiguous');
  assert.equal(parseNotice('زمان: ۱۰ آذر ۱۴۰۵، ساعت ۱۰:۰۰\nزمان: ۱۰ آذر ۱۴۰۵، ساعت ۱۱:۰۰').status, 'ambiguous');
  assert.equal(parseNotice('زمان: ۱۰ آذر ۱۴۰۵، ساعت ۱۰ تا ۱۱\nزمان: ۱۰ آذر ۱۴۰۵، ساعت ۱۰ تا ۱۲').status, 'ambiguous');
});

test('reads labelled Persian notice date/location and emits verified Iran-local event times', () => {
  const result = parseNotice('زمان: سه‌شنبه ۱۰ آذر ۱۴۰۵، ساعت ۱۱:۳۰ تا ۱۴\nمکان: تالار نمونه');
  assert.equal(result.date.kind, 'appointment');
  assert.deepEqual(result.date.time, [11, 30]);
  assert.deepEqual(result.date.endTime, [14, 0]);
  assert.equal(result.location.value, 'مکان: تالار نمونه');
  assert.equal(result.location.address, 'تالار نمونه');
  const file = makeCalendar(result.date, 'رویداد آزمایشی', '');
  assert.match(file, /DTSTART:20261201T080000Z/);
  assert.match(file, /DTEND:20261201T103000Z/);
  assert.equal(parseNotice('تاریخ انتشار: چهارشنبه ۱۰ آذر ۱۴۰۵').status, 'missing');
});

test('preserves date/status/action in all 500 established synthetic cases', () => {
  const report = evaluate(require('../docs/core.js'));
  assert.deepEqual([report.exactDates, report.exactStatus, report.exactActions, report.unsafeDateClaims], [500, 500, 500, 0]);
});

test('exports structured and escaped location without the field label', () => {
  const result = parseNotice('زمان: ۱۰ آذر ۱۴۰۵\nمکان برگزاری： تالار نمونه, طبقهٔ ۲; درِ جنوبی');
  assert.equal(result.location.value, 'مکان برگزاری： تالار نمونه, طبقهٔ ۲; درِ جنوبی');
  assert.equal(result.location.address, 'تالار نمونه, طبقهٔ ۲; درِ جنوبی');
  const file = makeCalendar(result.date, 'نمونه', '', 'none', { location: result.location.address });
  const unfolded = file.replace(/\r\n /gu, '');
  assert.ok(unfolded.includes('LOCATION:تالار نمونه\\, طبقهٔ ۲\\; درِ جنوبی\r\n'));
  assert.ok(!file.includes('LOCATION:مکان'));
  assert.doesNotMatch(makeCalendar(result.date, 'نمونه', ''), /(?:^|\r\n)LOCATION:/);
  assert.doesNotMatch(makeCalendar(result.date, 'نمونه', '', 'none', { location: '   ' }), /(?:^|\r\n)LOCATION:/);
});
