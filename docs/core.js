'use strict';

const months = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const deadlineCue = /(?:مهلت|آخرین فرصت|آخرین مهلت|حداکثر|تا پایان|لغایت|(?:^| )تا(?: |$))/u;
const appointmentCue = /(?:زمان (?:مراجعه|نوبت|حضور|جلسه)|موعد مراجعه|تاریخ نوبت|نوبت شما)/u;
const historicalCue = /(?:تاریخ (?:صدور|انتشار|ثبت پیام|ایجاد)|به تاریخ|تاریخ پیام)/u;
const actionCue = /(?:^اقدام\s*[:：]|^کار\s*[:：]|(?:لطفا|خواهشمند است).*?(?:کنید|دهید|حاضر شوید|برسانید|فرمایید)|(?:مراجعه|ارسال|تکمیل|تحویل|پرداخت|ثبت نام|بارگذاری|تایید|دریافت)\s+(?:کنید|فرمایید|دهید))/u;
const suppliesCue = /^(?:مدارک(?: لازم| مورد نیاز)?|همراه داشته باشید|لوازم مورد نیاز|موارد لازم)\s*[:：]?\s*/u;
const placeCue = /^(?:نشانی|آدرس|محل(?: مراجعه| برگزاری| تحویل)?)\s*[:：]\s*/u;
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
    if (!location && placeCue.test(text)) location = { value: source, source, line: i };

    const dates = findDates(text);
    for (const date of dates) {
      const previousDate = dates.filter(item => item.index < date.index).at(-1);
      const from = previousDate ? previousDate.index + previousDate.raw.length : 0;
      const preceding = text.slice(from, date.index);
      const before = i > 0 ? normalize(lines[i - 1]) : '';
      const cue = preceding.trim() || before;
      const hasDeadline = deadlineCue.test(cue);
      const hasAppointment = appointmentCue.test(cue);
      if (historicalCue.test(cue) && !hasDeadline && !hasAppointment) continue;
      if (!hasDeadline && !hasAppointment) continue;
      const after = text.slice(date.index + date.raw.length, dates.find(item => item.index > date.index)?.index);
      const clock = after.match(/(?:ساعت)\s*(\d{1,2})(?:\s*[:٫]\s*(\d{2}))?(?!\d)/u);
      const time = clock && Number(clock[1]) <= 23 && Number(clock[2] || 0) <= 59
        ? [Number(clock[1]), Number(clock[2] || 0)] : null;
      picks.push({ ...date, source, line: i, time, kind: hasDeadline ? 'deadline' : 'appointment' });
    }
  }
  const candidates = [...new Map(picks.map(date => [
    [date.year, date.month, date.day, date.time?.join(':')].join('/'), date
  ])).values()];
  return {
    lines, action, supplies, location, candidates,
    date: candidates.length === 1 ? candidates[0] : null,
    status: candidates.length === 1 ? 'found' : candidates.length > 1 ? 'ambiguous' : 'missing'
  };
}

function makeCalendar(date, headline, notes, alert = 'none') {
  const iso = toGregorian(date);
  if (!iso) throw new Error('Complete Jalali date required');
  const escape = value => String(value).replace(/\\/gu, '\\\\').replace(/[,;]/gu, '\\$&').replace(/\r?\n/gu, '\\n');
  const compact = iso.replace(/-/gu, '');
  const timestamp = new Date().toISOString().replace(/[-:]|\.\d{3}/gu, '');
  let start = 'DTSTART;VALUE=DATE:' + compact;
  if (date.time) {
    const clock = date.time.map(number => String(number).padStart(2, '0')).join(':');
    const wallTime = new Date(iso + 'T' + clock + ':00Z');
    const offset = tehranClock.formatToParts(wallTime).find(part => part.type === 'timeZoneName')?.value;
    const instant = new Date(iso + 'T' + clock + ':00' + (offset === 'GMT' ? 'Z' : offset?.slice(3)));
    start = 'DTSTART:' + instant.toISOString().replace(/[-:]|\.\d{3}/gu, '');
  }
  const alarm = alert === 'day' ? ['BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + escape(headline), 'END:VALARM'] : [];
  const properties = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kare Badi//Persian Notice//FA', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:' + timestamp + '-' + Math.random().toString(36).slice(2) + '@kare-badi.local', 'DTSTAMP:' + timestamp,
    start, 'SUMMARY:' + escape(headline), 'DESCRIPTION:' + escape(notes), ...alarm, 'END:VEVENT', 'END:VCALENDAR'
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

const KareBadi = { months, normalize, persianDigits, findDates, parseNotice, toGregorian, makeCalendar };
if (typeof module !== 'undefined' && module.exports) module.exports = KareBadi;
else globalThis.KareBadi = KareBadi;
