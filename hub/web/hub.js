const $ = selector => document.querySelector(selector);
const grid = $('#days');
let days = [], filter = 'all';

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
    const art = document.createElement('img');
    art.className = 'day-sketch';
    art.src = `/assets/days/day-${String(day.day).padStart(2, '0')}.svg`;
    art.alt = ''; art.setAttribute('aria-hidden', 'true');
    art.width = 100; art.height = 80; art.loading = 'lazy';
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
