'use strict';

const actions = [
  'مدارک ثبت نام را تحویل دهید', 'فرم درخواست را تکمیل کنید', 'تصویر کارت را بارگذاری کنید',
  'برای دریافت بسته مراجعه کنید', 'حضور خود را تایید کنید', 'فایل تمرین را ارسال کنید',
  'برای جلسه حاضر شوید', 'هزینه تمدید را پرداخت کنید', 'نشانی را تایید کنید', 'برگه را تحویل دهید'
];
const organizations = ['آموزشگاه نمونه', 'مرکز خدمات نمونه', 'دفتر محله', 'انجمن کتاب‌خوانی', 'دانشگاه نمونه'];
const pad = value => String(value).padStart(2, '0');
const key = date => date ? [date.year || '', pad(date.month), pad(date.day)].join('/') : null;

function makeExamples(engine) {
  const { months } = engine;
  const format = (value, index) => index % 3 === 0 ? engine.persianDigits(value)
    : index % 3 === 1 ? value.replace(/\d/gu, digit => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]) : value;

  const examples = [];
  const add = (name, text, date, action, status = date ? 'found' : 'missing') => {
    examples.push({ id: name + '-' + examples.length, name, text, date, action, status });
  };

  for (let i = 0; i < 50; i++) {
    const day = i % 25 + 2;
    const month = Math.floor(i / 7) + 1;
    const year = 1404 + i % 3;
    const action = actions[i % actions.length];
    const nextAction = actions[(i + 3) % actions.length];
    const dateKey = key({ year, month, day });
    const numeric = format(dateKey, i);
    const named = format(day + ' ' + months[month - 1] + ' ' + year, i);
    const unknownYear = format(day + ' ' + months[month - 1], i);
    const old = format((year - 1) + '/12/20', i);

    add('explicit-deadline', 'پیام ' + organizations[i % organizations.length] + '\nاقدام: ' + action + '\nمهلت: ' + numeric, dateKey, action);
    add('named-month', 'مهلت تحویل تا ' + named + ' است.\nکار: ' + action, dateKey, action);
    add('issue-and-deadline', 'تاریخ صدور: ' + old + '؛ اقدام: ' + action + '؛ آخرین فرصت: ' + numeric, dateKey, action);
    add('year-missing', 'اقدام: ' + action + '\nمهلت: ' + unknownYear, key({ month, day }), action);
    add('appointment', 'اقدام: ' + action + '\nزمان مراجعه: ' + named + ' ساعت ۱۴:۳۰\nمحل مراجعه: اتاق ۵', dateKey, action);
    add('no-deadline', 'تاریخ انتشار: ' + old + '\nاقدام: ' + action + '\nزمان را جداگانه اعلام می‌کنیم.', null, action);
    add('relative-date', 'کار: ' + action + '\nآخرین فرصت: فردا ساعت ۱۱\nشمارهٔ برگه: ' + (200 + i), null, action);
    add('conflicting-dates', 'کار: ' + action + '\nمهلت اول: ' + old + '\nمهلت دوم: ' + numeric, null, action, 'ambiguous');
    add('invalid-date', 'کار: ' + action + '\nمهلت: ' + format(year + '/13/' + pad(day), i), null, action);
    add('multiline', 'اقدام: ' + nextAction + '\nمدارک لازم: کارت شناسایی\nمهلت\n' + numeric, dateKey, nextAction);
  }
  return examples;
}

function evaluate(engine) {
  const cases = makeExamples(engine);
  const counts = new Map();
  let baselineDates = 0;
  let exactDates = 0;
  let exactStatus = 0;
  let exactActions = 0;
  let unsafeDateClaims = 0;
  const examples = [];
  for (const entry of cases) {
    const baseline = engine.findDates(engine.normalize(entry.text))[0];
    const result = engine.parseNotice(entry.text);
    const matches = key(result.date) === entry.date;
    const status = result.status === entry.status;
    const action = result.action?.value === entry.action;
    const score = counts.get(entry.name) || { total: 0, datesCorrect: 0, statusCorrect: 0, actionCorrect: 0 };
    score.total++;
    score.datesCorrect += Number(matches);
    score.statusCorrect += Number(status);
    score.actionCorrect += Number(action);
    counts.set(entry.name, score);
    baselineDates += Number(key(baseline) === entry.date);
    exactDates += Number(matches);
    exactStatus += Number(status);
    exactActions += Number(action);
    unsafeDateClaims += Number(!entry.date && !!result.date);
    if (!(matches && status && action) && examples.length < 8) examples.push({
      id: entry.id, expectedDate: entry.date, actualDate: key(result.date),
      expectedStatus: entry.status, actualStatus: result.status, expectedAction: entry.action, actualAction: result.action?.value
    });
  }
  return { samples: cases.length, baselineDates, exactDates, exactStatus, exactActions, unsafeDateClaims, groups: Object.fromEntries(counts), examples };
}

if (require.main === module) {
  const report = evaluate(require('../docs/core.js'));
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}

module.exports = { evaluate, makeExamples };
