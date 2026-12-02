const $ = selector => document.querySelector(selector);
const grid = $('#days');
let days = [], filter = 'all';
const diagrams = [
  '<rect x="2" y="9" width="16" height="14" rx="2"/><path d="M18 16H46m-4-4 4 4-4 4"/><rect x="46" y="9" width="16" height="14" rx="2"/>',
  '<path d="M2 25H62 M8 22V14 M20 22V7 M32 22V10 M44 22V2 M56 22V15"/>',
  '<rect x="10" y="2" width="44" height="26" rx="2"/><path d="M10 10H54 M10 20H54 M19 2V28 M36 2V28"/>',
  '<path d="M4 25V6H22V25 M28 25V1H45V25 M51 25V12H63V25"/>',
  '<circle cx="8" cy="15" r="6"/><path d="M14 15H32V5H53 M32 15H53 M32 15V25H53"/><path d="M54 1H63V9H54Z M54 11H63V19H54Z M54 21H63V29H54Z"/>'
];
function element(tag, text, className) {
  const el = document.createElement(tag); el.textContent = text;
  if (className) el.className = className;
  return el;
}
function render() {
  grid.replaceChildren();
  $('.weekdays').hidden = filter !== 'all';
  if (filter === 'all') {
    const blank = element('div', 'DECEMBER', 'blank');
    blank.setAttribute('aria-hidden', 'true');
    grid.append(blank); // December 1, 2026 falls on Tuesday in the Monday-first grid.
  }
  for (const day of days.filter(day => filter === 'all' || day.status === 'published')) {
    const live = day.status === 'published';
    const tile = element(live ? 'a' : 'article', '', 'day' + (live ? ' live-day' : ''));
    if (live) {
      tile.href = `/day/${day.day}/`;
      tile.setAttribute('aria-label', `Day ${day.day}: ${day.title} — try the live build`);
    }
    const top = element('div', '', 'day-top');
    top.append(element('span', String(day.day).padStart(2, '0'), 'day-num'), element('span', live ? 'Live' : 'Planned', 'day-state'));
    const art = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    art.setAttribute('viewBox', '0 0 66 32'); art.setAttribute('fill', 'none'); art.setAttribute('aria-hidden', 'true');
    // Fixed, local illustration strings only; never insert calendar text as markup.
    art.innerHTML = diagrams[(day.day - 1) % diagrams.length];
    tile.append(top, element('h3', day.title), art, element('span', live ? 'Explore the build' : 'Coming to the collection', 'day-bottom'));
    grid.append(tile);
  }
}
for (const button of document.querySelectorAll('[data-filter]')) button.addEventListener('click', () => {
  filter = button.dataset.filter;
  for (const other of document.querySelectorAll('[data-filter]')) other.setAttribute('aria-pressed', String(other === button));
  render();
});
fetch('/days.json', {cache: 'no-store'}).then(response => {
  if (!response.ok) throw Error('Calendar unavailable');
  return response.json();
}).then(data => {
  if (!Array.isArray(data) || data.length !== 31 || data.some((day, index) => day.day !== index + 1 || typeof day.title !== 'string' || !['planned', 'published'].includes(day.status))) throw Error('Invalid calendar');
  days = data;
  const liveDays = days.filter(day => day.status === 'published');
  $('#live-count').textContent = String(liveDays.length).padStart(2, '0');
  $('#filter-count').textContent = liveDays.length;
  $('#tree-built').textContent = `${String(liveDays.length).padStart(2, '0')} / ONLINE`;
  $('#tree-remaining').textContent = `${days.length - liveDays.length} / TO BUILD`;
  $('#progress').textContent = `/ ${days.length} builds live`;
  const track = $('.progress-track'); track.replaceChildren(); track.setAttribute('aria-label', `${liveDays.length} of ${days.length} builds live`);
  for (const day of days) { const segment = document.createElement('i'); if (day.status === 'published') segment.className = 'built'; track.append(segment); }
  const latest = liveDays.at(-1);
  if (latest) {
    $('#latest-cta').href = `/day/${latest.day}/`; $('#latest-cta').replaceChildren(document.createTextNode(`Try Day ${latest.day} `));
    $('#feature-day').textContent = String(latest.day).padStart(2, '0');
    $('#feature-link').href = `/day/${latest.day}/`;
    if (latest.day !== 1) {
      $('#feature-title').textContent = latest.title;
      $('#feature-description').textContent = latest.summary || 'Explore the latest working build in the collection.';
      $('#feature-label').replaceChildren(document.createTextNode(`Open Day ${latest.day} `));
      $('.tags').replaceChildren(...(latest.capabilities || []).map(value => element('span', value)));
    }
  } else { $('.feature').hidden = true; $('#latest-cta').hidden = true; }
  render();
}).catch(() => { $('#calendar-error').hidden = false; $('#progress').textContent = 'Calendar unavailable'; });
