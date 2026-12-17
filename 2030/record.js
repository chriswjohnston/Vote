(async function () {
  const $ = id => document.getElementById(id);
  const load = n => fetch('record-data/' + n + '.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(n); return r.json(); });
  let posts, issues, entries;
  try { [posts, issues, entries] = await Promise.all(['posts', 'issues', 'entries'].map(load)); }
  catch (e) { $('out').textContent = 'The record could not be loaded.'; return; }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // NFKC turns the bold Unicode letters used in Facebook posts back into searchable text
  const norm = s => s.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'");
  const link = s => esc(s).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
  const day = d => new Date(d + 'T12:00').toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' });
  const post = Object.fromEntries(posts.map(p => [p.id, p]));
  const issue = Object.fromEntries(issues.map(i => [i.id, i]));
  [...new Set(issues.map(i => i.theme))].forEach(t => $('theme').add(new Option(t)));
  let view = 'issues';

  // Source documents come from nipissing.news, which stays the neutral public record.
  // AI summaries and anything else interpretive are deliberately not pulled in.
  const NEWS = 'https://nipissing.news/';
  let meetings = [];
  const page = d => NEWS + 'meeting-detail.html?date=' + d + '&body=council';
  const full = u => /^https?:\/\//i.test(u) ? u : NEWS + 'docs/' + u.replace(/^\/+/, '');
  const a = (label, url) => `<a href="${esc(url)}" target="_blank" rel="noopener">${label}</a>`;
  function documents(date) {
    const m = meetings.find(x => x.date === date) || {};
    const links = [a('Meeting page', page(date))];
    [['Agenda', 'agenda'], ['Agenda package', 'package'], ['Minutes', 'minutes']].forEach(([label, k]) => {
      const u = m[k + '_archived'] || m[k + '_url'];
      if (u) links.push(a(label, full(u)));
    });
    (m.extra_docs || []).forEach(d => { const u = d.archived || d.url; if (u) links.push(a(esc(d.label), full(u))); });
    if (m.video_url) links.push(a('Video', m.video_url));
    return `<p class="docs"><strong>Public record:</strong> ${links.join(' · ')}</p>`;
  }

  function filtered() {
    const q = norm($('q').value.trim()), th = $('theme').value, st = $('status').value, ty = $('type').value;
    return entries.filter(e => {
      const i = issue[e.issue];
      return (!th || i.theme === th) && (!st || i.status === st) && (!ty || e.type === ty) &&
        (!q || norm([e.text, i.title, i.position].join(' ')).includes(q));
    });
  }

  const item = (e, label) => `<li><span class="tag">${esc(e.type)} · ${a(esc(label), page(post[e.post].meeting))}</span><br>${esc(e.text)}</li>`;

  function render() {
    const list = filtered(), narrowed = ['q', 'theme', 'status', 'type'].some(k => $(k).value);
    const open = narrowed ? ' open' : '';
    let html = '';
    if (view === 'issues') {
      issues.forEach(i => {
        const mine = list.filter(e => e.issue === i.id);
        if (!mine.length) return;
        html += `<details id="${i.id}"${open || (location.hash === '#' + i.id ? ' open' : '')}>
          <summary>${esc(i.title)}<small>${esc(i.theme)} · ${esc(i.status)} · ${mine.length} ${mine.length === 1 ? 'entry' : 'entries'}</small></summary>
          <p><strong>Where I stand:</strong> ${esc(i.position)}</p>
          ${i.check ? `<p><strong>Check again:</strong> ${esc(i.check)}</p>` : ''}
          <ul>${mine.map(e => item(e, day(post[e.post].meeting) + ' ' + post[e.post].type.toLowerCase())).join('')}</ul></details>`;
      });
    } else {
      const q = norm($('q').value.trim());
      [...new Set(posts.map(p => p.meeting))].sort().reverse().forEach(m => {
        const ps = posts.filter(p => p.meeting === m);
        const hits = ps.filter(p => !narrowed || list.some(e => e.post === p.id) ||
          (q && !$('theme').value && !$('status').value && !$('type').value && norm(p.text).includes(q)));
        if (!hits.length) return;
        const grade = ps.map(p => p.grade).find(Boolean);
        html += `<details${open}><summary>${day(m)}<small>${grade ? 'Grade: ' + esc(grade) + ' · ' : ''}${ps.length} posts</small></summary>
          ${documents(m)}
          ${hits.map(p => `<details class="inner"><summary>${esc(p.title)}<small>${esc(p.type)}${p.posted ? ' · posted ' + day(p.posted) : ''}</small></summary>
          ${p.correction ? `<p class="callout">${link(p.correction)}</p>` : ''}
          <div class="post">${link(p.text)}</div></details>`).join('')}</details>`;
      });
    }
    $('out').innerHTML = html || 'Nothing matches.';
    $('count').textContent = `${list.length} of ${entries.length} entries`;
  }

  $('csv').onclick = () => {
    const cell = v => '"' + String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
    const rows = [['Meeting', 'Post', 'Issue', 'Theme', 'Status', 'Type', 'Entry']].concat(filtered().map(e => {
      const p = post[e.post], i = issue[e.issue];
      return [p.meeting, p.type, i.title, i.theme, i.status, e.type, e.text];
    }));
    const dl = document.createElement('a');
    dl.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    dl.download = 'council-record.csv';
    dl.click();
  };
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
    view = b.dataset.view;
    document.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', x === b));
    render();
  });
  ['q', 'theme', 'status', 'type'].forEach(k => $(k).addEventListener('input', render));
  render();

  // Loaded after the first render so the record still works if nipissing.news is unreachable.
  fetch(NEWS + 'data/canonical/meetings.json')
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(d => {
      meetings = d.meetings;
      const open = [...document.querySelectorAll('#out details')].map(x => x.open);
      render();
      document.querySelectorAll('#out details').forEach((x, i) => { x.open = open[i]; });
    })
    .catch(() => {});
})();
