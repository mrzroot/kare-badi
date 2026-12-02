'use strict';

const months = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const deadlineCue = /(?:مهلت|آخرین فرصت|آخرین مهلت|حداکثر|تا پایان|لغایت|(?:^| )تا(?: |$))/u;
const appointmentCue = /(?:زمان (?:مراجعه|نوبت|حضور|جلسه|برگزاری|برنامه|رویداد)|^زمان\s*[:：]|موعد مراجعه|تاریخ نوبت|نوبت شما)/u;
const historicalCue = /(?:تاریخ (?:صدور|انتشار|ثبت پیام|ایجاد)|به تاریخ|تاریخ پیام)/u;
const actionCue = /(?:^اقدام\s*[:：]|^کار\s*[:：]|(?:لطفا|خواهشمند است).*?(?:کنید|دهید|حاضر شوید|برسانید|فرمایید)|(?:مراجعه|ارسال|تکمیل|تحویل|پرداخت|ثبت نام|بارگذاری|تایید|دریافت)\s+(?:کنید|فرمایید|دهید))/u;
const suppliesCue = /^(?:مدارک(?: لازم| مورد نیاز)?|همراه داشته باشید|لوازم مورد نیاز|موارد لازم)\s*[:：]?\s*/u;
const placeCue = /^(?:نشانی|آدرس|مکان(?: برگزاری)?|محل(?: مراجعه| برگزاری| تحویل)?)\s*[:：]\s*/u;
const solarFormatter = new Intl.DateTimeFormat('en-u-ca-persian', {
  year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC', numberingSystem: 'latn'
});
const tehranClock = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Tehran', timeZoneName: 'longOffset' });

function normalize(text) {
  return text.normalize('NFKC')
    .replace(/[۰-۹٠-٩]/gu, digit => String(digit.codePointAt(0) % 16))
    .replace(/ي|ى/gu, 'ی').replace(/ك/gu, 'ک')
    .replace(/[\u064b-\u065f\u0670\u200f\u200e]/gu, '')
    .replace(/\u200c/gu, ' ').replace(/[ \t]+/gu, ' ').trim();
}

function persianDigits(text) {
  return String(text).replace(/\d/gu, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
}

function toGregorian(date) {
  if (!date?.year || date.year < 1250 || date.year > 1550) return null;
  const start = Date.UTC(date.year + 621, 2, 19);
  const offset = date.month <= 6 ? (date.month - 1) * 31 : 186 + (date.month - 7) * 30;
  for (let delta = 0; delta < 5; delta++) {
    const candidate = new Date(start + (offset + date.day - 1 + delta) * 86400000);
    const solar = solarFormatter.formatToParts(candidate);
    if (['year', 'month', 'day'].every(key => Number(solar.find(part => part.type === key)?.value) === date[key])) {
      return candidate.toISOString().slice(0, 10);
    }
  }
  return null;
}

const weekdays = ['یک‌شنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'];
const weekdayInParentheses = /^\s*\(\s*(یک ?شنبه|دو ?شنبه|سه ?شنبه|چهار ?شنبه|پنج ?شنبه|جمعه|شنبه)\s*\)/u;
const weekdayAtEnd = /(?:^|[^\p{L}])(یک ?شنبه|دو ?شنبه|سه ?شنبه|چهار ?شنبه|پنج ?شنبه|جمعه|شنبه)\s*[,،]?\s*$/u;

function weekdayCheck(date) {
  const iso = toGregorian(date);
  if (!iso) return null;
  const expected = new Date(iso + 'T00:00:00Z').getUTCDay();
  const actual = [...new Set((date.evidence || []).flatMap(item => item.weekdays || []))];
  return { expected: weekdays[expected], stated: actual.map(i => weekdays[i]), mismatch: actual.some(i => i !== expected) };
}

function findDates(text) {
  const dates = [];
  const add = (year, month, day, index, raw) => {
    year = year ? Number(year) : null;
    month = Number(month);
    day = Number(day);
    const date = { year, month, day, index, raw };
    const maxDay = month <= 6 ? 31 : 30;
    if (month > 0 && month <= 12 && day > 0 && day <= maxDay && (!year || toGregorian(date))) dates.push(date);
  };
  const numeric = /(?<!\d)(1[2345]\d{2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})(?!\d)/gu;
  for (const item of text.matchAll(numeric)) add(item[1], item[2], item[3], item.index, item[0]);
  const words = new RegExp('(?<!\\d)(\\d{1,2})\\s*(' + months.join('|') + ')(?!\\p{L})(?:\\s*(?:ماه\\s*)?(?:سال\\s+)?(1[2345]\\d{2})(?!\\d))?', 'gu');
  for (const item of text.matchAll(words)) add(item[3], months.indexOf(item[2]) + 1, item[1], item.index, item[0]);
  return dates.sort((a, b) => a.index - b.index);
}

function parseNotice(input) {
  const lines = String(input).split(/[\r\n؛]+|[.!؟](?=\s|$)/u).map(x => x.trim()).filter(Boolean).slice(0, 180);
  const picks = [];
  let action = null;
  let supplies = null;
  let location = null;

  for (let i = 0; i < lines.length; i++) {
    const source = lines[i];
    const text = normalize(source);
    if (!action && actionCue.test(text)) {
      action = { value: source.replace(/^(?:اقدام|کار)\s*[:：]\s*/u, ''), source, line: i };
    }
    if (!supplies && suppliesCue.test(text) && text.replace(suppliesCue, '').trim()) {
      supplies = { value: source, source, line: i };
    }
    if (!location && placeCue.test(text)) {
      const address = source.slice(source.search(/[:：]/u) + 1).trim();
      if (address) location = { value: source, address, source, line: i };
    }

    const dates = findDates(text);
    for (const date of dates) {
      const previousDate = dates.filter(item => item.index < date.index).at(-1);
      const from = previousDate ? previousDate.index + previousDate.raw.length : 0;
      const preceding = text.slice(from, date.index);
      const before = i > 0 ? normalize(lines[i - 1]) : '';
      const prefix = preceding.trim();
      const bareWeekday = weekdayAtEnd.test(prefix) && prefix.replace(weekdayAtEnd, '').replace(/^روز\s*$/u, '').trim() === '';
      const cue = !prefix || bareWeekday ? before : prefix;
      const hasDeadline = deadlineCue.test(cue);
      const hasAppointment = appointmentCue.test(cue);
      if (historicalCue.test(cue) && !hasDeadline && !hasAppointment) continue;
      if (!hasDeadline && !hasAppointment) continue;
      const after = text.slice(date.index + date.raw.length, dates.find(item => item.index > date.index)?.index);
      const clock = after.match(/ساعت\s*(\d{1,2})(?:\s*[:٫]\s*(\d{2}))?(?!\s*[:٫]|\d)(?:\s*(?:تا|–|—|-)\s*(?:ساعت\s*)?(\d{1,2})(?:\s*[:٫]\s*(\d{2}))?(?!\s*[:٫]|\d))?/u);
      const parseTime = (hour, minute) => hour !== undefined && Number(hour) <= 23 && Number(minute || 0) <= 59
        ? [Number(hour), Number(minute || 0)] : null;
      const time = clock && parseTime(clock[1], clock[2]);
      const end = clock && parseTime(clock[3], clock[4]);
      const endTime = time && end && end[0] * 60 + end[1] > time[0] * 60 + time[1] ? end : null;
      const stated = [preceding.match(weekdayAtEnd)?.[1], after.match(weekdayInParentheses)?.[1]].filter(Boolean);
      const statedWeekdays = stated.map(label => weekdays.findIndex(day => day.replace(/\u200c/gu, '') === label.replace(/ /gu, '')));
      picks.push({ ...date, source, line: i, time, endTime, weekdays: statedWeekdays, kind: hasDeadline ? 'deadline' : 'appointment' });
    }
  }
  const groups = new Map();
  for (const date of picks) {
    const key = [date.year, date.month, date.day].join('/');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(date);
  }
  const candidates = [];
  for (const records of groups.values()) {
    const timed = new Map();
    for (const record of records) {
      if (!record.time) continue;
      const key = record.time.join(':');
      if (!timed.has(key)) timed.set(key, []);
      timed.get(key).push(record);
    }
    const add = date => candidates.push({
      ...date, evidence: records.map(({ source, line, weekdays }) => ({ source, line, weekdays }))
    });
    if (!timed.size) add(records[0]);
    for (const sameStart of timed.values()) {
      const explicitEnds = new Map(sameStart.filter(record => record.endTime).map(record => [record.endTime.join(':'), record]));
      if (explicitEnds.size > 0) explicitEnds.forEach(add);
      else add(sameStart[0]);
    }
  }
  return {
    lines, action, supplies, location, candidates,
    date: candidates.length === 1 ? candidates[0] : null,
    status: candidates.length === 1 ? 'found' : candidates.length > 1 ? 'ambiguous' : 'missing'
  };
}

function makeCalendar(date, headline, notes, alert = 'none', { allowWeekdayMismatch = false, location = '' } = {}) {
  const iso = toGregorian(date);
  if (!iso) throw new Error('Complete Jalali date required');
  if (weekdayCheck(date).mismatch && !allowWeekdayMismatch) throw new Error('Weekday mismatch requires confirmation');
  const escape = value => String(value).replace(/\\/gu, '\\\\').replace(/[,;]/gu, '\\$&').replace(/\r\n|\r|\n/gu, '\\n');
  const compact = iso.replace(/-/gu, '');
  const timestamp = new Date().toISOString().replace(/[-:]|\.\d{3}/gu, '');
  const utcTime = time => {
    const clock = time.map(number => String(number).padStart(2, '0')).join(':');
    const wallTime = new Date(iso + 'T' + clock + ':00Z');
    const offset = tehranClock.formatToParts(wallTime).find(part => part.type === 'timeZoneName')?.value;
    const instant = new Date(iso + 'T' + clock + ':00' + (offset === 'GMT' ? 'Z' : offset?.slice(3)));
    return instant.toISOString().replace(/[-:]|\.\d{3}/gu, '');
  };
  const start = date.time ? 'DTSTART:' + utcTime(date.time) : 'DTSTART;VALUE=DATE:' + compact;
  const end = date.endTime ? ['DTEND:' + utcTime(date.endTime)] : [];
  const venue = typeof location === 'string' && location.trim() ? ['LOCATION:' + escape(location.trim())] : [];
  const alarm = alert === 'day' ? ['BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + escape(headline), 'END:VALARM'] : [];
  const properties = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kare Badi//Persian Notice//FA', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:' + timestamp + '-' + Math.random().toString(36).slice(2) + '@kare-badi.local', 'DTSTAMP:' + timestamp,
    start, ...end, 'SUMMARY:' + escape(headline), 'DESCRIPTION:' + escape(notes), ...venue, ...alarm, 'END:VEVENT', 'END:VCALENDAR'
  ];
  const encoder = new TextEncoder();
  return properties.map(property => {
    const pieces = [];
    let part = '';
    let bytes = 0;
    for (const character of property) {
      const count = encoder.encode(character).length;
      if (bytes + count > 75) {
        pieces.push(part);
        part = ' ';
        bytes = 1;
      }
      part += character;
      bytes += count;
    }
    pieces.push(part);
    return pieces.join('\r\n');
  }).join('\r\n') + '\r\n';
}

const KareBadi = { months, normalize, persianDigits, findDates, parseNotice, toGregorian, weekdayCheck, makeCalendar };
if (typeof module !== 'undefined' && module.exports) module.exports = KareBadi;
else globalThis.KareBadi = KareBadi;
