(() => {
  'use strict';

  const { months, parseNotice, persianDigits } = KareBadi;
  const get = id => document.getElementById(id);
  const sampleButtons = [...document.querySelectorAll('[data-sample]')];
  const lines = get('sample-lines');
  const fields = get('sample-fields');
  const scene = get('scene');
  const themeButton = get('theme');
  const root = document.documentElement;
  const colorPreference = matchMedia('(prefers-color-scheme: dark)');
  const tiltPreference = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const themeKey = 'kare-badi-intro-theme';

  function dateLabel(date) {
    if (!date) return '';
    const dateText = [date.day, months[date.month - 1], date.year].filter(Boolean).join(' ');
    const clock = date.time?.map(part => String(part).padStart(2, '0')).join(':');
    const note = clock ? '، ساعت ' + clock : '';
    return persianDigits(dateText + note) + (date.year ? '' : ' · سال ذکر نشده');
  }

  function lightSource(item, activeControl = null) {
    lines.querySelector('.marked')?.classList.remove('marked');
    lines.children[item.line]?.classList.add('marked');
    for (const control of fields.querySelectorAll('button')) {
      control.setAttribute('aria-pressed', String(control === activeControl));
    }
    scene.classList.remove('pulse');
    requestAnimationFrame(() => scene.classList.add('pulse'));
  }

  function renderSample(key) {
    if (!Object.hasOwn(KareBadiSamples, key)) return;
    const result = parseNotice(KareBadiSamples[key]);
    const dateTitle = result.date?.kind === 'appointment' ? 'زمان نوبت' : 'مهلت';
    const values = [
      ['اقدام', result.action, result.action?.value],
      [dateTitle, result.date, dateLabel(result.date)],
      ['مدارک', result.supplies, result.supplies?.value?.replace(/^مدارک(?: لازم| مورد نیاز)?\s*[:：]\s*/u, '')],
      ['محل مراجعه', result.location, result.location?.value?.replace(/^(?:نشانی|آدرس|محل(?: مراجعه| برگزاری| تحویل)?)\s*[:：]\s*/u, '')]
    ];
    lines.replaceChildren();
    fields.replaceChildren();
    for (const source of result.lines) {
      const paragraph = document.createElement('p');
      paragraph.textContent = source;
      lines.append(paragraph);
    }
    let primary = null;
    for (const [label, record, value] of values) {
      const field = document.createElement(record ? 'button' : 'div');
      field.className = record ? 'field' : 'field unknown';
      const heading = document.createElement('span');
      heading.textContent = label;
      const content = document.createElement('strong');
      content.textContent = value || 'در متن نیامده';
      field.append(heading, content);
      if (record) {
        field.type = 'button';
        field.setAttribute('aria-pressed', 'false');
        field.addEventListener('click', () => {
          lightSource(record, field);
          get('demo-hint').textContent = 'جملهٔ مربوط به «' + label + '» در متن روشن شد.';
        });
        if (record === result.date) primary = { record, field };
      }
      fields.append(field);
    }
    if (primary) lightSource(primary.record, primary.field);
    get('demo-hint').textContent = 'یک ردیف از کارت را بزن تا جملهٔ منبع روشن شود.';
    for (const button of sampleButtons) button.setAttribute('aria-pressed', String(button.dataset.sample === key));
    get('open-sample').href = 'app/?sample=' + encodeURIComponent(key);
  }

  function applyTheme() {
    root.dataset.theme = storedTheme || (colorPreference.matches ? 'dark' : 'light');
    const dark = root.dataset.theme === 'dark';
    get('theme-label').textContent = dark ? 'پوستهٔ روشن' : 'پوستهٔ تیره';
    themeButton.setAttribute('aria-label', dark ? 'فعال کردن پوستهٔ روشن' : 'فعال کردن پوستهٔ تیره');
  }

  let storedTheme = null;
  try {
    const previous = localStorage.getItem(themeKey);
    if (previous === 'dark' || previous === 'light') storedTheme = previous;
  } catch {}
  themeButton.addEventListener('click', () => {
    storedTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(themeKey, storedTheme); } catch {}
    applyTheme();
  });
  colorPreference.addEventListener('change', applyTheme);
  themeButton.hidden = false;
  applyTheme();

  for (const button of sampleButtons) button.addEventListener('click', () => renderSample(button.dataset.sample));
  renderSample('school');

  scene.addEventListener('pointermove', event => {
    if (!tiltPreference.matches) return;
    const bounds = scene.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - .5;
    const y = (event.clientY - bounds.top) / bounds.height - .5;
    scene.style.setProperty('--tilt-x', String(-y * 5) + 'deg');
    scene.style.setProperty('--tilt-y', String(x * 5) + 'deg');
  });
  scene.addEventListener('pointerleave', () => {
    scene.style.removeProperty('--tilt-x');
    scene.style.removeProperty('--tilt-y');
  });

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
