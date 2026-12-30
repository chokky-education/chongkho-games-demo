import { apiGet } from '../api.js?v=1.1.0';
import { esc, fmtDateThai, fmtTime24, facPill, statusBadge, openModal, toast } from '../ui.js?v=1.1.0';
import { icon } from '../icons.js?v=1.1.0';

function courtLineworkSvg() {
  return `
    <svg class="dash-hero-court" viewBox="0 0 960 220" preserveAspectRatio="xMaxYMid slice" fill="none" aria-hidden="true">
      <g stroke="rgba(167, 243, 208, 0.16)" stroke-width="1.25">
        <rect x="440" y="18" width="492" height="184" rx="92" />
        <rect x="456" y="34" width="460" height="152" rx="76" stroke="rgba(167, 243, 208, 0.1)" />
        <rect x="524" y="48" width="324" height="124" rx="2" />
        <line x1="686" y1="48" x2="686" y2="172" />
        <circle cx="686" cy="110" r="34" />
        <circle cx="686" cy="110" r="2.5" fill="rgba(167, 243, 208, 0.28)" stroke="none" />
        <rect x="524" y="74" width="48" height="72" />
        <rect x="524" y="92" width="18" height="36" stroke="rgba(167, 243, 208, 0.11)" />
        <path d="M572 90 A24 24 0 0 1 572 130" />
        <rect x="800" y="74" width="48" height="72" />
        <rect x="830" y="92" width="18" height="36" stroke="rgba(167, 243, 208, 0.11)" />
        <path d="M800 90 A24 24 0 0 0 800 130" />
      </g>
      <g stroke="rgba(134, 239, 172, 0.09)" stroke-width="1">
        <line x1="600" y1="18" x2="600" y2="48" />
        <line x1="772" y1="18" x2="772" y2="48" />
        <line x1="600" y1="172" x2="600" y2="202" />
        <line x1="772" y1="172" x2="772" y2="202" />
      </g>
    </svg>
  `;
}

function chevronSvg() {
  return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>';
}

function cueStatusBadge(status) {
  const map = {
    live: ['กำลังดำเนินการ', 'badge badge-green'],
    upcoming: ['คิวถัดไป', 'badge badge-blue'],
    done: ['เสร็จสิ้น', 'badge'],
    delayed: ['ล่าช้ากว่ากำหนด', 'badge badge-warn'],
  };
  const [label, cls] = map[status] || [status || '-', 'badge'];
  return `<span class="${cls}">${esc(label)}</span>`;
}

function buildPriorityQueue({ openProtests, openIssues, reviewQueue, awaitingInspections, pendingMatches }) {
  const items = [];

  for (const p of openProtests) {
    items.push({
      severity: 'danger',
      tag: p.severity === 'severe' ? 'คำร้องประท้วงร้ายแรง' : 'คำร้องประท้วง',
      badgeHtml: p.is_holding_result ? '<span class="badge badge-red">พักผลแข่งอยู่</span>' : statusBadge(p.status),
      title: p.category_label || 'คำร้องประท้วงรอพิจารณา',
      desc: p.description || '',
      meta: p.severity === 'severe' ? 'เสนอนายกองค์การนักศึกษาพิจารณา' : 'ฝ่ายกีฬาและอำนวยการตรวจสอบ',
      actionLabel: 'พิจารณาประท้วง',
      nav: 'matches',
      params: { tab: 'protests' },
    });
  }

  for (const iss of openIssues) {
    const isUrgent = iss.severity === 'urgent';
    items.push({
      severity: isUrgent ? 'danger' : 'warn',
      tag: isUrgent ? 'ปัญหาเร่งด่วน' : 'ประสานงานข้ามฝ่าย',
      badgeHtml: statusBadge(iss.status),
      title: iss.title,
      desc: iss.description || '',
      meta: [iss.contact_name, iss.contact_phone].filter(Boolean).join(' · '),
      actionLabel: 'ติดตามปัญหา',
      nav: 'tasks',
      params: { tab: 'issues' },
    });
  }

  for (const t of reviewQueue) {
    items.push({
      severity: 'brand',
      tag: 'งานรอตรวจรับ',
      badgeHtml: statusBadge(t.status),
      title: t.title,
      desc: t.description || '',
      meta: [t.department_name || t.department_short, t.assignee_name ? `ผู้ส่ง: ${t.assignee_name}` : '', t.due_date ? `กำหนด ${fmtDateThai(t.due_date)}` : ''].filter(Boolean).join(' · '),
      actionLabel: 'ตรวจรับงาน',
      nav: 'tasks',
      params: { status: 'submitted' },
    });
  }

  for (const ins of awaitingInspections) {
    items.push({
      severity: 'warn',
      tag: 'สนามรอตรวจรับ',
      badgeHtml: statusBadge(ins.status),
      title: `${ins.venue_name || 'สนามแข่งขัน'}${ins.sport_label ? ` (${ins.sport_label})` : ''}`,
      desc: 'ฝ่ายสถานที่จัดเตรียมเรียบร้อยแล้ว รอฝ่ายกีฬาเดินตรวจรับก่อนใช้งานจริง',
      meta: ins.inspection_date ? `วันที่ตรวจ: ${fmtDateThai(ins.inspection_date)}` : '',
      actionLabel: 'ไปหน้าตรวจสนาม',
      nav: 'venues',
      params: { tab: 'venues' },
    });
  }

  for (const m of pendingMatches) {
    const scoreText = (m.score_a !== null && m.score_a !== undefined && m.score_b !== null && m.score_b !== undefined)
      ? `ผลที่ส่ง: ${m.score_a}–${m.score_b}`
      : 'รอตรวจสอบและรับรองผลทางการ';
    items.push({
      severity: 'brand',
      tag: 'ผลแข่งรอรับรอง',
      badgeHtml: '<span class="badge badge-warn">รอรับรองผล</span>',
      title: `${m.category_name || 'การแข่งขัน'}${m.match_code ? ` (${m.match_code})` : ''}`,
      desc: scoreText,
      meta: m.scheduled_time ? `เวลาแข่ง ${fmtTime24(m.scheduled_time)}` : '',
      actionLabel: 'รับรองผลแข่ง',
      nav: 'matches',
      params: { tab: 'matches' },
    });
  }

  return items;
}

function renderNonStaffDashboard(container, { user, data, navigate }) {
  const isClub = user.role === 'club';
  const isJudge = user.role === 'judge';
  const standingsTop = data.standings_top || [];

  const heroTitle = isClub
    ? 'ศูนย์ประสานงานสโมสรคณะ'
    : isJudge
      ? 'พื้นที่ปฏิบัติหน้าที่กรรมการประกวด'
      : 'ภาพรวมชงโคเกมส์ 2569';
  const heroSub = isClub
    ? 'จัดการรายชื่อนักกีฬาของคณะ ติดตามตารางแข่งขัน และตรวจสอบเหรียญรางวัลทางการ'
    : isJudge
      ? 'บันทึกคะแนนการประกวดตามเกณฑ์ที่ได้รับมอบหมาย และติดตามประกาศผลทางการ'
      : 'ติดตามผลการแข่งขันและตารางเหรียญรางวัลทางการ';

  const primaryAction = isClub
    ? { label: 'จัดการรายชื่อนักกีฬา', nav: 'athletes', iconName: 'users' }
    : { label: 'เข้าหน้าคะแนนและผลแข่ง', nav: 'matches', iconName: 'trophy' };

  const shortcuts = isClub
    ? [
        { iconName: 'users', title: 'ส่งและตรวจสอบรายชื่อนักกีฬา', sub: 'จัดการโควตา เอกสาร และสถานะการตรวจสิทธิ์ของคณะ', nav: 'athletes' },
        { iconName: 'trophy', title: 'ตารางแข่ง ผลทางการ และคำร้อง', sub: 'ตรวจสอบคู่แข่งขัน ผลที่รับรองแล้ว และยื่นคำร้องตามสิทธิ์', nav: 'matches' },
        { iconName: 'calendar', title: 'กำหนดการและปฏิทินการแข่งขัน', sub: 'ดูเวลาแข่งขันและกิจกรรมกลางในแต่ละวัน', nav: 'schedule' },
        { iconName: 'globe', title: 'มุมมองผู้ชมสาธารณะ', sub: 'ดูหน้าสรุปผลและประกาศที่เผยแพร่ให้สาธารณะแล้ว', nav: 'public' },
      ]
    : [
        { iconName: 'trophy', title: 'บันทึกและตรวจสอบคะแนนประกวด', sub: 'เปิดรายการประกวดที่ได้รับมอบหมายเพื่อลงคะแนน', nav: 'matches' },
        { iconName: 'calendar', title: 'กำหนดการแข่งขันและพิธีการ', sub: 'ดูตารางเวลาการประกวดและกิจกรรมหลัก', nav: 'schedule' },
        { iconName: 'globe', title: 'มุมมองผู้ชมสาธารณะ', sub: 'ดูตารางเหรียญและประกาศทางการล่าสุด', nav: 'public' },
      ];

  container.innerHTML = `
    <section class="dash-hero" aria-label="ภาพรวมบทบาท">
      ${courtLineworkSvg()}
      <div class="dash-hero-body">
        <div class="dash-hero-top">
          <span class="dash-live-pill">${esc(user.role_label)}</span>
          <span class="dash-hero-role">${esc(user.full_name)}</span>
        </div>
        <h2 class="dash-hero-title">${esc(heroTitle)}</h2>
        <div class="dash-hero-meta">
          <span class="dash-hero-stat">${esc(heroSub)}</span>
        </div>
      </div>
      <div class="dash-hero-actions">
        <button type="button" class="btn dash-hero-cta" data-nav="${primaryAction.nav}">${icon(primaryAction.iconName, 16)} ${esc(primaryAction.label)}</button>
      </div>
    </section>

    <div class="dash-secondary-grid">
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('trophy', 17)} สรุปเหรียญรางวัลทางการ</h2>
            <div class="panel-sub">อันดับคะแนนสะสมจากผลที่รับรองแล้ว</div>
          </div>
          <button type="button" class="btn btn-sm" data-nav="matches">ตารางเหรียญเต็ม</button>
        </div>
        ${standingsTop.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>คณะ</th>
                  <th class="num-col">ทอง</th>
                  <th class="num-col">เงิน</th>
                  <th class="num-col">ทองแดง</th>
                  <th class="num-col">คะแนน</th>
                </tr>
              </thead>
              <tbody>
                ${standingsTop.map((r) => `
                  <tr>
                    <td>${facPill(r.short_name, r.color_name, r.color_hex)}</td>
                    <td class="num-col"><strong>${r.gold}</strong></td>
                    <td class="num-col">${r.silver}</td>
                    <td class="num-col">${r.bronze}</td>
                    <td class="num-col"><strong>${r.points}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="dash-empty-calm">ยังไม่มีผลเหรียญรางวัลที่ประกาศทางการ</div>'}
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('home', 17)} งานที่ดำเนินการได้</h2>
            <div class="panel-sub">ข้อมูลปฏิบัติการภายใน 9 ฝ่ายจำกัดเฉพาะทีมงานผู้จัด</div>
          </div>
        </div>
        <div class="dash-action-list">
          ${shortcuts.map((s) => `
            <button type="button" class="dash-action-row" data-nav="${s.nav}">
              <span class="dash-action-main">
                <span class="dash-action-icon">${icon(s.iconName, 16)}</span>
                <span>
                  <div class="dash-action-title">${esc(s.title)}</div>
                  <div class="dash-action-sub">${esc(s.sub)}</div>
                </span>
              </span>
              ${chevronSvg()}
            </button>
          `).join('')}
        </div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
}

export async function renderDashboard(container, ctx) {
  const { user, navigate } = ctx;
  if (user.role === 'public') {
    navigate('public');
    return;
  }

  const data = await apiGet('/api/dashboard');
  const myTasks = data.my_tasks || [];
  const myReturned = data.my_returned || [];
  const reviewQueue = data.review_queue || [];
  const urgentIssues = data.urgent_issues || [];
  const openIssues = data.open_issues || [];
  const awaitingInspections = data.awaiting_inspections || [];
  const pendingMatches = data.pending_matches || [];
  const myPendingTransfers = data.my_pending_transfers || [];
  const allPendingTransfers = Number(data.all_pending_transfers_count || 0);
  const openProtests = data.open_protests || [];
  const unreadyCues = data.unready_cues || [];
  const deptSummary = data.dept_summary || [];
  const standingsTop = data.standings_top || [];
  const medicalSummary = data.medical_summary || [];

  const isNonStaff = ['club', 'judge'].includes(user.role) || (deptSummary.length === 0 && unreadyCues.length === 0);
  if (isNonStaff) {
    renderNonStaffDashboard(container, { user, data, navigate });
    return;
  }

  const isExec = ['director', 'president', 'admin_year'].includes(user.role);
  const activeCue = unreadyCues.find((c) => c.status === 'live') || unreadyCues[0] || null;
  const activeCueReady = activeCue ? Math.max(0, activeCue.required_count - activeCue.not_ready_depts.length) : 0;

  // KPI 1: Single primary metric + contextual secondary line (no slash numbers)
  let kpi1;
  if (myReturned.length > 0) {
    kpi1 = {
      label: 'งานส่งคืนแก้ไข',
      value: myReturned.length,
      context: `คิวรอตรวจรับ ${reviewQueue.length} งาน`,
      tone: 'tone-danger',
      iconName: 'tasks',
      nav: 'tasks',
      params: { status: 'returned' },
    };
  } else if (reviewQueue.length > 0) {
    kpi1 = {
      label: 'งานรอตรวจรับ',
      value: reviewQueue.length,
      context: `งานส่งคืนของคุณ ${myReturned.length} งาน`,
      tone: 'tone-brand',
      iconName: 'tasks',
      nav: 'tasks',
      params: { status: 'submitted' },
    };
  } else {
    kpi1 = {
      label: 'งานในความรับผิดชอบ',
      value: myTasks.length,
      context: 'ไม่มีงานส่งคืนหรือค้างตรวจ',
      tone: '',
      iconName: 'tasks',
      nav: 'tasks',
      params: {},
    };
  }

  const kpi2 = urgentIssues.length > 0
    ? {
        label: 'ปัญหาเร่งด่วน',
        value: urgentIssues.length,
        context: `เปิดอยู่ทั้งหมด ${openIssues.length} เรื่อง`,
        tone: 'tone-danger',
        iconName: 'alert',
        nav: 'tasks',
        params: { tab: 'issues' },
      }
    : {
        label: 'ปัญหาที่เปิดอยู่',
        value: openIssues.length,
        context: 'ไม่มีเหตุเร่งด่วนในขณะนี้',
        tone: openIssues.length > 0 ? 'tone-warn' : '',
        iconName: 'alert',
        nav: 'tasks',
        params: { tab: 'issues' },
      };

  const kpi3 = {
    label: 'สนามรอตรวจรับ',
    value: awaitingInspections.length,
    context: `ผลแข่งรอรับรอง ${pendingMatches.length} คู่`,
    tone: awaitingInspections.length > 0 ? 'tone-warn' : '',
    iconName: 'map',
    nav: 'venues',
    params: { tab: 'venues' },
  };

  const kpi4 = myPendingTransfers.length > 0
    ? {
        label: 'อุปกรณ์รอคุณรับมอบ',
        value: myPendingTransfers.length,
        context: `ค้างรับทั้งระบบ ${allPendingTransfers} รายการ`,
        tone: 'tone-brand',
        iconName: 'box',
        nav: 'venues',
        params: { tab: 'equipment' },
      }
    : {
        label: 'อุปกรณ์รอรับมอบ',
        value: allPendingTransfers,
        context: `ถึงคุณโดยตรง ${myPendingTransfers.length} รายการ`,
        tone: '',
        iconName: 'box',
        nav: 'venues',
        params: { tab: 'equipment' },
      };

  const kpis = [kpi1, kpi2, kpi3, kpi4];

  // Priority queue for left panel when user has no personal tasks
  const priorityItems = buildPriorityQueue({
    openProtests,
    openIssues,
    reviewQueue,
    awaitingInspections,
    pendingMatches,
  });

  // Sort personal tasks: returned first, overdue next, then submitted/in_progress
  const sortedMyTasks = [...myTasks].sort((a, b) => {
    const rank = (t) => (t.status === 'returned' ? 0 : t.is_overdue ? 1 : t.status === 'submitted' ? 2 : t.status === 'in_progress' ? 3 : 4);
    return rank(a) - rank(b);
  });

  const totalTasksAll = deptSummary.reduce((sum, d) => sum + Number(d.total_tasks || 0), 0);
  const totalTasksDone = deptSummary.reduce((sum, d) => sum + Number(d.done_tasks || 0), 0);

  container.innerHTML = `
    <!-- Compact Dark Forest Green Current Cue Hero -->
    <section class="dash-hero" aria-label="คิววันงานปัจจุบัน">
      ${courtLineworkSvg()}
      <div class="dash-hero-body">
        <div class="dash-hero-top">
          ${activeCue ? `
            <span class="dash-live-pill">
              ${activeCue.status === 'live' ? '<span class="dash-live-dot" aria-hidden="true"></span>' : ''}
              ${activeCue.status === 'live' ? 'คิวกำลังดำเนินการ' : 'คิวถัดไป'} · ${esc(activeCue.estimated_time)} น.
            </span>
          ` : '<span class="dash-live-pill">ศูนย์ปฏิบัติการวันงาน</span>'}
          <span class="dash-hero-role">${esc(user.role_label)} · ${esc(user.full_name)}</span>
        </div>
        <h2 class="dash-hero-title">
          ${activeCue ? esc(activeCue.title) : 'ตารางคิววันงานชงโคเกมส์ 2569'}
        </h2>
        <div class="dash-hero-meta">
          ${activeCue ? `
            <span class="dash-hero-stat">พร้อมแล้ว <strong>${activeCueReady}/${activeCue.required_count}</strong> ฝ่าย</span>
            ${activeCue.not_acked_depts.length ? `<span class="dash-hero-stat is-alert">ยังไม่รับทราบ ${activeCue.not_acked_depts.length} ฝ่าย</span>` : '<span class="dash-hero-stat">รับทราบครบทุกฝ่าย</span>'}
            ${activeCue.not_ready_depts.length ? `<span class="dash-hero-stat">รอความพร้อม ${activeCue.not_ready_depts.length} ฝ่าย</span>` : ''}
          ` : '<span class="dash-hero-stat">ตรวจสอบความพร้อมและลำดับคิวได้จากกระดานคิวสด</span>'}
        </div>
      </div>
      <div class="dash-hero-actions">
        <button type="button" class="btn dash-hero-cta" data-nav="show">${icon('clock', 16)} ดูคิววันงานสด</button>
      </div>
    </section>

    <!-- 4 Single-Metric KPI Tiles (2x2 compact on mobile) -->
    <section class="dash-kpi-grid" aria-label="ตัวชี้วัดสำคัญ">
      ${kpis.map((k, idx) => `
        <button type="button" class="dash-kpi ${k.tone}" data-kpi-idx="${idx}">
          <div class="dash-kpi-top">
            <span class="dash-kpi-label">${esc(k.label)}</span>
            <span class="dash-kpi-icon">${icon(k.iconName, 16)}</span>
          </div>
          <div class="dash-kpi-num">${k.value}</div>
          <div class="dash-kpi-context">${esc(k.context)}</div>
        </button>
      `).join('')}
    </section>

    <!-- First-Screen Core Split: Actionable Work / Priority Queue + 9-Department Progress -->
    <div class="dash-primary-grid">
      <section class="panel">
        ${sortedMyTasks.length ? `
          <div class="panel-head">
            <div>
              <h2 class="panel-title">${icon('tasks', 17)} งานในความรับผิดชอบของฉัน <span class="badge">${sortedMyTasks.length}</span></h2>
              <div class="panel-sub">เรียงงานส่งคืนและงานใกล้กำหนดขึ้นก่อน</div>
            </div>
            <button type="button" class="btn btn-sm" data-nav="tasks">จัดการงานทั้งหมด</button>
          </div>
          ${openProtests.length ? `
            <div class="dash-protest-strip">
              <span><strong>คำร้องประท้วงรอพิจารณา ${openProtests.length} รายการ</strong> — ${esc(openProtests[0].category_label || '')}</span>
              <button type="button" class="btn btn-danger btn-sm" data-nav="matches">พิจารณา</button>
            </div>
          ` : ''}
          <div class="dash-queue-list">
            ${sortedMyTasks.slice(0, 6).map((t) => `
              <div class="dash-queue-item ${t.status === 'returned' ? 'sev-danger' : t.is_overdue ? 'sev-warn' : ''}">
                <div class="dash-queue-head">
                  <div class="dash-queue-title">${esc(t.title)}</div>
                  ${statusBadge(t.status)}
                </div>
                ${t.return_reason ? `<div class="dash-queue-desc" style="color:var(--danger);">เหตุผลที่ส่งคืน: ${esc(t.return_reason)}</div>` : ''}
                <div class="dash-queue-foot">
                  <span>
                    ${esc(t.department_short || '')} · กำหนด ${t.due_date ? fmtDateThai(t.due_date) : 'รอกำหนด'} · คืบหน้า ${t.progress_pct}%
                    ${t.is_overdue ? ' · <strong style="color:var(--danger);">ล่าช้า</strong>' : t.is_stale ? ' · <strong style="color:var(--warn);">ไม่อัปเดต</strong>' : ''}
                  </span>
                  <button type="button" class="dash-inline-link" data-dept-filter="${esc(t.department_id || '')}">เปิดงาน ${chevronSvg()}</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="panel-head">
            <div>
              <h2 class="panel-title">${icon('alert', 17)} รายการที่ต้องติดตามเร่งด่วน <span class="badge">${priorityItems.length}</span></h2>
              <div class="panel-sub">รวมคำร้องประท้วง ปัญหาหน้างาน งานรอตรวจ และสนามรอรับรอง</div>
            </div>
            <button type="button" class="btn btn-sm" data-nav-issues="1">ดูปัญหาทั้งหมด</button>
          </div>
          ${priorityItems.length ? `
            <div class="dash-queue-list">
              ${priorityItems.slice(0, 6).map((item, idx) => `
                <div class="dash-queue-item sev-${item.severity}">
                  <div class="dash-queue-head">
                    <div class="dash-queue-title">${esc(item.title)}</div>
                    ${item.badgeHtml}
                  </div>
                  ${item.desc ? `<div class="dash-queue-desc">${esc(item.desc)}</div>` : ''}
                  <div class="dash-queue-foot">
                    <span><strong>${esc(item.tag)}</strong>${item.meta ? ` · ${esc(item.meta)}` : ''}</span>
                    <button type="button" class="dash-inline-link" data-priority-idx="${idx}">${esc(item.actionLabel)} ${chevronSvg()}</button>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<div class="dash-empty-calm">ขณะนี้ไม่มีรายการค้างเร่งด่วนในระบบ</div>'}
        `}
      </section>

      <!-- 9 Departments Compact Progress List -->
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('users', 17)} ความคืบหน้างาน 9 ฝ่าย</h2>
            <div class="panel-sub">ผ่านตรวจรับแล้ว ${totalTasksDone} จาก ${totalTasksAll} งาน · กดที่ฝ่ายเพื่อดูงานจริง</div>
          </div>
          <button type="button" class="btn btn-sm" data-nav="tasks">มอบหมายงาน</button>
        </div>
        <div class="dept-prog-list">
          ${deptSummary.map((d) => {
            const total = Number(d.total_tasks || 0);
            const done = Number(d.done_tasks || 0);
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const hasAlert = d.returned_tasks > 0 || d.overdue_tasks > 0 || d.open_issues > 0;
            const barClass = total === 0 ? 'is-empty' : (hasAlert && pct < 100 ? 'is-warn' : '');
            return `
              <button type="button" class="dept-prog-row" data-dept-filter="${esc(d.id)}">
                <div class="dept-prog-top">
                  <span class="dept-prog-ident">
                    <span class="dept-num">${d.order_no}</span>
                    <span class="dept-name">${esc(d.name)}</span>
                  </span>
                  <span class="dept-flags">
                    ${d.returned_tasks ? `<span class="dept-flag is-red">ส่งคืน ${d.returned_tasks}</span>` : ''}
                    ${d.overdue_tasks ? `<span class="dept-flag is-red">ล่าช้า ${d.overdue_tasks}</span>` : ''}
                    ${d.stale_tasks ? `<span class="dept-flag is-warn">ไม่อัปเดต ${d.stale_tasks}</span>` : ''}
                    ${d.open_issues ? `<span class="dept-flag is-red">ปัญหา ${d.open_issues}</span>` : ''}
                  </span>
                  <span class="dept-prog-right">
                    <span>${total > 0 ? `${done}/${total}` : 'ยังไม่มีงาน'}</span>
                    ${chevronSvg()}
                  </span>
                </div>
                <div class="dept-prog-bar-wrap">
                  <div class="dept-bar-track" aria-hidden="true">
                    <div class="dept-bar-fill ${barClass}" style="width:${pct}%"></div>
                  </div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    </div>

    <!-- Below the Fold: Live Cue Timeline & Published Standings -->
    <div class="dash-secondary-grid">
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('clock', 17)} ลำดับคิววันงานและความพร้อมรายฝ่าย</h2>
            <div class="panel-sub">แยกสถานะการรับทราบคิวกับความพร้อมจริงของแต่ละฝ่าย</div>
          </div>
          <button type="button" class="btn btn-sm" data-nav="show">เปิดกระดานคิว</button>
        </div>
        ${unreadyCues.length ? `
          <div class="dash-cue-list">
            ${unreadyCues.map((c) => {
              const readyCount = Math.max(0, c.required_count - c.not_ready_depts.length);
              return `
                <div class="dash-cue-row ${c.status === 'live' ? 'is-live' : ''}">
                  <div class="dash-cue-time">${esc(c.estimated_time)} น.</div>
                  <div class="dash-cue-content">
                    <div class="dash-cue-head">
                      <div class="dash-cue-title">${esc(c.title)} <span class="badge">v${c.version}</span></div>
                      ${cueStatusBadge(c.status)}
                    </div>
                    <div class="meta-row">
                      <span>พร้อมแล้ว ${readyCount}/${c.required_count} ฝ่าย</span>
                      <span style="color:${c.not_acked_depts.length ? 'var(--danger)' : 'var(--brand)'};">ยังไม่รับทราบ ${c.not_acked_depts.length} ฝ่าย</span>
                      <span style="color:${c.not_ready_depts.length ? 'var(--warn)' : 'var(--brand)'};">ยังไม่พร้อม ${c.not_ready_depts.length} ฝ่าย</span>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : '<div class="dash-empty-calm">ยังไม่มีรายการคิววันงาน</div>'}
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('trophy', 17)} สรุปเหรียญรางวัลทางการ</h2>
            <div class="panel-sub">เฉพาะผลการแข่งขันที่ผ่านการรับรองแล้ว</div>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-sm" data-nav="matches">ตารางเต็ม</button>
            <button type="button" class="btn btn-sm" data-nav="public">${icon('globe', 14)} มุมมองผู้ชม</button>
          </div>
        </div>
        ${standingsTop.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>คณะ</th>
                  <th class="num-col">ทอง</th>
                  <th class="num-col">เงิน</th>
                  <th class="num-col">ทองแดง</th>
                  <th class="num-col">คะแนน</th>
                </tr>
              </thead>
              <tbody>
                ${standingsTop.map((r) => `
                  <tr>
                    <td>${facPill(r.short_name, r.color_name, r.color_hex)}</td>
                    <td class="num-col"><strong>${r.gold}</strong></td>
                    <td class="num-col">${r.silver}</td>
                    <td class="num-col">${r.bronze}</td>
                    <td class="num-col"><strong>${r.points}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="dash-empty-calm">ยังไม่มีผลเหรียญรางวัลที่ประกาศทางการ</div>'}
      </section>
    </div>

    <!-- Below the Fold: Medical Readiness & Secondary Alerts / Governance Controls -->
    <div class="dash-secondary-grid">
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('heart', 17)} ความพร้อมจุดพยาบาล</h2>
            <div class="panel-sub">แสดงเฉพาะสถานะกำลังคนและช่องทางติดต่อฉุกเฉิน</div>
          </div>
          <button type="button" class="btn btn-sm" data-nav="support">พยาบาลและสวัสดิการ</button>
        </div>
        ${medicalSummary.length ? medicalSummary.map((ms) => `
          <div class="item-card ${ms.needs_backup ? 'highlight-urgent' : ''}">
            <div class="dash-queue-head">
              <strong>${esc(ms.name)}</strong>
              ${statusBadge(ms.readiness_status)}
            </div>
            <div class="meta-row">
              <span>กำลังคน ${ms.staff_count} คน</span>
              <span>วิทยุ <strong>${esc(ms.radio_channel)}</strong></span>
              <span>โทร <a data-demo="${esc(ms.phone)}">${esc(ms.phone)}</a></span>
            </div>
          </div>
        `).join('') : '<div class="dash-empty-calm">ยังไม่มีข้อมูลจุดพยาบาล</div>'}
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('shield', 17)} การแจ้งเตือนและเครื่องมือควบคุม</h2>
            <div class="panel-sub">รายละเอียดคำร้อง ประวัติการแก้ไข และลิงก์เผยแพร่สาธารณะ</div>
          </div>
        </div>

        ${openProtests.length ? `
          <div class="dash-queue-list" style="margin-bottom:10px;">
            ${openProtests.map((p) => `
              <div class="dash-queue-item sev-danger">
                <div class="dash-queue-head">
                  <div class="dash-queue-title">${esc(p.category_label)}</div>
                  ${p.is_holding_result ? '<span class="badge badge-red">พักผลแข่งอยู่</span>' : statusBadge(p.status)}
                </div>
                <div class="dash-queue-desc">${esc(p.description)}</div>
                <div class="dash-queue-foot">
                  <span>${p.severity === 'severe' ? 'เรื่องร้ายแรง · นายกองค์การนักศึกษา' : 'คำร้องทั่วไป'}</span>
                  <button type="button" class="dash-inline-link" data-nav="matches">จัดการคำร้อง ${chevronSvg()}</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="dash-action-list">
          ${isExec ? `
            <button type="button" class="dash-action-row" id="btn-view-audit">
              <span class="dash-action-main">
                <span class="dash-action-icon">${icon('shield', 16)}</span>
                <span>
                  <div class="dash-action-title">ประวัติการแก้ไขและการอนุมัติ</div>
                  <div class="dash-action-sub">ตรวจสอบบันทึกการเปลี่ยนแปลงรายการสำคัญทั้งระบบ</div>
                </span>
              </span>
              ${chevronSvg()}
            </button>
          ` : ''}
          <button type="button" class="dash-action-row" data-nav="public">
            <span class="dash-action-main">
              <span class="dash-action-icon">${icon('globe', 16)}</span>
              <span>
                <div class="dash-action-title">เปิดหน้ามุมมองผู้ชมสาธารณะ</div>
                <div class="dash-action-sub">ดูตารางเหรียญและประกาศทางการตามที่ผู้ชมมองเห็นจริง</div>
              </span>
            </span>
            ${chevronSvg()}
          </button>
          <button type="button" class="dash-action-row" data-nav="tasks">
            <span class="dash-action-main">
              <span class="dash-action-icon">${icon('tasks', 16)}</span>
              <span>
                <div class="dash-action-title">จัดการงานและปัญหาทั้ง 9 ฝ่าย</div>
                <div class="dash-action-sub">ติดตามงานค้าง มอบหมายงานใหม่ หรือบันทึกปัญหาหน้างาน</div>
              </span>
            </span>
            ${chevronSvg()}
          </button>
        </div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
  container.querySelectorAll('[data-dept-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const deptId = btn.dataset.deptFilter;
      navigate('tasks', deptId ? { department_id: deptId } : {});
    });
  });
  container.querySelectorAll('[data-nav-issues]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('tasks', { tab: 'issues' }));
  });
  container.querySelectorAll('[data-kpi-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = kpis[Number(btn.dataset.kpiIdx)];
      if (k) navigate(k.nav, k.params || {});
    });
  });
  container.querySelectorAll('[data-priority-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = priorityItems[Number(btn.dataset.priorityIdx)];
      if (item) navigate(item.nav, item.params || {});
    });
  });

  const auditBtn = container.querySelector('#btn-view-audit');
  if (auditBtn) {
    auditBtn.addEventListener('click', async () => {
      try {
        const res = await apiGet('/api/audit-logs');
        openModal('ประวัติการแก้ไขและการอนุมัติ', `
          <div class="table-wrap">
            <table>
              <thead><tr><th>เวลา</th><th>ผู้ทำรายการ</th><th>การกระทำ</th><th>เป้าหมาย</th><th>เหตุผล</th></tr></thead>
              <tbody>
                ${res.logs.length ? res.logs.map((l) => `
                  <tr>
                    <td>${fmtTime24(l.created_at)}</td>
                    <td><strong>${esc(l.actor_name)}</strong><div style="font-size:11px;color:var(--ink-soft);">${esc(l.actor_role)}</div></td>
                    <td><code>${esc(l.action)}</code></td>
                    <td>${esc(l.entity_type)}:${esc(l.entity_id)}</td>
                    <td>${esc(l.reason || '-')}</td>
                  </tr>
                `).join('') : '<tr><td colspan="5">ยังไม่มีบันทึก</td></tr>'}
              </tbody>
            </table>
          </div>
        `);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }
}
