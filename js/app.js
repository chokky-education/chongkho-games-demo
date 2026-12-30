import { apiGet, apiPost, setActiveUserId, subscribeLiveUpdates } from './api.js?v=1.1.0';
import { esc, fmtTime24, openModal, closeModal, toast } from './ui.js?v=1.1.0';
import { icon } from './icons.js?v=1.1.0';
import { renderDashboard } from './views/dashboard.js?v=1.1.0';
import { renderTasks } from './views/tasks.js?v=1.1.0';
import { renderDocs } from './views/docs.js?v=1.1.0';
import { renderAthletes } from './views/athletes.js?v=1.1.0';
import { renderSchedule } from './views/schedule.js?v=1.1.0';
import { renderMatches } from './views/matches.js?v=1.1.0';
import { renderVenuesEquipment } from './views/venues_equipment.js?v=1.1.0';
import { renderShowOps } from './views/show_ops.js?v=1.1.0';
import { renderSupport, renderPr, renderPublic } from './views/support_pr.js?v=1.1.0';

const NAV_GROUPS = [
  {
    label: 'ส่วนกลางและงานอำนวยการ',
    items: [
      { id: 'dashboard', label: 'ภาพรวมทั้งงาน', icon: 'home', staffOnly: true },
      { id: 'tasks', label: 'งานและปัญหาหน้างาน', icon: 'tasks', staffOnly: true },
      { id: 'docs', label: 'การประชุมและเอกสาร', icon: 'docs', staffOnly: true },
    ],
  },
  {
    label: 'การแข่งขันกีฬาและสโมสรคณะ',
    items: [
      { id: 'athletes', label: 'นักกีฬาและโควตา', icon: 'users', roles: ['club', 'sports_lead', 'field_staff', 'director', 'president', 'admin_year'] },
      { id: 'schedule', label: 'จัดสายและตารางแข่ง', icon: 'calendar', all: true },
      { id: 'matches', label: 'ผลแข่ง ประท้วง และประกวด', icon: 'trophy', roles: ['sports_lead', 'field_staff', 'director', 'president', 'admin_year', 'ceremony_lead', 'club', 'judge'] },
    ],
  },
  {
    label: 'สถานที่ วันงาน และสนับสนุน',
    items: [
      { id: 'venues', label: 'สนามและอุปกรณ์', icon: 'box', staffOnly: true },
      { id: 'show', label: 'คิววันงาน พิธีกร และโสตฯ', icon: 'clock', staffOnly: true },
      { id: 'support', label: 'สวัสดิการและปฐมพยาบาล', icon: 'heart', staffOnly: true },
      { id: 'pr', label: 'ประชาสัมพันธ์', icon: 'megaphone', staffOnly: true },
    ],
  },
  {
    label: 'เผยแพร่สาธารณะ',
    items: [
      { id: 'public', label: 'หน้าผู้ชมสาธารณะ', icon: 'globe', all: true },
    ],
  },
];

const VIEW_META = {
  dashboard: ['ภาพรวมชงโคเกมส์ 2569', 'ติดตามสถานะงาน ปัญหาเร่งด่วน และสิ่งที่ต้องดำเนินการต่อ'],
  tasks: ['งานและปัญหาหน้างาน', 'มอบหมาย แตกงานย่อย ส่งตรวจ ส่งคืนพร้อมเหตุผล และประสานข้ามฝ่าย'],
  docs: ['การประชุมและศูนย์เอกสาร', 'แปลงมติเป็นงานป้องกันซ้ำ ค้นเอกสารตามสิทธิ์ และติดตามหนังสือขอใช้สนาม'],
  athletes: ['ทะเบียนนักกีฬา โควตา และการเปลี่ยนตัว', 'แยกชนิดกีฬาจากประเภท ตรวจโควตาตัวแทนมหาวิทยาลัย และอัปเดตรายชื่อสนาม'],
  schedule: ['จัดสายแข่งขัน ตารางเวลา และตรวจเวลาชน', 'รองรับการจัดสาย 7 คณะ 21 ประเภท กฎโรงยิมร่วม และตรวจนักกีฬาลงแข่งชนเวลา'],
  matches: ['เช็กอิน ผลแข่ง ประท้วง เหรียญ และประกวด', 'รับรองผลทางการโดยฝ่ายกีฬา ชี้ขาดข้อประท้วงร้ายแรง และรวมคะแนนประกวด'],
  venues: ['สนาม การตรวจรับพื้นที่ และอุปกรณ์', 'แยกการจองพื้นที่จากการตรวจรับ ส่งมอบอุปกรณ์แบบยืนยันยอดจริง และติดตามคืน'],
  show: ['คิววันงาน พิธีกร รางวัล และโสตทัศนูปกรณ์', 'แยกการรับทราบออกจากความพร้อม ปรับเวลาคิวพร้อมข้อความประกาศ และผูกสคริปต์กับกิจกรรม'],
  support: ['สวัสดิการและจุดปฐมพยาบาล', 'ติดตามยอดจัดส่งและส่วนต่างสวัสดิการ และประสานจุดพยาบาลโดยคุ้มครองความเป็นส่วนตัว'],
  pr: ['ประชาสัมพันธ์และสื่อเผยแพร่', 'นำผลรับรองทางการไปเผยแพร่ และแจ้งเตือนทันทีเมื่อข้อมูลต้นทางเปลี่ยน'],
  public: ['ชงโคเกมส์ 2569 — หน้าผู้ชมทั่วไป', 'ตารางแข่งขันที่ประกาศแล้ว คะแนนสด ผลรับรองทางการ เหรียญรางวัล และข่าวประชาสัมพันธ์'],
};

const PROTEST_ROLES = ['president', 'director', 'sports_lead', 'field_staff', 'club', 'admin_year'];

const state = {
  bootstrap: null,
  route: 'dashboard',
  routeParams: {},
  loading: false,
  pendingReload: false,
};

let lastAppliedHash = '';

function cleanParams(params = {}) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && String(v) !== '') {
      out[k] = String(v);
    }
  }
  return out;
}

function parseHash(hashStr) {
  const raw = String(hashStr || '').replace(/^#/, '').trim();
  if (!raw) return { route: null, params: {} };
  const qIdx = raw.indexOf('?');
  const route = (qIdx >= 0 ? raw.slice(0, qIdx) : raw).trim();
  const params = {};
  if (qIdx >= 0) {
    const sp = new URLSearchParams(raw.slice(qIdx + 1));
    for (const [k, v] of sp.entries()) {
      if (v !== '') params[k] = v;
    }
  }
  return { route: VIEW_META[route] ? route : null, params };
}

function buildHash(route, params = {}) {
  const cleaned = cleanParams(params);
  const qs = new URLSearchParams(cleaned).toString();
  return qs ? `#${route}?${qs}` : `#${route}`;
}

function syncHash(route, params = {}, replace = false) {
  const targetHash = buildHash(route, params);
  lastAppliedHash = targetHash;
  if (window.location.hash !== targetHash) {
    if (replace) {
      window.history.replaceState(null, '', targetHash);
    } else {
      window.location.hash = targetHash;
    }
  }
}

function canSeeNavItem(item, role) {
  if (item.all) return true;
  const isStaff = !['public', 'club', 'judge'].includes(role);
  if (item.staffOnly) return isStaff;
  if (item.roles) return item.roles.includes(role);
  return true;
}

function defaultRouteForRole(role) {
  if (role === 'public') return 'public';
  if (role === 'club') return 'athletes';
  if (role === 'judge') return 'matches';
  return 'dashboard';
}

function defaultParamsForRole(route, role) {
  if (route === 'matches' && role === 'judge') return { tab: 'contests' };
  return {};
}

function resolveRouteForRole(route, params, role, { isRoleChange = false, prevRole = null } = {}) {
  const allItems = NAV_GROUPS.flatMap((g) => g.items);
  const currentItem = allItems.find((i) => i.id === route);

  if (!currentItem || !canSeeNavItem(currentItem, role)) {
    const nextRoute = defaultRouteForRole(role);
    return { route: nextRoute, params: defaultParamsForRole(nextRoute, role) };
  }

  if (isRoleChange && prevRole === 'public' && role !== 'public' && route === 'public') {
    const nextRoute = defaultRouteForRole(role);
    return { route: nextRoute, params: defaultParamsForRole(nextRoute, role) };
  }

  const nextParams = cleanParams(params);

  if (route === 'matches') {
    if (nextParams.tab === 'protests' && !PROTEST_ROLES.includes(role)) {
      if (role === 'judge') nextParams.tab = 'contests';
      else delete nextParams.tab;
    }
    if (role === 'judge' && !nextParams.tab) {
      nextParams.tab = 'contests';
    }
  }

  if (isRoleChange) {
    if (route === 'tasks') {
      delete nextParams.department_id;
      delete nextParams.status;
    } else if (route === 'docs') {
      delete nextParams.department_id;
      delete nextParams.q;
    }
  }

  return { route, params: nextParams };
}

function isFormInProgress() {
  const modalRoot = document.getElementById('modal-root');
  if (modalRoot && !modalRoot.classList.contains('hidden')) return true;
  if (document.getElementById('checkin-camera-active')) return true;
  if (document.querySelector('[data-dirty="1"]')) return true;
  if (document.getElementById('checkin-station-root')) return true;
  const appContent = document.getElementById('app-content');
  const active = document.activeElement;
  if (active && appContent && appContent.contains(active)) {
    const tag = active.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || active.isContentEditable || Boolean(active.closest('form'))) {
      return true;
    }
  }
  const docSearch = document.getElementById('doc-search');
  if (docSearch && docSearch.value !== (state.routeParams.q || '')) {
    return true;
  }
  return false;
}

function formatRoleOption(u, faculties) {
  if (u.role === 'public') return u.role_label;
  if (u.role === 'club') {
    const fac = u.faculty_id ? faculties.find((f) => f.id === u.faculty_id) : null;
    const clubLabel = u.title || (fac ? `สโมสร${fac.short_name} (สี${fac.color_name})` : u.role_label);
    return `${clubLabel} — ${u.full_name}`;
  }
  return `${u.role_label} — ${u.full_name}`;
}

function renderNav() {
  const role = state.bootstrap.user.role;
  const navEl = document.getElementById('sidebar-nav');
  navEl.innerHTML = NAV_GROUPS.map((g) => {
    const visible = g.items.filter((it) => canSeeNavItem(it, role));
    if (!visible.length) return '';
    return `
      <div class="nav-section-label">${esc(g.label)}</div>
      ${visible.map((it) => `
        <button class="nav-item ${state.route === it.id ? 'active' : ''}" type="button" data-route="${esc(it.id)}">
          ${icon(it.icon, 17)}
          <span>${esc(it.label)}</span>
        </button>
      `).join('')}
    `;
  }).join('');

  navEl.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeMobileDrawer();
      navigate(btn.dataset.route);
    });
  });

  // Mobile bottom quick nav
  const mobileItems = role === 'public'
    ? [
        { id: 'public', label: 'หน้าผู้ชม', icon: 'globe' },
        { id: 'schedule', label: 'ตาราง', icon: 'calendar' },
      ]
    : role === 'club'
      ? [
          { id: 'athletes', label: 'นักกีฬา', icon: 'users' },
          { id: 'schedule', label: 'ตาราง', icon: 'calendar' },
          { id: 'matches', label: 'ผลแข่ง', icon: 'trophy' },
          { id: 'public', label: 'หน้าผู้ชม', icon: 'globe' },
        ]
      : role === 'judge'
        ? [
            { id: 'matches', label: 'ให้คะแนน', icon: 'trophy' },
            { id: 'schedule', label: 'ตาราง', icon: 'calendar' },
            { id: 'public', label: 'หน้าผู้ชม', icon: 'globe' },
          ]
        : [
            { id: 'dashboard', label: 'ภาพรวม', icon: 'home' },
            { id: 'tasks', label: 'งาน', icon: 'tasks' },
            { id: 'matches', label: 'ผลแข่ง', icon: 'trophy' },
            { id: 'show', label: 'คิววันงาน', icon: 'clock' },
            { id: 'venues', label: 'สนาม', icon: 'box' },
          ];

  const mNav = document.getElementById('mobile-bottom-nav');
  mNav.style.gridTemplateColumns = `repeat(${mobileItems.length}, 1fr)`;
  mNav.innerHTML = mobileItems.map((it) => `
    <button class="mobile-nav-btn ${state.route === it.id ? 'active' : ''}" type="button" data-mroute="${esc(it.id)}">
      ${icon(it.icon, 19)}
      <span>${esc(it.label)}</span>
    </button>
  `).join('');
  mNav.querySelectorAll('[data-mroute]').forEach((b) => {
    b.addEventListener('click', () => navigate(b.dataset.mroute));
  });
}

function renderIdentity() {
  const { user, demo_users, faculties, notifications } = state.bootstrap;
  document.getElementById('active-user-name').textContent = user.full_name;
  document.getElementById('active-user-scope').textContent = user.title || user.role_label;
  document.getElementById('topbar-role-pill').textContent = user.role === 'club' ? (user.title || user.role_label) : user.role_label;

  const sel = document.getElementById('role-switcher');
  sel.innerHTML = demo_users.map((u) => `
    <option value="${esc(u.id)}" ${u.id === user.id ? 'selected' : ''}>${esc(formatRoleOption(u, faculties || []))}</option>
  `).join('');

  const unread = notifications.filter((n) => !n.is_read).length;
  const badge = document.getElementById('notif-badge');
  badge.textContent = String(unread);
  badge.classList.toggle('hidden', unread === 0);

  document.getElementById('last-sync-time').textContent = `อัปเดตล่าสุด ${fmtTime24(state.bootstrap.server_time)}`;
}

async function setParams(nextParams = {}, { replace = false, rerender = true } = {}) {
  const role = state.bootstrap?.user?.role;
  const resolved = role
    ? resolveRouteForRole(state.route, nextParams, role)
    : { route: state.route, params: cleanParams(nextParams) };
  state.route = resolved.route;
  state.routeParams = resolved.params;
  syncHash(state.route, state.routeParams, replace);
  if (rerender) {
    await renderCurrentView();
  }
}

async function renderCurrentView() {
  const content = document.getElementById('app-content');
  const [title, sub] = VIEW_META[state.route] || VIEW_META.dashboard;
  document.getElementById('page-title').textContent = title;
  document.getElementById('page-subtitle').textContent = sub;

  const ctx = {
    user: state.bootstrap.user,
    bootstrap: state.bootstrap,
    navigate,
    setParams,
    reload: loadAll,
  };

  try {
    if (state.route === 'dashboard') await renderDashboard(content, ctx);
    else if (state.route === 'tasks') await renderTasks(content, ctx, state.routeParams);
    else if (state.route === 'docs') await renderDocs(content, ctx, state.routeParams);
    else if (state.route === 'athletes') await renderAthletes(content, ctx, state.routeParams);
    else if (state.route === 'schedule') await renderSchedule(content, ctx, state.routeParams);
    else if (state.route === 'matches') await renderMatches(content, ctx, state.routeParams);
    else if (state.route === 'venues') await renderVenuesEquipment(content, ctx, state.routeParams);
    else if (state.route === 'show') await renderShowOps(content, ctx, state.routeParams);
    else if (state.route === 'support') await renderSupport(content, ctx, state.routeParams);
    else if (state.route === 'pr') await renderPr(content, ctx);
    else if (state.route === 'public') await renderPublic(content, ctx);
    else await renderDashboard(content, ctx);
  } catch (err) {
    content.innerHTML = `<div class="callout callout-danger"><strong>ไม่สามารถโหลดหน้านี้ได้:</strong> ${esc(err.message)}</div>`;
  }
}

export async function navigate(route, params = {}, { replace = false } = {}) {
  const role = state.bootstrap?.user?.role;
  const resolved = role
    ? resolveRouteForRole(route, params, role)
    : { route, params: cleanParams(params) };
  state.route = resolved.route;
  state.routeParams = resolved.params;
  syncHash(state.route, state.routeParams, replace);
  renderNav();
  await renderCurrentView();
}

async function loadAll(silent = false, { isRoleChange = false, prevRole = null } = {}) {
  if (state.loading) {
    state.pendingReload = true;
    return;
  }
  state.loading = true;
  try {
    state.bootstrap = await apiGet('/api/bootstrap');
    const role = state.bootstrap.user.role;
    const resolved = resolveRouteForRole(state.route, state.routeParams, role, { isRoleChange, prevRole });
    state.route = resolved.route;
    state.routeParams = resolved.params;
    syncHash(state.route, state.routeParams, true);
    renderIdentity();
    renderNav();
    await renderCurrentView();
  } catch (err) {
    if (!silent) toast(err.message, 'error');
  } finally {
    state.loading = false;
    if (state.pendingReload) {
      state.pendingReload = false;
      if (!isFormInProgress()) {
        loadAll(true);
      }
    }
  }
}

function openMobileDrawer() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebar-backdrop').classList.remove('hidden');
}

function closeMobileDrawer() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-backdrop').classList.add('hidden');
}

function openNotificationsModal() {
  const notifs = state.bootstrap?.notifications || [];
  openModal(`การแจ้งเตือนของคุณ (${notifs.length})`, `
    <div style="font-size:12px;color:var(--ink-muted);margin-bottom:10px;">แยกสถานะ "อ่านแล้ว" ออกจาก "ทำเสร็จแล้ว" เพื่อติดตามงานค้างได้ชัดเจน</div>
    ${notifs.length ? notifs.map((n) => `
      <div class="item-card ${n.severity === 'urgent' ? 'highlight-urgent' : n.severity === 'warning' ? 'highlight-warn' : ''}">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
          <strong>${esc(n.title)}</strong>
          <div>
            ${n.is_read ? '<span class="badge">อ่านแล้ว</span>' : '<span class="badge badge-blue">ใหม่</span>'}
            ${n.is_resolved ? '<span class="badge badge-green">ทำเสร็จ</span>' : ''}
          </div>
        </div>
        <div style="font-size:12.5px;color:var(--ink-muted);margin:4px 0 8px;">${esc(n.message)}</div>
        <div class="btn-row">
          <button class="btn btn-primary btn-sm" data-ntf-go="${esc(n.link_module)}" data-ntf-id="${esc(n.id)}">ไปรายการนี้</button>
          ${!n.is_read ? `<button class="btn btn-sm" data-ntf-read="${esc(n.id)}">อ่านแล้ว</button>` : ''}
          ${!n.is_resolved ? `<button class="btn btn-sm" data-ntf-done="${esc(n.id)}">ทำเสร็จแล้ว</button>` : ''}
        </div>
      </div>
    `).join('') : '<div class="empty-box">ไม่มีการแจ้งเตือนในขณะนี้</div>'}
  `, (body, close) => {
    body.querySelectorAll('[data-ntf-go]').forEach((b) => {
      b.addEventListener('click', async () => {
        try { await apiPost(`/api/notifications/${b.dataset.ntfId}/read`, {}); } catch {}
        close();
        const mod = b.dataset.ntfGo === 'equipment' ? 'venues' : b.dataset.ntfGo === 'medical' ? 'support' : b.dataset.ntfGo;
        const p = b.dataset.ntfGo === 'equipment' ? { tab: 'equipment' } : b.dataset.ntfGo === 'medical' ? { tab: 'medical' } : {};
        await navigate(mod, p);
      });
    });
    body.querySelectorAll('[data-ntf-read]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiPost(`/api/notifications/${b.dataset.ntfRead}/read`, {});
        close();
        await loadAll(true);
      });
    });
    body.querySelectorAll('[data-ntf-done]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiPost(`/api/notifications/${b.dataset.ntfDone}/resolve`, {});
        close();
        await loadAll(true);
      });
    });
  });
}

// Init
document.getElementById('notif-icon').innerHTML = icon('bell', 16);
document.getElementById('refresh-icon').innerHTML = icon('refresh', 16);

document.getElementById('mobile-menu-btn').addEventListener('click', openMobileDrawer);
document.getElementById('sidebar-close-btn').addEventListener('click', closeMobileDrawer);
document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileDrawer);
document.getElementById('notif-toggle-btn').addEventListener('click', openNotificationsModal);
document.getElementById('refresh-btn').addEventListener('click', () => loadAll());

document.getElementById('role-switcher').addEventListener('change', async (e) => {
  const prevRole = state.bootstrap?.user?.role || null;
  setActiveUserId(e.target.value);
  closeMobileDrawer();
  closeModal();
  toast('สลับบทบาทเรียบร้อยแล้ว สิทธิ์และหน้าจอปรับตามบทบาทใหม่', 'success');
  await loadAll(false, { isRoleChange: true, prevRole });
});

window.addEventListener('hashchange', async () => {
  if (window.location.hash === lastAppliedHash) return;
  const parsed = parseHash(window.location.hash);
  if (!state.bootstrap) {
    if (parsed.route) {
      state.route = parsed.route;
      state.routeParams = parsed.params;
    }
    return;
  }
  const role = state.bootstrap.user.role;
  const targetRoute = parsed.route || defaultRouteForRole(role);
  const targetParams = parsed.route ? parsed.params : defaultParamsForRole(targetRoute, role);
  const resolved = resolveRouteForRole(targetRoute, targetParams, role);
  state.route = resolved.route;
  state.routeParams = resolved.params;
  syncHash(state.route, state.routeParams, true);
  closeMobileDrawer();
  renderNav();
  await renderCurrentView();
});

const initialParsed = parseHash(window.location.hash);
if (initialParsed.route) {
  state.route = initialParsed.route;
  state.routeParams = initialParsed.params;
}

// Cross-tab and real-time SSE sync (debounced 400ms, never destroys forms in progress)
let refreshDebounce = null;
subscribeLiveUpdates(() => {
  clearTimeout(refreshDebounce);
  refreshDebounce = setTimeout(() => {
    if (!isFormInProgress()) loadAll(true);
  }, 400);
});

loadAll();
