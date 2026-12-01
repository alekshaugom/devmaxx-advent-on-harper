const grid = document.getElementById('days');
let days = [], filter = 'all';
function element(tag, content, className) { const node = document.createElement(tag); node.textContent = content; if (className) node.className = className; return node; }
function render() {
  grid.replaceChildren(...days.filter(day => filter === 'all' || day.status === filter).map(day => {
    const live = day.status === 'published';
    const card = element(live ? 'a' : 'article', '', `day ${day.status}`);
    if (live) { card.href = day.href; card.setAttribute('aria-label', `Day ${day.day}: ${day.title}. Explore working build.`); }
    const top = element('div', '', 'day-top'); top.append(element('span',String(day.day).padStart(2,'0'),'day-number'),element('span',live ? 'LIVE BUILD' : 'UPCOMING','state'));
    card.append(top, element('h3',day.title),element('span',live ? 'Explore the build' : `DEC ${String(day.day).padStart(2,'0')} · PLANNED`,'day-bottom'));
    return card;
  }));
}
for (const button of document.querySelectorAll('[data-filter]')) button.addEventListener('click', () => {
  filter = button.dataset.filter;
  for (const other of document.querySelectorAll('[data-filter]')) other.setAttribute('aria-pressed',String(other === button));
  render();
});
fetch('/days.json', {cache:'no-store'}).then(response => { if(!response.ok) throw Error('Calendar unavailable'); return response.json(); }).then(data => {
  days = data; document.getElementById('progress').textContent = `${days.filter(day => day.status === 'published').length} of ${days.length} builds ready to explore`; render();
}).catch(() => { document.getElementById('calendar-error').hidden = false; document.getElementById('progress').textContent = 'Calendar unavailable'; });
