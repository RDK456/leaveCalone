// Find, Apps, System, growth, general settings. Shares globals with app.js.
const dateOf = (sec) => (sec ? new Date(sec * 1000).toLocaleDateString() : '–');
const driveRoots = () => ['C:\\Users', ...S.drives.map((d) => d.letter + '\\')];

// ---------- growth ----------
function chartSvg(series) {
  const W = 600, H = 150, L = 46, R = 10, T = 10, B = 22;
  const xs = series.map((s) => s[0]), ys = series.map((s) => s[1] / GB);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let lo = Math.floor(Math.min(...ys) - 1), hi = Math.ceil(Math.max(...ys) + 1);
  if (hi - lo < 4) hi = lo + 4;
  const X = (t) => L + (W - L - R) * (x1 === x0 ? 1 : (t - x0) / (x1 - x0));
  const Y = (v) => H - B - (H - B - T) * ((v - lo) / (hi - lo));
  const ticks = [lo, lo + (hi - lo) / 2, hi];
  const grid = ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--border)" stroke-width="1"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${Math.round(v)}</text>`).join('');
  const pts = series.map((s) => `${X(s[0]).toFixed(1)},${Y(s[1] / GB).toFixed(1)}`).join(' ');
  const last = series[series.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Free space on C: over time">${grid}
    <polyline points="${pts}" fill="none" style="stroke:var(--hue)" stroke-width="2"/><circle cx="${X(last[0])}" cy="${Y(last[1] / GB)}" r="3.5" style="fill:var(--hue)"/>
    <text x="${L}" y="${H - 5}" font-size="11" style="fill:var(--muted)">${dateOf(x0)}</text><text x="${W - R}" y="${H - 5}" text-anchor="end" font-size="11" style="fill:var(--muted)">${dateOf(x1)}</text></svg>`;
}
function dropBanner(g) {
  if (!g.drop || g.drop < 10 * 2 ** 30) return '';
  const why = g.unexplained > g.drop / 2
    ? `The folders Lighten tracks explain only ${txt(g.drop - g.unexplained)} of it. <button class="link" data-v="explore">Run Fast scan in Explore</button> to find the rest, including files Windows hides.`
    : 'The "Grew most" list shows where it went.';
  return `<p><b>Free space on C: fell by ${txt(g.drop)}</b> since ${dateOf(g.since)}. ${why}</p>`;
}
// ---------- hidden-space warning and cleanup history ----------
S.lastHidden = []; S.actions = []; S.allHistory = false;
function hiddenWarning() {
  return (S.lastHidden || []).filter((h) => Date.now() / 1000 - h.when < 30 * 86400)
    .map((h) => `<p><b>${txt(h.bytes)} on ${esc(h.drive)} is used by ${h.files} ${h.files === 1 ? 'file' : 'files'} Windows cannot find.</b> Seen by the Fast scan on ${dateOf(h.when)}. <button class="link" data-v="explore">Fast scan ${esc(h.drive)} again</button> to check and fix it.</p>`).join('');
}
/** Every warning in one box. */
function attentionHtml() {
  const body = hiddenWarning() + (S.growth ? dropBanner(S.growth) : '');
  return body ? `<div class="alert" role="note">${body}</div>` : '';
}
function historyHtml() {
  const l = S.actions || [];
  if (!l.length) return '';
  const total = l.filter((a) => a.freed).reduce((s, a) => s + a.bytes, 0);
  const shown = S.allHistory ? 20 : 3;
  const rows = l.slice(0, shown).map((a) => `<div class="row" style="grid-template-columns:1fr 100px 110px"><div class="n"><b>${esc(a.what)}</b><small>${a.items ? `${a.items.toLocaleString()} item(s)` : ''}${a.freed ? '' : ' · space is freed when the Recycle Bin is emptied'}</small></div><div class="r mut">${dateOf(a.when)}</div><div class="r">${fmt(a.bytes)}</div></div>`).join('');
  return `<section><h2>Recent cleanups <span>${txt(total)} freed or moved in the last ${l.length} action(s)</span></h2><div class="card">${rows}</div>${l.length > 3 ? `<p class="note"><button class="link" data-ta="history">${S.allHistory ? 'Show fewer' : 'Show more'}</button></p>` : ''}</section>`;
}
async function loadExtras() {
  try { [S.lastHidden, S.actions] = await Promise.all([invoke('last_hidden'), invoke('clean_history')]); } catch {}
  if (cur === 'overview') render();
}
function growthHtml() {
  const g = S.growth;
  return g ? growthBody(g) : '';
}
function growthBody(g) {
  if (g.series.length < 2) return `<section><h2>Growth</h2><div class="card"><div class="empty">Needs two scans to show what grew. Lighten records one when it opens (every 6 hours) and on each scheduled scan.</div></div></section>`;
  if (S.grewBase !== g.base) { S.grewBase = g.base; S.grew = new Map(); S.newFiles = null; }
  const rows = g.growers.map((x) => grewRow(x[0], x[3], true, `+${fmt(x[1])}`, x[2], 0)).join('') || '<div class="empty">Nothing grew by more than 50 MB.</div>';
  return `<section class="two"><div><h2>Free space on C: <span>${g.series.length} scans</span></h2><div class="card" style="padding:12px 16px">${chartSvg(g.series)}</div>${newFilesHtml(g)}</div>
    <div><h2>Grew most <span>last ${g.days || 1} day(s). Click a folder to see what is new</span></h2><div class="card">${rows}</div></div></section>`;
}
// A folder opens in place and lists what holds the most data written since the older scan.
function grewRow(name, path, isDir, gain, size, depth) {
  const open = isDir && S.grew.has(path);
  const label = isDir ? `<button class="link" data-grew="${esc(path)}" aria-expanded="${open}">${open ? '▾' : '▸'} ${esc(name)}</button>` : `<b>${esc(name)}</b>`;
  const row = `<div class="row sm2" style="grid-template-columns:1fr 90px 64px 64px"><div class="n" style="padding-left:${depth * 18}px" title="${esc(path)}">${label}</div><div class="r">${gain}</div><div class="r mut">${txt(size)}</div><div class="r"><button class="btn sm line" data-gshow="${esc(path)}" data-dir="${isDir ? 1 : ''}" aria-label="Show ${esc(name)} in Explorer">Show</button></div></div>`;
  if (!open) return row;
  const list = S.grew.get(path);
  const note = (t) => `<div class="row sm2"><div class="n" style="padding-left:${(depth + 1) * 18}px"><small style="white-space:normal">${t}</small></div></div>`;
  if (!list) return row + note('Looking…');
  if (!list.length) return row + note(`No new or changed files over 1 MB since ${dateOf(S.grewBase)}.`);
  return row + note(`New or changed since ${dateOf(S.grewBase)}${/^[a-z]:\\windows/i.test(path) ? '. Windows lists some files in two places, so sizes here can add up to more than is used' : ''}`)
    + list.map((c) => grewRow(c.name, c.path, c.is_dir, `+${fmt(c.recent)}`, c.bytes, depth + 1)).join('');
}
async function toggleGrew(path) {
  if (!S.grew.delete(path)) {
    S.grew.set(path, null); render();
    try { const l = await invoke('grew_in', { path, since: S.grewBase }); if (S.grew.has(path)) S.grew.set(path, l); }
    catch (e) { S.grew.delete(path); toast(String(e), true); }
  }
  if (cur === 'overview') render();
}
// The single big files behind a sudden loss of space.
function newFilesHtml(g) {
  const l = S.newFiles;
  const body = l === 'busy' ? '<div class="empty">Looking on C:…</div>'
    : !l ? `<div class="empty">Files over 100 MB written since ${dateOf(g.base)}. <button class="link" data-ta="newfiles">Find them</button></div>`
    : l.slice(0, 6).map((f) => `<div class="row" style="grid-template-columns:1fr 80px auto"><div class="n" title="${esc(f.path)}"><b>${esc(f.name)}</b><small>${esc(f.path)}</small></div><div class="r">${fmt(f.bytes)}</div><div class="r" style="display:flex;gap:6px"><button class="btn sm line" data-gshow="${esc(f.path)}">Show</button>${/\.(exe|dll|sys)$/i.test(f.name) ? '' : `<button class="btn sm line" data-gbin="${esc(f.path)}">Delete…</button>`}</div></div>`).join('') || '<div class="empty">No file over 100 MB is new.</div>';
  return `<h2 style="margin-top:20px">Biggest new files <span>${Array.isArray(l) ? `${l.length} found. App program files can only be shown` : ''}</span></h2><div class="card">${body}</div>`;
}
async function findNewFiles() {
  S.newFiles = 'busy'; render();
  try { S.newFiles = await invoke('find_large', { root: 'C:\\', minMb: 100, since: S.grewBase }); }
  catch (e) { S.newFiles = null; toast(String(e), true); }
  if (cur === 'overview') render();
}
function binNewFile(path) {
  openDlg(`<h3>Move to the Recycle Bin?</h3><div class="path">${esc(path)}</div><p class="mut">You can restore it. Space is freed when the Recycle Bin is emptied.</p><div class="foot"><button class="btn line" data-close>Cancel</button><button class="btn pri" id="go">Move to Recycle Bin</button></div>`);
  $('#go').onclick = async () => {
    dlg.close();
    try {
      const r = await invoke('trash_files', { paths: [path], permanent: false });
      if (r.done) S.newFiles = S.newFiles.filter((f) => f.path !== path);
      toast(r.done ? 'Moved to the Recycle Bin' : 'Not deleted: it is in use or in a protected folder', !r.done);
    } catch (e) { toast(String(e), true); }
    render();
  };
}
document.addEventListener('click', (e) => {
  const open = e.target.closest('[data-grew]');
  if (open) return toggleGrew(open.dataset.grew);
  const show = e.target.closest('[data-gshow]');
  if (show) return invoke(show.dataset.dir ? 'open_in_explorer' : 'reveal_file', { path: show.dataset.gshow });
  const bin = e.target.closest('[data-gbin]');
  if (bin) return binNewFile(bin.dataset.gbin);
  if (e.target.closest('[data-ta="newfiles"]')) return findNewFiles();
});
async function loadGrowth() { try { S.growth = await invoke('growth'); } catch {} if (cur === 'overview') render(); }
window.afterScan = () => { invoke('snapshot', { force: false }).then(loadGrowth).catch(() => {}); loadGrowth(); loadExtras(); };

// ---------- Apps ----------
S.apps = null; S.appq = '';
function vApps() {
  const q = S.appq.toLowerCase();
  const list = (S.apps || []).filter((a) => !q || (a.name + a.publisher).toLowerCase().includes(q));
  const rows = sortRows(list, S.sorts.apps).map((a) => `<div class="row" style="grid-template-columns:1fr 90px 90px 100px 170px"><div class="n"><b>${esc(a.name)}</b><small title="${esc(a.location)}">${esc(a.publisher || '–')}${a.location ? ' · ' + esc(a.location) : ''}</small></div><div class="mut">${esc(a.version)}</div><div class="r">${a.bytes ? fmt(a.bytes) : dash}</div><div class="r mut">${a.last_used ? dateOf(a.last_used) : '–'}</div>
    <div class="r">${a.movable ? `<button class="btn sm line" data-ap="move" data-p="${esc(a.location)}">Move…</button> ` : ''}<button class="btn sm line" data-ap="uninstall" data-id="${esc(a.id)}">Uninstall</button></div></div>`).join('') || `<div class="empty">${S.apps ? 'No apps match.' : ''}</div>`;
  return `<div class="wrap">${head('Installed apps', 'Sorted by size. "Last used" comes from Windows Prefetch and may be blank.', `<input class="t" id="a_q" aria-label="Search installed apps" placeholder="Search" value="${esc(S.appq)}" style="width:220px;height:36px;border:1px solid var(--control);border-radius:6px;padding:0 10px;font:inherit">`)}
    <div class="card"><div class="row h" style="grid-template-columns:1fr 90px 90px 100px 170px">${sortBtn('apps', 'name', 'App')}<span>Version</span>${sortBtn('apps', 'bytes', 'Size', true)}${sortBtn('apps', 'last_used', 'Last used', true)}<span></span></div>${S.apps ? rows : skeleton()}</div>
    <p class="note">Move works for apps directly inside Program Files or your profile. Apps with a running service, or Microsoft system components, are refused.</p></div>`;
}

// ---------- System ----------
S.sys = null; S.ai = [];
function aiHtml() {
  if (!S.ai.length) return '';
  const rows = S.ai.map((m) => sysRow(`${esc(m.name)} <span class="u">${txt(m.bytes)}</span>`, esc(m.path), `<button class="btn sm line" data-a="reveal" data-p="${esc(m.path)}">Open folder</button>`)).join('');
  return `<section><h2>AI models <span>Sizes only. Lighten never deletes models; remove them with the app that downloaded them</span></h2><div class="card">${rows}</div></section>`;
}
async function loadAi() { try { S.ai = await invoke('ai_models'); } catch { S.ai = []; } if (cur === 'system') render(); }
function sysRow(title, sub, btns) { return `<div class="row" style="grid-template-columns:1fr auto"><div class="n"><b>${title}</b><small style="white-space:normal">${sub}</small></div><div class="r" style="display:flex;gap:8px">${btns || ''}</div></div>`; }
function vSystem() {
  const s = S.sys;
  if (!s) return `<div class="wrap">${head('System', 'Needs administrator rights, which Lighten already has.')}${skeleton()}</div>`;
  const b = (t, label, a = '') => `<button class="btn sm line" data-sa="${t}" ${a}>${label}</button>`;
  const wo = s.windows_old ? sysRow(`Windows.old <span class="u">${txt(s.windows_old)}</span>`, 'Your previous Windows. Removing it means you cannot roll back to that version. Windows deletes it itself after about 10 days.', b('winold', 'Remove…')) : '';
  const hib = sysRow(`Hibernation file <span class="u">${s.hiber ? txt(s.hiber) : 'off'}</span>`, 'Turning hibernation off frees this file and also disables Fast Startup.', s.hiber ? b('hiber_off', 'Turn off…') : b('hiber_on', 'Turn on'));
  const pf = sysRow('Page file', s.pagefile.length ? s.pagefile.map(esc).join('<br>') : 'System managed. Shrinking it is not recommended, so Lighten only reports it.', '');
  const dk = s.docker ? sysRow('Docker', s.docker.map(esc).join('<br>') || 'No data', b('docker_prune', 'Prune unused') + b('docker_prune_all', 'Prune all unused…')) : '';
  const vh = s.vhdx.map((v) => sysRow(`Virtual disk <span class="u">${txt(v.bytes)}</span>`, esc(v.path), b('wsl_compact', 'Compact…', `data-p="${esc(v.path)}"`))).join('');
  const rp = sysRow(`Restore points ${s.restore_used ? `<span class="u">${esc(s.restore_used)} used</span>` : ''}`, 'Create a Windows restore point now, or delete the old ones to free the space they hold. Windows allows one new point every 24 hours, and System Protection must be on.', b('restore_point', 'Create') + b('restore_delete', 'Delete all…'));
  const kr = s.kernel_reports ? sysRow(`Windows crash reports <span class="u">${txt(s.kernel_reports)}</span>`, 'Memory dumps Windows keeps after hardware or driver hiccups (LiveKernelReports). Safe to clear; Windows writes new ones only if the problem happens again.', b('kernel_reports', 'Clear…')) : '';
  const ck = sysRow('Check disk for errors', 'A read-only scan of C: for file-system problems, run while Windows is in use. Takes under a minute on most PCs and changes nothing.', b('disk_scan_check', 'Scan'));
  return `<div class="wrap">${head('System', 'Needs administrator rights, which Lighten already has.', `<button class="btn line" data-sa="refresh">Refresh</button>`)}
    <section style="margin-top:0"><h2>Free up space</h2><div class="card">${wo}${s.hiber ? hib : ''}${winsxsRow()}${kr}${dk}${vh}</div></section>${aiHtml()}
    <section><h2>Safety and health</h2><div class="card">${rp}${ck}${s.hiber ? '' : hib}${pf}</div></section>${startupHtml()}</div>`;
}
const SYS_WARN = {
  winold: 'Permanently deletes C:\\Windows.old. You will not be able to go back to the previous Windows version.',
  hiber_off: 'Hibernation and Fast Startup will stop working until you turn it back on.',
  docker_prune_all: 'Removes every image not used by a container, not only dangling ones. They are downloaded again when needed.',
  restore_delete: 'Deletes every restore point on C:. You will not be able to roll Windows back to an earlier date until a new one is created.',
  kernel_reports: 'Deletes the crash reports in C:\\Windows\\LiveKernelReports. Nothing else is touched.',
  wsl_compact: 'Shuts down WSL and every running distro, then compacts the disk. Save your work first.',
};
async function sysRun(task, arg) {
  const go = async () => {
    openDlg(`<h3>Working…</h3><p class="mut">This can take a few minutes. Keep Lighten open.</p>`); dlg.dataset.lock = '1';
    try { const out = await invoke('system_task', { task, arg: arg || null }); delete dlg.dataset.lock; openDlg(`<h3>Done</h3><div class="path" style="white-space:pre-wrap">${esc(out || 'Finished')}</div><div class="foot"><button class="btn pri" data-close>Close</button></div>`); }
    catch (e) { delete dlg.dataset.lock; openDlg(`<h3>Failed</h3><div class="problems">${esc(e)}</div><div class="foot"><button class="btn pri" data-close>Close</button></div>`); }
    await refreshDrives(); S.sys = await invoke('system_info'); render();
  };
  if (!SYS_WARN[task]) return go();
  openDlg(`<h3>Are you sure?</h3><div class="problems">${esc(SYS_WARN[task])}</div><div class="foot"><button class="btn line" data-close>Cancel</button><button class="btn pri" id="go">Continue</button></div>`);
  $('#go').onclick = go;
}

// ---------- settings: general ----------
S.inst = null;
function generalHtml() {
  const s = S.settings, i = S.inst;
  return `<section style="margin-top:0"><h2>General</h2><div class="card">
    <div class="row" style="grid-template-columns:1fr auto"><div class="n"><b>Keep running in the tray when closed</b><small style="white-space:normal">Closing the window hides Lighten in the notification area instead of quitting, so it opens instantly. Scheduled scans do not need this; they run through Task Scheduler either way.</small></div><input type="checkbox" id="s_tray" aria-label="Keep running in the tray when closed" ${s.tray_on_close ? 'checked' : ''}></div>
    <div class="row" style="grid-template-columns:1fr auto"><div class="n"><b>Right-click menu in Explorer</b><small style="white-space:normal">Adds "Analyze with Lighten" when you right-click a folder or drive; Lighten opens showing what uses the space there. Windows asks for admin rights as usual. It applies to your account only and points at this copy of Lighten, so add it again if you move the file. On Windows 11 it is under "Show more options".</small></div><button class="btn sm line" data-ta="menu">${S.menu ? 'Remove' : 'Add'}</button></div>
    <div class="row" style="grid-template-columns:1fr auto"><div class="n"><b>Dry-run report</b><small style="white-space:normal">Saves a text file on your Desktop listing every file a clean would remove, with sizes. Nothing is deleted, so it is a safe way to see what the default clean does first.</small></div><button class="btn sm line" data-ta="report">Export</button></div>
    <div class="row" style="grid-template-columns:1fr auto"><div class="n"><b>${i?.installed ? 'Installed in Program Files' : 'Run from this location'}</b><small>${i?.installed ? 'Uninstall removes the schedule, shortcut, settings and program files. Folders you moved stay linked and keep working.' : 'Install copies Lighten to Program Files, adds a Start menu entry and an Apps entry, and points the schedule at that copy. Needs administrator rights. Without it Lighten runs from where you put it.'}</small></div>${i?.installed ? '<button class="btn sm line" data-ta="uninstall">Uninstall…</button>' : '<button class="btn sm line" data-ta="install">Install…</button>'}</div></div></section>
    ${exclHtml()}`;
}
window.hooks = {};
window.onGo = async (v) => {
  if (v === 'overview') { loadGrowth(); loadExtras(); }
  if (v === 'apps' && !S.apps) { S.apps = null; render(); try { S.apps = await invoke('apps_list'); } catch (e) { toast(String(e), true); S.apps = []; } }
  if (v === 'system') { S.sys = null; S.startup = null; render(); loadStartup(); loadAi(); try { S.sys = await invoke('system_info'); } catch (e) { toast(String(e), true); } }
  if (v === 'find' && !S.profile) { try { S.profile = await invoke('profile_dir'); } catch {} }
  if (v !== 'explore' && S.fast) { S.fast = null; invoke('disk_release').catch(() => {}); }
  if (v === 'settings') { try { [S.inst, S.menu] = await Promise.all([invoke('install_state'), invoke('shell_menu_state')]); } catch {} }
  if (v === 'clean' && S.cleanDrive !== 'C:' && !S.dcats) loadDCats();
};
Object.assign(views, { find: vFind, apps: vApps, system: vSystem });

// ---------- events ----------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-ft]');
  if (t) return findTab(t.dataset.ft);
  const fa = e.target.closest('[data-fa]');
  if (fa) {
    const k = fa.dataset.fa;
    if (k === 'run') return findRun();
    if (k === 'do') return findDo();
    if (k === 'browse') {
      try { const p = await invoke('pick_folder', { start: S.find.root }); if (p) { S.find.root = p; render(); } } catch (er) { toast(String(er), true); }
      return;
    }
    if (k === 'all') { shownPaths().forEach((p) => S.find.sel.add(p)); return render(); }
    if (k === 'csv') { try { const p = await invoke('save_csv', { kind: S.find.tab, rows: csvRows() }); toast('Saved ' + p); invoke('reveal_file', { path: p }); } catch (er) { toast(String(er), true); } return; }
    if (k === 'reveal') return invoke('reveal_file', { path: fa.dataset.p });
  }
  const ap = e.target.closest('[data-ap]');
  if (ap) {
    if (ap.dataset.ap === 'move') return doMove(ap.dataset.p);
    const app = (S.apps || []).find((x) => x.id === ap.dataset.id);
    if (!app) return;
    const what = app.per_user
      ? `<p class="mut">This app was added for your account only, so any program could have written its uninstall command. Lighten will not run it as administrator. Windows' Installed apps opens instead; uninstall it there.</p>`
      : `<p class="mut">Runs the app's own uninstaller as administrator:</p><div class="path">${esc(app.uninstall)}</div>`;
    openDlg(`<h3>Uninstall ${esc(app.name)}?</h3>${what}<div class="foot"><button class="btn line" data-close>Cancel</button><button class="btn pri" id="go">${app.per_user ? 'Open Installed apps' : 'Run uninstaller'}</button></div>`);
    $('#go').onclick = async () => { try { const settings = await invoke('uninstall_app', { id: app.id }); dlg.close(); toast(settings ? 'Opened Windows Installed apps' : 'Uninstaller opened'); } catch (er) { toast(String(er), true); } };
    return;
  }
  const sa = e.target.closest('[data-sa]');
  if (sa) { if (sa.dataset.sa === 'refresh') { S.sys = null; render(); S.sys = await invoke('system_info'); return render(); } return sysRun(sa.dataset.sa, sa.dataset.p); }
  const ta = e.target.closest('[data-ta]');
  if (ta) {
    const k = ta.dataset.ta;
    if (k === 'history') { S.allHistory = !S.allHistory; return render(); }
    if (k === 'menu') { try { S.menu = await invoke('shell_menu_set', { on: !S.menu }); toast(S.menu ? 'Added to the right-click menu' : 'Removed from the right-click menu'); } catch (er) { toast(String(er), true); } return render(); }
    if (k === 'report') { try { const p = await invoke('export_report'); toast('Saved ' + p); invoke('reveal_file', { path: p }); } catch (er) { toast(String(er), true); } return; }
    if (k === 'install') { try { await invoke('install_app'); } catch (er) { toast(String(er), true); } return; }
    if (k === 'uninstall') {
      openDlg(`<h3>Uninstall Lighten?</h3><p class="mut">Removes the schedule, shortcut, settings and program files. Folders already moved stay linked and keep working.</p><div class="foot"><button class="btn line" data-close>Cancel</button><button class="btn pri" id="go">Uninstall</button></div>`);
      $('#go').onclick = async () => { try { await invoke('uninstall_self'); } catch (er) { toast(String(er), true); } };
    }
  }
});
document.addEventListener('change', (e) => {
  const id = e.target.id;
  if (e.target.dataset.fp !== undefined) {
    const f = S.find, p = e.target.dataset.fp;
    if (e.target.checked) {
      if (f.tab === 'dupes' || f.tab === 'photos') {
        const g = f.res.find((x) => x.files.some((h) => h.path === p));
        if (g && g.files.filter((h) => h.path !== p).every((h) => f.sel.has(h.path))) { e.target.checked = false; return toast('Keep at least one copy', true); }
      }
      f.sel.add(p);
    } else f.sel.delete(p);
    return render();
  }
  if (id === 'f_perm') { S.find.perm = e.target.checked; render(); }
  if (id === 'cdrv') { setCleanDrive(e.target.value); }
});
document.addEventListener('input', (e) => {
  const id = e.target.id;
  if (id !== 'a_q' && id !== 'f_q') return;
  if (id === 'a_q') S.appq = e.target.value; else S.find.q = e.target.value;
  const pos = e.target.selectionStart; render();
  const el = $('#' + id); if (el) { el.focus(); el.setSelectionRange(pos, pos); }
});
