(() => {
  'use strict';

  const { months, normalize, persianDigits, parseNotice, toGregorian, makeCalendar } = KareBadi;
  const get = id => document.getElementById(id);
  const notice = get('notice');
  const status = get('status');
  const imageInput = get('image');
  const photo = get('source-image');
  const highlight = get('image-highlight');
  const sampleNotices = {
    school: 'اطلاعیهٔ مدرسه نمونه\nاقدام: مدارک ثبت‌نام را تحویل دهید\nمهلت: ۱۸ آذر ۱۴۰۵\nمدارک لازم: کپی شناسنامه و دو قطعه عکس\nمحل تحویل: دفتر مدرسه',
    visit: 'پیام مرکز خدمات نمونه\nلطفاً برای دریافت بسته مراجعه کنید.\nزمان مراجعه: ۱۴۰۵/۰۹/۲۱ ساعت ۱۰:۳۰\nنشانی: ساختمان نمونه، طبقه دوم',
    office: 'تاریخ صدور: ۱۴۰۵/۰۹/۰۱\nکار: فرم درخواست را تکمیل کنید\nآخرین فرصت: ۲۵ آذر\nمدارک مورد نیاز: فرم تکمیل‌شده و تصویر کارت'
  };
  let lastResult;
  let currentDate;
  let imageUrl;
  let imageLines = [];
  let generation = 0;
  let ocrLoader;

  function dateLabel(date) {
    if (!date) return '';
    const printable = [date.day, months[date.month - 1], date.year].filter(Boolean).join(' ');
    const time = date.time ? '، ساعت ' + date.time.map(x => String(x).padStart(2, '0')).join(':') : '';
    return persianDigits(printable + time);
  }

  function imageEvidence(source) {
    highlight.hidden = true;
    const needle = normalize(source);
    const match = imageLines.find(line => normalize(line.text).includes(needle));
    if (!match?.bbox || !photo.naturalWidth || !photo.naturalHeight) return;
    const { x0, y0, x1, y1 } = match.bbox;
    if (x1 <= x0 || y1 <= y0) return;
    highlight.style.left = (x0 / photo.naturalWidth * 100) + '%';
    highlight.style.top = (y0 / photo.naturalHeight * 100) + '%';
    highlight.style.width = ((x1 - x0) / photo.naturalWidth * 100) + '%';
    highlight.style.height = ((y1 - y0) / photo.naturalHeight * 100) + '%';
    highlight.hidden = false;
  }

  function showEvidence(record) {
    const wrapper = get('evidence-lines');
    wrapper.replaceChildren();
    for (const [index, line] of lastResult.lines.entries()) {
      const paragraph = document.createElement('p');
      paragraph.textContent = line;
      if (index === record.line) paragraph.className = 'marked';
      wrapper.append(paragraph);
    }
    get('evidence').hidden = false;
    imageEvidence(record.source);
  }

  function field(id, record, value = record?.value || 'ذکر نشده') {
    get(id === 'date' ? 'due' : id).textContent = value;
    const button = get(id + '-source');
    button.hidden = !record;
    button.onclick = record ? () => showEvidence(record) : null;
  }

  function renderDate(date) {
    currentDate = date;
    get('year').value = '';
    get('date-label').textContent = date?.kind === 'appointment' ? 'زمان نوبت' : 'مهلت یا نوبت';
    field('date', date, date ? dateLabel(date) + (date.year ? '' : ' · سال ذکر نشده') : 'ذکر نشده');
    get('calendar').hidden = !date;
    get('year-choice').hidden = !date || !!date.year;
  }

  function analyze() {
    const value = notice.value.trim();
    if (!value) {
      status.textContent = 'متن اطلاعیه را وارد کن.';
      notice.focus();
      return;
    }
    lastResult = parseNotice(value);
    get('empty').hidden = true;
    get('result').hidden = false;
    get('copy').hidden = false;
    get('clear').hidden = false;
    get('evidence').hidden = true;
    highlight.hidden = true;
    field('action', lastResult.action);
    field('supplies', lastResult.supplies);
    field('location', lastResult.location);
    renderDate(lastResult.date);
    const choose = get('choose-date');
    get('date-choice').hidden = lastResult.status !== 'ambiguous';
    if (lastResult.status === 'ambiguous') {
      field('date', null, 'چند تاریخ پیدا شد');
      choose.replaceChildren(new Option('یک تاریخ انتخاب کن', ''));
      lastResult.candidates.forEach((item, index) => choose.add(new Option(dateLabel(item), index)));
      choose.value = '';
    }
    status.textContent = lastResult.lines.length ? 'کارت آماده شد.' : 'متنی برای استخراج پیدا نشد.';
  }

  function clearResult() {
    lastResult = null;
    currentDate = null;
    get('empty').hidden = false;
    get('result').hidden = true;
    get('copy').hidden = true;
    get('evidence').hidden = true;
    highlight.hidden = true;
  }

  function forgetPhoto() {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = null;
    photo.removeAttribute('src');
    imageLines = [];
    get('image-view').hidden = true;
    highlight.hidden = true;
  }

  function getOcr() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (ocrLoader) return ocrLoader;
    ocrLoader = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
      script.onload = () => window.Tesseract ? resolve(window.Tesseract) : reject(new Error('OCR library unavailable'));
      script.onerror = () => { script.remove(); reject(new Error('OCR download failed')); };
      document.head.append(script);
    }).catch(error => {
      ocrLoader = null;
      throw error;
    });
    return ocrLoader;
  }

  imageInput.addEventListener('change', async () => {
    const file = imageInput.files?.[0];
    imageInput.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12000000) {
      status.textContent = 'عکس JPEG، PNG یا WebP تا ۱۲ مگابایت انتخاب کن.';
      return;
    }
    const attempt = ++generation;
    forgetPhoto();
    clearResult();
    imageUrl = URL.createObjectURL(file);
    photo.src = imageUrl;
    get('image-view').hidden = false;
    get('clear').hidden = false;
    status.textContent = 'در حال آماده‌سازی خواندن عکس…';
    let worker;
    try {
      const ocr = await getOcr();
      if (attempt !== generation) return;
      worker = await ocr.createWorker(['fas', 'eng'], 1, { logger: event => {
        if (attempt !== generation) return;
        status.textContent = event.status === 'recognizing text'
          ? 'خواندن عکس… ' + persianDigits(Math.round(event.progress * 100)) + '٪' : 'در حال آماده‌سازی خواندن عکس…';
      }});
      if (attempt !== generation) return;
      const { data } = await worker.recognize(file, {}, { text: true, blocks: true });
      if (attempt !== generation) return;
      imageLines = (data.blocks || []).flatMap(block => (block.paragraphs || []).flatMap(paragraph => paragraph.lines || []));
      const text = (data.text || '').trim().slice(0, 14000);
      if (!text) {
        status.textContent = 'متن خوانده نشد. می‌توانی آن را دستی وارد کنی.';
        return;
      }
      notice.value = text;
      analyze();
      status.textContent = 'متن عکس خوانده شد. تاریخ و موارد مهم را با عکس اصلی تطبیق بده.';
    } catch {
      if (attempt === generation) status.textContent = 'خواندن عکس در دسترس نیست. متن را دستی وارد کن یا بعداً دوباره امتحان کن.';
    } finally {
      if (worker) await worker.terminate().catch(() => {});
    }
  });

  get('choose-date').addEventListener('change', event => {
    const index = event.currentTarget.value;
    renderDate(index ? lastResult.candidates[Number(index)] : null);
    if (!index) field('date', null, 'چند تاریخ پیدا شد');
  });

  get('analyze').addEventListener('click', analyze);
  notice.addEventListener('input', () => {
    generation++;
    clearResult();
    get('clear').hidden = !notice.value && !imageUrl;
    status.textContent = '';
  });

  get('clear').addEventListener('click', () => {
    generation++;
    notice.value = '';
    forgetPhoto();
    clearResult();
    get('clear').hidden = true;
    status.textContent = '';
    notice.focus();
  });

  document.querySelectorAll('[data-example]').forEach(button => {
    button.addEventListener('click', () => {
      generation++;
      forgetPhoto();
      notice.value = sampleNotices[button.dataset.example];
      analyze();
    });
  });

  function cardText() {
    return [
      'اقدام: ' + (lastResult.action?.value || 'ذکر نشده'),
      'مهلت یا نوبت: ' + get('due').textContent,
      lastResult.supplies?.value,
      lastResult.location?.value
    ].filter(Boolean).join('\n');
  }

  get('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(cardText());
      status.textContent = 'کارت کپی شد.';
    } catch {
      status.textContent = 'مرورگر اجازهٔ کپی نداد. می‌توانی متن کارت را انتخاب کنی.';
    }
  });

  get('calendar-button').addEventListener('click', () => {
    if (!currentDate) return;
    const userYear = normalize(get('year').value);
    const date = { ...currentDate, year: currentDate.year || (/^1[2345]\d{2}$/u.test(userYear) ? Number(userYear) : null) };
    if (!toGregorian(date)) {
      status.textContent = 'یک سال شمسی معتبر برای این تاریخ وارد کن.';
      get('year').focus();
      return;
    }
    const title = lastResult.action?.value || 'کار بعدی';
    const calendar = makeCalendar(date, title, cardText(), get('day-alert').checked ? 'day' : 'none');
    const anchor = document.createElement('a');
    const url = URL.createObjectURL(new Blob([calendar], { type: 'text/calendar;charset=utf-8' }));
    anchor.href = url;
    anchor.download = 'kare-badi.ics';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'فایل تقویم آماده شد. آن را در برنامهٔ تقویم باز کن.';
  });
})();
