(() => {
  'use strict';

  const { months, parseNotice, persianDigits } = KareBadi;
  const root = document.documentElement;
  const get = id => document.getElementById(id);
  const languageSelect = get('language');
  const themeSelect = get('theme');
  const lines = get('sample-lines');
  const fields = get('sample-fields');
  const sampleButtons = [...document.querySelectorAll('[data-sample]')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const englishMonths = ['Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar', 'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand'];
  const dateTranslations = {
    school: ['Sample school notice', 'Action: hand in the enrollment papers', 'Deadline: 18 Azar 1405', 'Documents: a copy of the birth certificate and two photos', 'Drop-off: school office'],
    visit: ['Sample service center message', 'Please collect your package in person', 'Appointment: 21 Azar 1405 at 10:30', 'Address: sample building, second floor'],
    office: ['Date of issue: 1 Azar 1405', 'Action: fill out the request form', 'Deadline: 25 Azar', 'Documents: completed form and a copy of the card'],
    multiple: ['Sample center notice', 'Action: complete the file and attend the review', 'Submission deadline: 20 Azar 1405', 'Appointment: 23 Azar 1405 at 09:30', 'Location: sample center reception']
  };
  const fa = {
    title: 'کارِ بعدی | از پیام تا یادآور',
    hint: 'یک ردیف از کارت را انتخاب کن تا خط منبع آن مشخص شود.',
    action: 'اقدام', deadline: 'مهلت', appointment: 'زمان نوبت', documents: 'مدارک', address: 'محل مراجعه',
    date: 'تاریخ', unknown: 'در متن نیامده', at: '، ساعت ', sourceLine: 'خط',
    selected: (label, line) => 'منبع «' + label + '» در خط ' + line + ' نشان داده شد.',
    confirm: 'تاریخ کامل است. پیش از ساخت فایل تقویم آن را با پیام تطبیق بده.',
    needsYear: 'سال در متن نیامده است. برای ساخت فایل تقویم، سال شمسی را در ابزار وارد کن.',
    needsChoice: 'دو تاریخ مرتبط پیدا شد. جملهٔ هر تاریخ را ببین و تاریخ درست را در ابزار انتخاب کن.',
    noDate: 'تاریخ صریحی پیدا نشد. برای این پیام هنوز نمی‌شود فایل تقویم ساخت.'
  };
  const en = {
    title: 'Kare Badi | From notice to reminder',
    skip: 'Skip to content', brand: 'Kare Badi', navigation: 'Project introduction',
    navDemo: 'Demo', navHow: 'How it works', navResults: 'Benchmark', navQuestions: 'FAQ',
    language: 'Language', theme: 'Theme', system: 'System', light: 'Light', dark: 'Dark',
    headlineFirst: 'Read the notice.', headlineSecond: 'Find your next step.',
    intro: 'Kare Badi finds actions, deadlines and documents in Persian notices and shows the original line behind each result.',
    openApp: 'Open the Persian app', trySample: 'Try a sample', features: 'App features',
    jalali: 'Jalali dates', noAccount: 'No account', local: 'Runs in the browser',
    deskTitle: 'The notice desk', fictional: 'Fictional notices', pickSample: 'Choose a sample notice',
    school: 'School', visit: 'Appointment', office: 'Year omitted', multiple: 'Two dates',
    sourceTitle: 'Original notice', taskTitle: 'Task card', hint: 'Select a row in the card to highlight its source line.',
    action: 'Action', deadline: 'Deadline', appointment: 'Appointment', documents: 'Documents', address: 'Location',
    date: 'Date', unknown: 'Absent from the notice', at: ' at ', sourceLine: 'Line',
    selected: (label, line) => label + ' comes from line ' + line + ' of the notice.',
    calendarTitle: 'Before exporting a reminder', openSample: 'Open in the Persian app',
    confirm: 'The notice has a complete date. Verify it against the notice before exporting.',
    needsYear: 'The notice gives no year. Enter the Jalali year in the app before exporting.',
    needsChoice: 'Two relevant dates were found. Review the source lines and choose the right date in the app.',
    noDate: 'This notice has no explicit date. A calendar file needs a confirmed date.',
    howTitle: 'From notice to reminder', howLead: 'Use these three steps for school messages, appointments or office notices.',
    stepInput: 'Add text or a photo', stepInputBody: 'Paste the message or choose a photo. The browser reads the photo and shows the recognized text.',
    stepVerify: 'Check the source', stepVerifyBody: 'Select an action, date, document list or location to see the line it came from.',
    stepExport: 'Add a calendar reminder', stepExportBody: 'Confirm the date and export a calendar file. If the notice has several dates, select the one you need.',
    resultTitle: 'How extraction was tested',
    resultBody: 'The test used 500 fictional notices from 10 templates. It checked whether date output matched the expected result, including cases with no date output.',
    benchmarkLimit: 'The benchmark covers text extraction. It did not measure photo OCR on real notices.',
    benchmarkLink: 'View benchmark data', chartLabel: 'Expected date output on 500 fictional notices',
    scoreFull: '500 of 500', baseline: 'First-date baseline', scoreBaseline: '350 of 500',
    chartCaption: 'Matches against expected date output',
    questions: 'Frequently asked questions',
    privacyQuestion: 'Where are photos and text processed?',
    privacyAnswer: 'On your device. Photo reading downloads an OCR library and language data before processing the image in the browser.',
    datesQuestion: 'What if the notice gives several dates?',
    datesAnswer: 'Review the source line for each candidate and select the correct date before creating a reminder.',
    yearQuestion: 'What if the notice omits the year?',
    yearAnswer: 'You can review the month and day. Verify the Jalali year from the notice or the sender and enter it before exporting.',
    formatQuestion: 'Which app can open the reminder?',
    formatAnswer: 'Import the .ics file into your calendar. You can include an alert for the day before.',
    portfolio: 'Portfolio', code: 'Project source'
  };

  const defaultText = new Map([...document.querySelectorAll('[data-text]')].map(element => [element, element.textContent]));
  const defaultLabels = new Map([...document.querySelectorAll('[data-label]')].map(element => [element, element.getAttribute('aria-label')]));
  let sampleKey = 'school';
  let activeRecordKey = null;

  const copy = () => root.lang === 'en' ? en : fa;
  const lineNumber = index => root.lang === 'fa' ? persianDigits(index + 1) : String(index + 1);
  const save = (key, value) => {
    try { localStorage.setItem(key, value); } catch {}
  };

  function formatDate(date) {
    const english = root.lang === 'en';
    const month = (english ? englishMonths : months)[date.month - 1];
    const clock = date.time?.map(part => String(part).padStart(2, '0')).join(':');
    const label = [date.day, month, date.year].filter(Boolean).join(' ') + (clock ? copy().at + clock : '');
    return english ? label : persianDigits(label);
  }

  function showSource(record, control, label, animate) {
    for (const line of lines.children) line.classList.toggle('marked', line.id === 'notice-line-' + record.line);
    for (const button of fields.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button === control));
    if (!animate) return;
    get('demo-hint').textContent = copy().selected(label, lineNumber(record.line));
    const source = lines.children[record.line];
    if (source && !reducedMotion.matches) {
      source.getAnimations().forEach(animation => animation.cancel());
      source.animate([{ boxShadow: 'inset 0 0 0 2px var(--trace)' }, { boxShadow: 'inset 0 0 0 1px var(--trace)' }], { duration: 420 });
    }
  }

  function renderSample(key) {
    const messages = copy();
    const result = parseNotice(KareBadiSamples[key]);
    const records = [
      { key: 'action', label: messages.action, record: result.action, value: result.action?.value },
      ...result.candidates.map((date, index) => ({ key: 'date-' + index, label: messages[date.kind], record: date, value: formatDate(date), date: true })),
      ...(!result.candidates.length ? [{ key: 'date', label: messages.date }] : []),
      { key: 'documents', label: messages.documents, record: result.supplies, value: result.supplies?.value?.replace(/^مدارک(?: لازم| مورد نیاز)?\s*[:：]\s*/u, '') },
      { key: 'address', label: messages.address, record: result.location, value: result.location?.address }
    ];

    lines.replaceChildren();
    fields.replaceChildren();
    result.lines.forEach((source, index) => {
      const row = document.createElement('li');
      row.id = 'notice-line-' + index;
      const number = document.createElement('span');
      number.className = 'line-number';
      number.setAttribute('aria-hidden', 'true');
      number.textContent = lineNumber(index);
      const content = document.createElement('div');
      const original = document.createElement('p');
      original.textContent = source;
      content.append(original);
      if (root.lang === 'en') {
        const gloss = document.createElement('p');
        gloss.className = 'gloss';
        gloss.lang = 'en';
        gloss.dir = 'ltr';
        gloss.textContent = dateTranslations[key][index];
        content.append(gloss);
      }
      row.append(number, content);
      lines.append(row);
    });

    let active = null;
    const initial = records.find(item => item.key === activeRecordKey && item.record)
      || records.find(item => item.record === result.date && item.record) || records.find(item => item.record);

    for (const item of records) {
      const field = document.createElement(item.record ? 'button' : 'div');
      field.className = 'field';
      const heading = document.createElement('span');
      heading.className = 'field-label';
      heading.textContent = item.label;
      const content = document.createElement('strong');
      content.textContent = item.value || messages.unknown;
      if (item.value && !item.date) {
        content.lang = 'fa';
        content.dir = 'rtl';
      }
      field.append(heading, content);
      if (item.record) {
        field.type = 'button';
        field.setAttribute('aria-pressed', 'false');
        field.setAttribute('aria-controls', lines.children[item.record.line].id);
        const reference = document.createElement('span');
        reference.className = 'reference';
        reference.textContent = messages.sourceLine + ' ' + lineNumber(item.record.line);
        field.append(reference);
        field.addEventListener('click', () => {
          activeRecordKey = item.key;
          showSource(item.record, field, item.label, true);
        });
        if (item === initial) active = { item, field };
      } else {
        field.classList.add('unknown');
      }
      fields.append(field);
    }
    if (active) showSource(active.item.record, active.field, active.item.label, false);
    get('demo-hint').textContent = activeRecordKey && active
      ? messages.selected(active.item.label, lineNumber(active.item.record.line))
      : messages.hint;

    const state = result.status === 'ambiguous' ? 'needsChoice'
      : !result.date ? 'noDate'
      : !result.date.year ? 'needsYear' : 'confirm';
    get('calendar-message').textContent = messages[state];
    get('calendar-state').dataset.state = state;
    for (const button of sampleButtons) button.setAttribute('aria-pressed', String(button.dataset.sample === key));
    get('open-sample').href = 'app/?sample=' + encodeURIComponent(key);
  }

  function applyLanguage(language) {
    root.lang = language;
    root.dir = language === 'fa' ? 'rtl' : 'ltr';
    languageSelect.value = language;
    document.title = copy().title;
    for (const [element, original] of defaultText) element.textContent = language === 'fa' ? original : en[element.dataset.text];
    for (const [element, original] of defaultLabels) element.setAttribute('aria-label', language === 'fa' ? original : en[element.dataset.label]);
    renderSample(sampleKey);
  }

  languageSelect.addEventListener('change', () => {
    const language = languageSelect.value;
    save('mrz-lang', language);
    const url = new URL(location.href);
    url.searchParams.set('lang', language);
    history.replaceState(history.state, '', url);
    applyLanguage(language);
  });

  themeSelect.value = root.dataset.theme;
  themeSelect.addEventListener('change', () => {
    root.dataset.theme = themeSelect.value;
    save('mrz-theme', themeSelect.value);
  });

  for (const button of sampleButtons) button.addEventListener('click', () => {
    sampleKey = button.dataset.sample;
    activeRecordKey = null;
    renderSample(sampleKey);
  });

  applyLanguage(root.lang);

  if ('IntersectionObserver' in window) {
    const links = [...document.querySelectorAll('.rail-nav a')];
    const observe = new IntersectionObserver(entries => {
      const visible = entries.find(entry => entry.isIntersecting);
      if (!visible) return;
      for (const link of links) {
        if (link.hash === '#' + visible.target.id) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }, { rootMargin: '-16% 0px -62% 0px' });
    for (const link of links) observe.observe(get(link.hash.slice(1)));
  }
})();
