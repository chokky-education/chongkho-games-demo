import { apiGet, apiPost } from '../api.js?v=1.1.0';
import { esc, fmtDateThai, facPill, statusBadge, openModal, toast } from '../ui.js?v=1.1.0';
import { icon } from '../icons.js?v=1.1.0';

let activeCleanup = null;

function stopPreviousStation() {
  if (typeof activeCleanup === 'function') {
    try { activeCleanup(); } catch {}
    activeCleanup = null;
  }
}

function fmtBkkDateTime(iso) {
  if (!iso) return '-';
  const m = bangkokWallTime(iso).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (!m) return esc(iso);
  return `${fmtDateThai(m[1])} ${m[2]} น.`;
}

function fmtBkkTime(iso) {
  if (!iso) return '-';
  const m = bangkokWallTime(iso).match(/T(\d{2}:\d{2})/);
  return m ? `${m[1]} น.` : esc(iso);
}

function windowBadge(win) {
  if (!win) return '<span class="badge">ไม่มีข้อมูล</span>';
  if (win.is_open) return '<span class="badge badge-green">กำลังเปิดรับเช็กอิน</span>';
  return statusBadge(win.effective_status);
}

const METHOD_LABEL = {
  qr_camera: 'สแกน QR กล้อง',
  qr_image: 'สแกนรูป PNG',
  manual_student_id: 'ตรวจรหัสนักศึกษา',
};

const ACTION_LABEL = {
  open_now: 'เปิดเช็กอินทันที',
  close_now: 'ปิดรับเช็กอิน',
  extend: 'ขยายเวลาเช็กอิน',
  reopen: 'เปิดรับเช็กอินอีกครั้ง',
  set_window: 'กำหนดเวลาเฉพาะแมตช์',
  reset_default: 'คืนค่าเริ่มต้นชนิดกีฬา',
  reschedule_recalc: 'คำนวณใหม่อัตโนมัติหลังเลื่อนแข่ง',
  reschedule_keep_override: 'คงเวลาเฉพาะแมตช์หลังเลื่อนแข่ง (รอตรวจซ้ำ)',
};

async function copyText(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg, 'success');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast(msg, 'success');
  }
}

function decodeQrFromCanvas(canvas) {
  if (typeof window.jsQR !== 'function') return { error: 'NOT_LOADED' };
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const res = window.jsQR(imgData.data, canvas.width, canvas.height);
  return res && res.data ? { data: res.data } : { data: null };
}

function decodeQrFromImageElement(img) {
  if (typeof window.jsQR !== 'function') return { error: 'NOT_LOADED' };
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return { data: null };

  // Pass 1: full image scaled to max 1000px
  const attempts = [
    { sx: 0, sy: 0, sw: natW, sh: natH, maxDim: 1000 },
    // Pass 2: original resolution if different
    { sx: 0, sy: 0, sw: natW, sh: natH, maxDim: Math.max(natW, natH) },
    // Pass 3: lower-center crop for tall athlete pass PNG cards (QR sits in middle-lower zone)
    { sx: Math.floor(natW * 0.08), sy: Math.floor(natH * 0.30), sw: Math.floor(natW * 0.84), sh: Math.floor(natH * 0.56), maxDim: 900 },
  ];

  const c = document.createElement('canvas');
  for (const a of attempts) {
    const scale = Math.min(1, a.maxDim / Math.max(a.sw, a.sh));
    c.width = Math.max(1, Math.round(a.sw * scale));
    c.height = Math.max(1, Math.round(a.sh * scale));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, a.sx, a.sy, a.sw, a.sh, 0, 0, c.width, c.height);
    const out = decodeQrFromCanvas(c);
    if (out.data) return out;
  }
  return { data: null };
}

export async function renderCheckinStation(hostEl, ctx, params = {}) {
  stopPreviousStation();
  const { user, setParams } = ctx;
  const isClub = user.role === 'club';
  const isFieldOrSports = ['field_staff', 'sports_lead'].includes(user.role);
  const canEditSportWindows = ['sports_lead', 'director'].includes(user.role);

  let liveData;
  let sportWinData = { sport_windows: [] };
  try {
    [liveData, sportWinData] = await Promise.all([
      apiGet(`/api/checkin-live${params.date ? `?date=${encodeURIComponent(params.date)}` : ''}`),
      canEditSportWindows ? apiGet('/api/checkin-windows/sports') : Promise.resolve({ sport_windows: [] }),
    ]);
  } catch (err) {
    hostEl.innerHTML = `<div class="callout callout-danger"><strong>ไม่สามารถโหลดจุดรายงานตัวได้:</strong> ${esc(err.message)}</div>`;
    return;
  }

  const allMatches = liveData.matches || [];
  const defaultMatch = allMatches.find((m) => m.match_id === params.match_id)
    || allMatches.find((m) => m.window?.is_open)
    || allMatches.find((m) => m.match_id === 'm-fb-sf1')
    || allMatches[0]
    || null;

  let selectedMatchId = defaultMatch ? defaultMatch.match_id : '';
  let selectedDate = params.date || '';
  let currentLive = liveData;
  let currentDetail = selectedMatchId ? allMatches.find((m) => m.match_id === selectedMatchId) : null;
  let currentWindowLogs = [];
  let lookupResult = null;
  let lastLookupInput = null;
  let lineupDirty = false;
  let lineupDraft = null; // { entries: [{ athlete_id, included, role_type, jersey_no }], baseVersion }
  let cameraStream = null;
  let cameraRaf = null;
  let cameraLastScanTs = 0;
  let pollTimer = null;
  let pollInFlight = false;
  let disposed = false;

  const stopCamera = () => {
    if (cameraRaf) {
      cancelAnimationFrame(cameraRaf);
      cameraRaf = null;
    }
    if (cameraStream) {
      for (const tr of cameraStream.getTracks()) {
        try { tr.stop(); } catch {}
      }
      cameraStream = null;
    }
    const camBox = hostEl.querySelector('#scanner-camera-box');
    const toggleBtn = hostEl.querySelector('#btn-toggle-camera');
    const marker = hostEl.querySelector('#checkin-camera-active');
    if (camBox) camBox.classList.add('hidden');
    if (toggleBtn) toggleBtn.textContent = 'เปิดกล้องหลังสแกน QR';
    if (marker) marker.remove();
  };

  activeCleanup = () => {
    disposed = true;
    stopCamera();
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  hostEl.innerHTML = `
    <div id="checkin-station-root">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('shield')} ${isClub ? 'ติดตามการรายงานตัวและจัดตัวจริง/สำรองของคณะ' : 'จุดรายงานตัวนักกีฬา (QR สแกน / รูป PNG / รหัสนักศึกษา)'}</h2>
            <div class="panel-sub" id="station-sync-sub">อัปเดตสดอัตโนมัติทุก 3.5 วินาทีโดยไม่ล้างค่าที่กำลังแก้ไขหรือปิดกล้อง</div>
          </div>
          <div class="btn-row">
            ${currentLive.dates.length ? `
              <select class="input" id="chk-date-filter" style="width:auto;min-width:155px;">
                <option value="">ทุกวันแข่งขัน</option>
                ${currentLive.dates.map((d) => `<option value="${esc(d)}" ${selectedDate === d ? 'selected' : ''}>${fmtDateThai(d)}</option>`).join('')}
              </select>
            ` : ''}
            <select class="input" id="chk-match-select" style="width:auto;min-width:250px;max-width:100%;">
              ${allMatches.length ? allMatches.map((m) => `
                <option value="${esc(m.match_id)}" ${m.match_id === selectedMatchId ? 'selected' : ''}>
                  ${esc(m.match_code)} · ${esc(m.category_name)} (${m.window?.is_open ? 'เปิดเช็กอินอยู่' : fmtDateThai(m.match_date)})
                </option>
              `).join('') : '<option value="">— ยังไม่มีคู่แข่งขันที่พร้อมเช็กอิน —</option>'}
            </select>
          </div>
        </div>
        <div id="station-match-header"></div>
      </div>

      ${isFieldOrSports ? `
        <div class="grid grid-2" style="align-items:start;">
          <!-- Left: Persistent Scanner Box (NEVER wiped by 3.5s polling!) -->
          <div class="panel" id="scanner-panel">
            <div class="panel-head">
              <div>
                <h3 class="panel-title">${icon('radio')} สแกนบัตร QR หรือค้นรหัสนักศึกษา</h3>
                <div class="panel-sub">ตรวจสิทธิ์ล่าสุดจากเซิร์ฟเวอร์ทั้งตอนสแกนและตอนกดยืนยัน · เทียบใบหน้า/หลักฐานตัวจริงก่อนกดยืนยัน</div>
              </div>
            </div>

            <div class="btn-row" style="margin-bottom:10px;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-toggle-camera">เปิดกล้องหลังสแกน QR</button>
              <label class="btn btn-sm" for="input-qr-image" style="cursor:pointer;">เลือกรูปบัตร PNG เพื่อสแกน</label>
              <input type="file" id="input-qr-image" accept="image/*" class="hidden" />
            </div>

            <div id="scanner-camera-box" class="scanner-video-box hidden">
              <video id="scanner-video" playsinline muted autoplay></video>
              <div class="scanner-reticle" aria-hidden="true"></div>
            </div>
            <div id="scanner-status-line" style="font-size:12px;color:var(--ink-muted);margin-bottom:10px;">
              พร้อมสแกนด้วยกล้องหลัง หรืออัปโหลดรูปบัตร PNG (รองรับกรณีไม่มีบัตรด้วยการค้นรหัสนักศึกษาด้านล่าง)
            </div>

            <form id="form-manual-lookup" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
              <input class="input" id="manual-student-input" name="student_id" placeholder="ค้นหารหัสนักศึกษา (กรณีไม่มีบัตร/กล้องใช้ไม่ได้)" style="flex:1;min-width:190px;" />
              <button type="submit" class="btn btn-sm">ตรวจสอบสิทธิ์</button>
            </form>

            <div id="scanner-lookup-result"></div>
          </div>

          <!-- Right: Window Control & Live Overview (Updated in-place on 3.5s poll) -->
          <div class="panel">
            <div class="panel-head">
              <div>
                <h3 class="panel-title">${icon('clock')} ช่วงเวลาเช็กอินเฉพาะแมตช์ (WINDOW-01)</h3>
                <div class="panel-sub">บันทึกผู้แก้ เวลา และเหตุผลทุกครั้ง · ปิด/เปิดเช็กอินแยกจากการล็อกรายชื่อ</div>
              </div>
            </div>
            <div id="station-window-panel"></div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head">
            <div>
              <h3 class="panel-title">${icon('users')} รายชื่อตัวจริง/สำรอง และยอดเช็กอินทั้งสองฝั่ง</h3>
              <div class="panel-sub">ตรวจรายชื่อรุ่นล่าสุดแล้วกดยืนยันล็อกรายชื่อ (หากสโมสรเพิ่งแก้แทรก ระบบจะเตือนให้ตรวจรุ่นใหม่ก่อนล็อก)</div>
            </div>
          </div>
          <div id="station-both-sides"></div>
        </div>
      ` : isClub ? `
        <div class="grid grid-2" style="align-items:start;">
          <!-- Left: Live Check-in Tracker for Club's Own Faculty ONLY -->
          <div class="panel">
            <div class="panel-head">
              <div>
                <h3 class="panel-title">${icon('clock')} สถานะเช็กอินคณะของคุณ (อัปเดตสด)</h3>
                <div class="panel-sub">แสดงเฉพาะนักกีฬาในคณะของคุณเท่านั้น · คัดลอกข้อความส่งกลุ่มสโมสรได้ทันที</div>
              </div>
            </div>
            <div id="club-live-tracker"></div>
          </div>

          <!-- Right: Club Lineup Editor (Protected by lineupDirty so polling never resets edits!) -->
          <div class="panel">
            <div class="panel-head">
              <div>
                <h3 class="panel-title">${icon('users')} เตรียมรายชื่อตัวจริงและสำรองสำหรับแมตช์นี้</h3>
                <div class="panel-sub">แก้ได้จนกว่าเจ้าหน้าที่สนามจะกดล็อกรายชื่อ · การสลับตัวจริง/สำรองคงประวัติคนที่เช็กอินแล้วไว้</div>
              </div>
            </div>
            <div id="club-lineup-editor"></div>
          </div>
        </div>
      ` : `
        <div class="panel">
          <div class="panel-head">
            <div>
              <h3 class="panel-title">${icon('users')} ภาพรวมเช็กอินรายแมตช์</h3>
              <div class="panel-sub">โหมดติดตามภาพรวมสำหรับผู้บริหาร/ส่วนกลาง</div>
            </div>
          </div>
          <div id="station-both-sides"></div>
        </div>
      `}

      ${canEditSportWindows ? `
        <div class="panel">
          <div class="panel-head">
            <div>
              <h3 class="panel-title">${icon('calendar')} ตั้งค่าเวลาเช็กอินเริ่มต้นรายชนิดกีฬา (ส่วนกลาง — WINDOW-01)</h3>
              <div class="panel-sub">มีผลกับแมตช์ที่ยังไม่ได้ตั้งเวลาเฉพาะแมตช์ · แมตช์ที่เจ้าหน้าที่สนามปรับเองไว้แล้วจะยังคงค่าเดิม</div>
            </div>
          </div>
          <div id="sport-windows-table"></div>
        </div>
      ` : ''}

      ${!isClub ? `
        <div class="panel">
          <div class="panel-head">
            <div>
              <h3 class="panel-title">${icon('trophy')} สรุปยอดเช็กอินทุกคู่ในขอบเขตสิทธิ์ (${allMatches.length} คู่)</h3>
              <div class="panel-sub">คลิก "เปิดคุมเช็กอิน" เพื่อสลับไปยังคู่นั้นทันที</div>
            </div>
          </div>
          <div id="station-all-matches-table"></div>
        </div>
      ` : ''}
    </div>
  `;

  function initClubDraftFromSide(side) {
    if (!side) {
      lineupDraft = null;
      lineupDirty = false;
      return;
    }
    const entryMap = new Map((side.entries || []).map((e) => [e.athlete_id, e]));
    const rows = (side.approved_roster_members || []).map((m) => {
      const existing = entryMap.get(m.athlete_id);
      return {
        athlete_id: m.athlete_id,
        student_id: m.student_id,
        full_name: m.full_name,
        checked_in: m.checked_in,
        included: side.has_explicit_lineup ? Boolean(existing) : true,
        role_type: existing ? existing.role_type : (m.role_in_team === 'substitute' ? 'substitute' : 'starter'),
        jersey_no: existing ? (existing.jersey_no || '') : (m.jersey_no || ''),
      };
    });
    lineupDraft = {
      baseVersion: side.lineup_version || 0,
      matchId: selectedMatchId,
      rows,
    };
    lineupDirty = false;
  }

  function renderMatchHeader() {
    const el = hostEl.querySelector('#station-match-header');
    if (!el) return;
    if (!currentDetail) {
      el.innerHTML = '<div class="empty-box">ยังไม่มีคู่แข่งขันในวันที่หรือขอบเขตที่เลือก</div>';
      return;
    }
    const m = currentDetail;
    const w = m.window;
    el.innerHTML = `
      <div class="item-card ${w?.is_open ? 'highlight-live' : ''}" style="margin-bottom:0;">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;">
          <div>
            <strong>${esc(m.match_code)}</strong> · ${esc(m.category_name)} (${esc(m.round_name)})
            <div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">
              ${fmtDateThai(m.match_date)} เวลา ${esc(m.start_time || '-')}–${esc(m.end_time || '-')} น. · ${esc(m.venue_name || '-')} (คอร์ต ${m.court_no || 1})
            </div>
          </div>
          <div class="btn-row">
            ${windowBadge(w)}
            ${w?.is_override ? '<span class="badge badge-warn">ตั้งเวลาเฉพาะแมตช์</span>' : '<span class="badge">ตามค่าเริ่มต้นชนิดกีฬา</span>'}
            ${w?.needs_recheck ? '<span class="badge badge-red">เลื่อนเวลาแข่งแล้ว · กรุณาตรวจช่วงเช็กอินซ้ำ</span>' : ''}
          </div>
        </div>
        <div class="meta-row" style="margin-top:8px;">
          <span>เปิดเช็กอิน: <strong>${fmtBkkDateTime(w?.open_at)}</strong></span>
          <span>ปิดเช็กอิน: <strong>${fmtBkkDateTime(w?.close_at)}</strong></span>
          <span>อัปเดตล่าสุด: ${fmtBkkTime(currentLive.server_time)}</span>
        </div>
      </div>
    `;
  }

  function renderLookupCard() {
    const el = hostEl.querySelector('#scanner-lookup-result');
    if (!el) return;
    if (!lookupResult) {
      el.innerHTML = '<div class="empty-box" style="padding:14px;">ยังไม่ได้สแกนบัตรหรือค้นรหัสนักศึกษา</div>';
      return;
    }
    const r = lookupResult;
    const isOffline = navigator.onLine === false;

    if (!r.eligible) {
      el.innerHTML = `
        <div class="callout callout-danger" style="margin-bottom:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <strong>ไม่ผ่านเงื่อนไขการรายงานตัว</strong>
            <span class="badge badge-red">${esc(r.reason_code || 'REJECTED')}</span>
          </div>
          <div style="font-size:13px;margin-bottom:6px;">${esc(r.reason_th)}</div>
          ${r.athlete ? `
            <div style="font-size:12px;background:#fff;border:1px solid var(--danger-border);border-radius:6px;padding:8px;">
              <strong>${esc(r.athlete.full_name)}</strong> (<code>${esc(r.athlete.student_id)}</code>)
              ${r.faculty ? ` · ${facPill(r.faculty.short_name, r.faculty.color_name, r.faculty.color_hex)}` : ''}
              ${r.pass ? ` · บัตร: ${statusBadge(r.pass.status)}` : ''}
            </div>
          ` : ''}
          <div style="font-size:11.5px;margin-top:6px;">ระบบไม่เพิ่มยอดเช็กอิน หากเป็นกรณีที่สนามตัดสินไม่ได้ กรุณาส่งต่อฝ่ายจัดการแข่งขันกีฬา</div>
        </div>
      `;
      return;
    }

    if (r.already_checked_in) {
      el.innerHTML = `
        <div class="callout callout-info" style="margin-bottom:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <strong>รายงานตัวสำหรับคู่นี้ไปแล้ว (สแกนซ้ำไม่เพิ่มยอด)</strong>
            <span class="badge badge-green">เช็กอินแล้วเมื่อ ${fmtBkkTime(r.existing_checkin?.checked_in_at)}</span>
          </div>
          <div style="font-size:13px;">
            <strong>${esc(r.athlete.full_name)}</strong> (<code>${esc(r.athlete.student_id)}</code>) ·
            ${facPill(r.faculty?.short_name, r.faculty?.color_name, r.faculty?.color_hex)} ·
            ${statusBadge(r.lineup_role || 'starter')}
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-top:4px;">
            วิธีตรวจเดิม: ${esc(METHOD_LABEL[r.existing_checkin?.method] || r.existing_checkin?.method || '-')} · ผู้ตรวจ: ${esc(r.existing_checkin?.checked_in_by_name || '-')}
          </div>
        </div>
      `;
      return;
    }

    el.innerHTML = `
      <div class="callout callout-green" style="margin-bottom:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <strong>ตรวจสอบสิทธิ์ผ่าน — พร้อมยืนยันรายงานตัว</strong>
          ${statusBadge(r.lineup_role || 'starter')}
        </div>
        <div style="background:#fff;border:1px solid var(--brand-border);border-radius:8px;padding:10px;margin-bottom:10px;">
          <div style="font-size:15px;font-weight:700;">${esc(r.athlete.full_name)}</div>
          <div style="font-size:12.5px;color:var(--ink-muted);margin:4px 0;">
            รหัสนักศึกษา <code>${esc(r.athlete.student_id)}</code> · ชั้นปี ${r.athlete.year_level} · ${facPill(r.faculty?.short_name, r.faculty?.color_name, r.faculty?.color_hex)}
          </div>
          <div style="font-size:12px;color:var(--ink-muted);">
            รายชื่อทีมรุ่น v${r.roster_version || 1} · รายชื่อแมตช์รุ่น v${r.lineup_version || 0} (${esc(r.lineup_status || '-')})
            ${r.jersey_no ? ` · หมายเลขเสื้อ ${esc(r.jersey_no)}` : ''}
          </div>
        </div>
        <div style="font-size:12px;color:#065f46;margin-bottom:8px;">
          <strong>สำคัญ:</strong> กรุณาเทียบใบหน้าและหลักฐานนักกีฬาตรงหน้าก่อนกดยืนยัน (ป้องกันการส่งต่อรูป QR)
        </div>
        ${isOffline ? '<div class="callout callout-danger" style="padding:7px 10px;font-size:12px;">ขาดการเชื่อมต่อเครือข่าย — ห้ามถือว่าบันทึกเช็กอินสำเร็จจนกว่าจะได้รับผลจากเซิร์ฟเวอร์</div>' : ''}
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="btn-confirm-checkin" ${isOffline ? 'disabled' : ''}>ยืนยันรายงานตัวเข้าแข่งขัน</button>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-clear-lookup">ล้างผลตรวจ</button>
        </div>
      </div>
    `;

    const confirmBtn = el.querySelector('#btn-confirm-checkin');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', async () => {
        if (navigator.onLine === false) {
          toast('ขาดการเชื่อมต่อระบบ ห้ามถือว่าบันทึกสำเร็จ กรุณารอสัญญาณแล้วลองใหม่', 'error');
          return;
        }
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'กำลังบันทึกกับเซิร์ฟเวอร์...';
        try {
          const res = await apiPost(`/api/matches/${selectedMatchId}/checkin-confirm`, {
            ...lastLookupInput,
            expected_lineup_version: r.lineup_version,
            expected_roster_version: r.roster_version,
          });
          toast(res.message || 'ยืนยันรายงานตัวสำเร็จ', res.already_checked_in ? 'info' : 'success');
          // Refresh lookup display & live counts immediately
          lookupResult = {
            ...r,
            already_checked_in: true,
            existing_checkin: res.checkin,
          };
          renderLookupCard();
          await refreshLiveData(false);
        } catch (err) {
          toast(err.message, 'error');
          // Re-run lookup so staff sees the exact latest failure reason (e.g. removed from lineup/revoked!)
          await runLookup(lastLookupInput);
        }
      });
    }
    const clearBtn = el.querySelector('#btn-clear-lookup');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        lookupResult = null;
        lastLookupInput = null;
        renderLookupCard();
      });
    }
  }

  async function runLookup(payload) {
    if (!selectedMatchId) {
      toast('กรุณาเลือกคู่แข่งขันก่อนสแกน', 'error');
      return;
    }
    if (navigator.onLine === false) {
      toast('ขาดการเชื่อมต่อเครือข่าย — ต้องเชื่อมต่อระบบเพื่อตรวจสิทธิ์ล่าสุดทุกครั้ง', 'error');
      return;
    }
    stopCamera();
    lookupResult = null;
    renderLookupCard();
    lastLookupInput = payload;
    const requestedMatch = selectedMatchId;
    try {
      const res = await apiPost(`/api/matches/${selectedMatchId}/checkin-lookup`, payload);
      if (disposed || requestedMatch !== selectedMatchId || lastLookupInput !== payload) return;
      lookupResult = res;
      renderLookupCard();
      if (!res.eligible) {
        toast(res.reason_th || 'ไม่ผ่านเงื่อนไขการรายงานตัว', 'error');
      } else if (res.already_checked_in) {
        toast('นักกีฬารายงานตัวสำหรับคู่นี้แล้ว (แสดงเวลาเดิม ไม่เพิ่มยอดซ้ำ)', 'info');
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function openWindowActionModal(action, defaultTitle, defaultReason, extraFieldsHtml = '') {
    openModal(defaultTitle, `
      <form id="form-win-action" class="form-grid">
        ${extraFieldsHtml}
        <div class="form-field full">
          <label class="form-label">เหตุผลการปรับช่วงเวลาเช็กอิน (บังคับบันทึกประวัติ) *</label>
          <input class="input" name="reason" required value="${esc(defaultReason)}" placeholder="ระบุเหตุผลหน้าสนาม" />
        </div>
        <div class="form-field full btn-row" style="justify-content:flex-end;">
          <button type="submit" class="btn btn-primary">ยืนยันบันทึก</button>
        </div>
      </form>
    `, (body, close) => {
      body.querySelector('#form-win-action').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        try {
          await apiPost(`/api/matches/${selectedMatchId}/checkin-window`, { action, ...fd });
          toast('อัปเดตช่วงเวลาเช็กอินและบันทึกประวัติเรียบร้อย', 'success');
          close();
          await refreshLiveData(true);
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  function renderWindowPanel() {
    const el = hostEl.querySelector('#station-window-panel');
    if (!el) return;
    if (!currentDetail) {
      el.innerHTML = '<div class="empty-box">กรุณาเลือกคู่แข่งขัน</div>';
      return;
    }
    const w = currentDetail.window;
    el.innerHTML = `
      <div style="margin-bottom:10px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:6px;">
          ${windowBadge(w)}
          <span class="badge">ค่าเริ่มต้นกีฬา: เปิดก่อน ${w?.sport_default_open_before_min || 30} นาที · ปิดก่อน ${w?.sport_default_close_before_min ?? 10} นาที</span>
        </div>
        <div style="font-size:13px;">
          เปิด: <strong>${fmtBkkDateTime(w?.open_at)}</strong><br />
          ปิด: <strong>${fmtBkkDateTime(w?.close_at)}</strong>
        </div>
      </div>

      <div class="btn-row" style="margin-bottom:12px;">
        <button type="button" class="btn btn-primary btn-sm" id="btn-win-open-now">เปิดเช็กอินทันที</button>
        <button type="button" class="btn btn-sm" id="btn-win-ext-15">ขยาย +15 นาที</button>
        <button type="button" class="btn btn-sm" id="btn-win-ext-30">ขยาย +30 นาที</button>
        ${w?.is_open
          ? '<button type="button" class="btn btn-danger btn-sm" id="btn-win-close">ปิดเช็กอิน</button>'
          : '<button type="button" class="btn btn-warn btn-sm" id="btn-win-reopen">เปิดรับอีกครั้ง</button>'}
        <button type="button" class="btn btn-ghost btn-sm" id="btn-win-custom">ตั้งเวลาเอง</button>
        ${w?.is_override ? '<button type="button" class="btn btn-ghost btn-sm" id="btn-win-reset">คืนค่าเริ่มต้นกีฬา</button>' : ''}
      </div>

      <div style="font-size:12px;font-weight:600;color:var(--ink-muted);margin-bottom:6px;">ประวัติการปรับช่วงเวลาล่าสุด (${currentWindowLogs.length})</div>
      <div style="max-height:175px;overflow-y:auto;border:1px solid var(--line);border-radius:8px;padding:8px;font-size:12px;">
        ${currentWindowLogs.length ? currentWindowLogs.slice(0, 8).map((lg) => `
          <div style="padding:5px 0;border-bottom:1px solid var(--line);">
            <strong>${esc(ACTION_LABEL[lg.action] || lg.action)}</strong> · ${esc(lg.actor_name)} (${fmtBkkDateTime(lg.created_at)})
            <div style="color:var(--ink-muted);">เหตุผล: ${esc(lg.reason)}</div>
          </div>
        `).join('') : '<div style="color:var(--ink-soft);">ยังไม่มีประวัติการปรับเวลาเฉพาะแมตช์</div>'}
      </div>
    `;

    el.querySelector('#btn-win-open-now')?.addEventListener('click', () => {
      openWindowActionModal('open_now', 'เปิดรับเช็กอินทันทีสำหรับแมตช์นี้', 'เปิดรับรายงานตัวล่วงหน้าตามความพร้อมหน้าสนาม', `
        <div class="form-field full">
          <label class="form-label">เปิดรับต่อเนื่อง (นาที)</label>
          <input class="input" type="number" name="duration_minutes" value="120" min="10" max="1440" />
        </div>
      `);
    });
    el.querySelector('#btn-win-ext-15')?.addEventListener('click', () => {
      openWindowActionModal('extend', 'ขยายเวลาเช็กอิน +15 นาที', 'ขยายเวลาให้นักกีฬาที่กำลังเดินทางมารายงานตัว', `
        <input type="hidden" name="extend_minutes" value="15" />
      `);
    });
    el.querySelector('#btn-win-ext-30')?.addEventListener('click', () => {
      openWindowActionModal('extend', 'ขยายเวลาเช็กอิน +30 นาที', 'ขยายเวลาเช็กอิน 30 นาทีเนื่องจากคิวก่อนหน้าล่าช้า', `
        <input type="hidden" name="extend_minutes" value="30" />
      `);
    });
    el.querySelector('#btn-win-close')?.addEventListener('click', () => {
      openWindowActionModal('close_now', 'ปิดรับเช็กอินแมตช์นี้', 'หมดเวลารายงานตัว เตรียมเริ่มการแข่งขัน (ไม่กระทบสถานะล็อกรายชื่อ)');
    });
    el.querySelector('#btn-win-reopen')?.addEventListener('click', () => {
      openWindowActionModal('reopen', 'เปิดรับเช็กอินอีกครั้ง (ไม่ปลดล็อกรายชื่อ)', 'เปิดรับรายงานตัวเพิ่มชั่วคราวโดยคงรายชื่อที่ล็อกไว้เดิม', `
        <div class="form-field full">
          <label class="form-label">เปิดรับเพิ่ม (นาที)</label>
          <input class="input" type="number" name="duration_minutes" value="45" min="5" max="1440" />
        </div>
      `);
    });
    el.querySelector('#btn-win-custom')?.addEventListener('click', () => {
      const defOpen = w?.open_at ? w.open_at.slice(0, 16) : '';
      const defClose = w?.close_at ? w.close_at.slice(0, 16) : '';
      openWindowActionModal('set_window', 'กำหนดวันเวลาเปิด–ปิดเช็กอินเฉพาะแมตช์', 'ปรับเวลาเช็กอินเฉพาะแมตช์ตามสภาพหน้างาน', `
        <div class="form-field">
          <label class="form-label">เวลาเปิดเช็กอิน (เวลาไทย)</label>
          <input class="input" type="datetime-local" name="open_at" value="${esc(defOpen)}" required />
        </div>
        <div class="form-field">
          <label class="form-label">เวลาปิดเช็กอิน (เวลาไทย)</label>
          <input class="input" type="datetime-local" name="close_at" value="${esc(defClose)}" required />
        </div>
      `);
    });
    el.querySelector('#btn-win-reset')?.addEventListener('click', () => {
      openWindowActionModal('reset_default', 'คืนค่าช่วงเวลาเริ่มต้นตามชนิดกีฬา', 'กลับไปใช้ช่วงเวลาเช็กอินมาตรฐานของชนิดกีฬา');
    });
  }

  function renderSideCardForStaff(side, label) {
    if (!side || !side.faculty) return '<div class="empty-box">ยังไม่ทราบทีมฝั่งนี้</div>';
    const isLocked = side.lineup_status === 'locked';
    return `
      <div class="item-card">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
          <div>
            <div style="font-size:11.5px;color:var(--ink-soft);">${esc(label)}</div>
            ${facPill(side.faculty.short_name, side.faculty.color_name, side.faculty.color_hex)}
            <span class="badge">รายชื่อแมตช์ v${side.lineup_version}</span>
          </div>
          <div class="btn-row">
            ${statusBadge(side.lineup_status)}
            ${isFieldOrSports && !isLocked && side.roster_status === 'approved' ? `
              <button type="button" class="btn btn-primary btn-sm" data-lock-side="${esc(side.faculty.id)}" data-lock-ver="${side.lineup_version}">ยืนยันล็อกรายชื่อ</button>
            ` : ''}
          </div>
        </div>

        <div class="grid grid-3" style="gap:8px;margin-bottom:10px;">
          <div class="kpi-card" style="padding:8px 10px;">
            <div class="kpi-label">มาแล้ว</div>
            <div class="kpi-value" style="font-size:18px;color:var(--brand);">${side.summary.checked_in_count}/${side.summary.total_players}</div>
          </div>
          <div class="kpi-card" style="padding:8px 10px;">
            <div class="kpi-label">ยังไม่มา</div>
            <div class="kpi-value" style="font-size:18px;color:${side.summary.missing_count > 0 ? 'var(--warn)' : 'var(--brand)'};">${side.summary.missing_count}</div>
          </div>
          <div class="kpi-card" style="padding:8px 10px;">
            <div class="kpi-label">ความพร้อมตัวจริง</div>
            <div class="kpi-value" style="font-size:18px;">${side.summary.starters_checked_in}/${side.summary.starters_total}</div>
          </div>
        </div>

        ${isLocked ? `
          <div style="font-size:12px;color:var(--brand);margin-bottom:8px;">
            ล็อกโดย ${esc(side.locked_by_name || '-')} เมื่อ ${fmtBkkDateTime(side.locked_at)} (สโมสรแก้ไม่ได้แล้ว · ผู้เล่นในรายชื่อยังเช็กอินได้ระหว่างเปิดรับ)
          </div>
        ` : ''}

        ${side.entries.length ? side.entries.map((p) => `
          <div class="lineup-row ${p.checked_in ? 'is-checked' : ''}">
            <div>
              <strong>${esc(p.full_name)}</strong>
              ${p.jersey_no ? `<span class="badge">#${esc(p.jersey_no)}</span>` : ''}
              <div style="font-size:11.5px;color:var(--ink-soft);"><code>${esc(p.student_id)}</code> · ${statusBadge(p.role_type)}</div>
            </div>
            <div style="text-align:right;">
              ${p.checked_in
                ? `<span class="badge badge-green">เช็กอินแล้ว ${fmtBkkTime(p.checkin?.checked_in_at)}</span><div style="font-size:11px;color:var(--ink-soft);margin-top:2px;">${esc(METHOD_LABEL[p.checkin?.method] || '')}</div>`
                : '<span class="badge badge-warn">ยังไม่มา</span>'}
            </div>
          </div>
        `).join('') : '<div style="font-size:12.5px;color:var(--ink-soft);">ยังไม่มีนักกีฬาในรายชื่ออนุมัติ</div>'}
      </div>
    `;
  }

  function renderBothSidesPanel() {
    const el = hostEl.querySelector('#station-both-sides');
    if (!el) return;
    if (!currentDetail) {
      el.innerHTML = '<div class="empty-box">กรุณาเลือกคู่แข่งขัน</div>';
      return;
    }
    el.innerHTML = `
      <div class="grid grid-2">
        ${renderSideCardForStaff(currentDetail.home_side, 'ฝั่งเหย้า / ทีม A')}
        ${renderSideCardForStaff(currentDetail.away_side, 'ฝั่งเยือน / ทีม B')}
      </div>
    `;

    el.querySelectorAll('[data-lock-side]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const facultyId = btn.dataset.lockSide;
        const expectedVer = Number(btn.dataset.lockVer || 0);
        try {
          await apiPost(`/api/matches/${selectedMatchId}/lineups/${facultyId}/lock`, {
            expected_lineup_version: expectedVer,
            lock_note: 'เจ้าหน้าที่สนามตรวจความถูกต้องและยืนยันล็อกรายชื่อก่อนแข่ง',
          });
          toast('ยืนยันล็อกรายชื่อเรียบร้อยแล้ว (ผู้เล่นในรายชื่อยังเช็กอินได้ระหว่างเปิดรับ)', 'success');
          await refreshLiveData(false);
        } catch (err) {
          toast(err.message, 'error');
          await refreshLiveData(false);
        }
      });
    });
  }

  function renderClubLiveTracker() {
    const el = hostEl.querySelector('#club-live-tracker');
    if (!el) return;
    if (!currentDetail || !currentDetail.my_side) {
      el.innerHTML = '<div class="empty-box">ยังไม่มีคู่แข่งขันของคณะคุณในวันที่เลือก</div>';
      return;
    }
    const side = currentDetail.my_side;
    const s = side.summary;
    const pct = s.total_players > 0 ? Math.round((s.checked_in_count / s.total_players) * 100) : 0;

    el.innerHTML = `
      <div class="grid grid-3" style="gap:8px;margin-bottom:10px;">
        <div class="kpi-card" style="padding:10px;">
          <div class="kpi-label">มาแล้ว</div>
          <div class="kpi-value" style="font-size:20px;color:var(--brand);">${s.checked_in_count}/${s.total_players}</div>
        </div>
        <div class="kpi-card" style="padding:10px;">
          <div class="kpi-label">ยังไม่มา</div>
          <div class="kpi-value" style="font-size:20px;color:${s.missing_count > 0 ? 'var(--warn)' : 'var(--brand)'};">${s.missing_count}</div>
        </div>
        <div class="kpi-card" style="padding:10px;">
          <div class="kpi-label">ตัวจริงพร้อม</div>
          <div class="kpi-value" style="font-size:20px;">${s.starters_checked_in}/${s.starters_total}</div>
        </div>
      </div>

      <div style="margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
          <span>ความคืบหน้าการรายงานตัว</span>
          <strong>${pct}%</strong>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>

      <div class="btn-row" style="margin-bottom:12px;">
        <button type="button" class="btn btn-primary btn-sm" id="btn-copy-club-msg">คัดลอกข้อความแจ้งเตือนกลุ่มสโมสร</button>
        <span class="badge">${statusBadge(side.lineup_status)}</span>
      </div>

      <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">รายชื่อที่ยังไม่รายงานตัว (${side.missing_athletes.length})</div>
      ${side.missing_athletes.length ? side.missing_athletes.map((a) => `
        <div class="lineup-row">
          <div>
            <strong>${esc(a.full_name)}</strong>
            ${a.jersey_no ? `<span class="badge">#${esc(a.jersey_no)}</span>` : ''}
            <span style="font-size:11.5px;color:var(--ink-soft);">(${esc(a.student_id)})</span>
          </div>
          ${statusBadge(a.role_type)}
        </div>
      `).join('') : '<div class="callout callout-green" style="padding:8px 10px;font-size:12.5px;">นักกีฬาในรายชื่อรายงานตัวครบทุกคนแล้ว!</div>'}

      <div style="font-size:12.5px;font-weight:700;margin:12px 0 6px;">รายงานตัวแล้ว (${side.checked_in_athletes.length})</div>
      ${side.checked_in_athletes.length ? side.checked_in_athletes.map((c) => `
        <div class="lineup-row is-checked">
          <div>
            <strong>${esc(c.full_name)}</strong>
            <span style="font-size:11.5px;color:var(--ink-soft);">(${esc(c.student_id)})</span>
          </div>
          <span class="badge badge-green">${fmtBkkTime(c.checked_in_at)} · ${esc(METHOD_LABEL[c.method] || '')}</span>
        </div>
      `).join('') : '<div style="font-size:12px;color:var(--ink-soft);">ยังไม่มีนักกีฬารายงานตัว</div>'}
    `;

    el.querySelector('#btn-copy-club-msg')?.addEventListener('click', () => {
      copyText(currentDetail.copy_message || '', 'คัดลอกข้อความแจ้งเตือนสำหรับกลุ่มสโมสรแล้ว');
    });
  }

  function renderClubLineupEditor(forceRebuild = false) {
    const el = hostEl.querySelector('#club-lineup-editor');
    if (!el) return;
    if (!currentDetail || !currentDetail.my_side) {
      el.innerHTML = '<div class="empty-box">กรุณาเลือกคู่แข่งขันของคณะคุณ</div>';
      return;
    }
    const side = currentDetail.my_side;
    const isLocked = side.lineup_status === 'locked';

    // Never overwrite user's unsaved edits during background polling!
    if (!forceRebuild && lineupDirty && !isLocked && el.querySelector('#club-lineup-form')) {
      // Only update the subtle sync badge if lineup_version changed externally
      const verWarn = el.querySelector('#lineup-external-warn');
      if (verWarn && lineupDraft && side.lineup_version !== lineupDraft.baseVersion) {
        verWarn.classList.remove('hidden');
      }
      return;
    }

    if (!lineupDraft || lineupDraft.matchId !== selectedMatchId || !lineupDirty) {
      initClubDraftFromSide(side);
    }

    if (side.roster_status !== 'approved') {
      el.innerHTML = '<div class="callout callout-warn">รายชื่อทีมของคณะในประเภทนี้ยังไม่ได้รับอนุมัติจากฝ่ายกีฬา จึงยังไม่สามารถจัดตัวจริง/สำรองได้</div>';
      return;
    }

    if (isLocked) {
      lineupDirty = false;
      el.innerHTML = `
        <div class="callout callout-green" style="font-size:12.5px;">
          <strong>เจ้าหน้าที่สนามยืนยันล็อกรายชื่อแล้ว (รุ่น v${side.lineup_version}):</strong>
          โดย ${esc(side.locked_by_name || '-')} เมื่อ ${fmtBkkDateTime(side.locked_at)} —
          สโมสรไม่สามารถแก้ไขตัวจริง/สำรองได้อีก แต่ผู้เล่นที่อยู่ในรายชื่อยังสามารถเช็กอินได้ระหว่างเปิดรับ
        </div>
        ${side.entries.map((p) => `
          <div class="lineup-row ${p.checked_in ? 'is-checked' : ''}">
            <div>
              <strong>${esc(p.full_name)}</strong> ${p.jersey_no ? `<span class="badge">#${esc(p.jersey_no)}</span>` : ''}
              <div style="font-size:11.5px;color:var(--ink-soft);"><code>${esc(p.student_id)}</code></div>
            </div>
            <div class="btn-row">
              ${statusBadge(p.role_type)}
              ${p.checked_in ? '<span class="badge badge-green">เช็กอินแล้ว</span>' : '<span class="badge">ยังไม่มา</span>'}
            </div>
          </div>
        `).join('')}
      `;
      return;
    }

    el.innerHTML = `
      <form id="club-lineup-form" data-dirty="${lineupDirty ? '1' : '0'}">
        <div id="lineup-external-warn" class="callout callout-warn hidden" style="font-size:12px;">
          พบการแก้ไขรายชื่อรุ่นใหม่จากเครื่องอื่น กรุณากด "โหลดรุ่นล่าสุด" ก่อนบันทึก
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;font-size:12.5px;">
          <span>รุ่นรายชื่อปัจจุบัน: <strong>v${side.lineup_version}</strong> (ตัวจริงสูงสุด ${side.max_starters} คน)</span>
          <span id="lineup-dirty-badge" class="badge ${lineupDirty ? 'badge-warn' : ''}">${lineupDirty ? 'มีการแก้ไขที่ยังไม่บันทึก' : 'ตรงกับเซิร์ฟเวอร์'}</span>
        </div>

        ${lineupDraft.rows.map((row, idx) => `
          <div class="lineup-row ${row.checked_in ? 'is-checked' : ''}">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1;min-width:160px;">
              <input type="checkbox" data-lu-inc="${idx}" ${row.included ? 'checked' : ''} />
              <span>
                <strong>${esc(row.full_name)}</strong>
                <div style="font-size:11.5px;color:var(--ink-soft);"><code>${esc(row.student_id)}</code> ${row.checked_in ? '· <strong style="color:var(--brand);">เช็กอินแล้ว</strong>' : ''}</div>
              </span>
            </label>
            <div style="display:flex;align-items:center;gap:6px;">
              <select class="input" data-lu-role="${idx}" style="width:auto;padding:4px 8px;font-size:12.5px;">
                <option value="starter" ${row.role_type === 'starter' ? 'selected' : ''}>ตัวจริง</option>
                <option value="substitute" ${row.role_type === 'substitute' ? 'selected' : ''}>สำรอง</option>
              </select>
              <input class="input" data-lu-jersey="${idx}" value="${esc(row.jersey_no)}" placeholder="เบอร์" style="width:62px;padding:4px 8px;font-size:12.5px;" />
            </div>
          </div>
        `).join('')}

        <div class="btn-row" style="margin-top:12px;justify-content:flex-end;">
          <button type="button" class="btn btn-ghost btn-sm" id="btn-reload-lineup">โหลดรุ่นล่าสุด</button>
          <button type="submit" class="btn btn-primary btn-sm" id="btn-save-lineup">บันทึกรายชื่อตัวจริง/สำรอง</button>
        </div>
      </form>
    `;

    const form = el.querySelector('#club-lineup-form');
    const markDirty = () => {
      lineupDirty = true;
      form.dataset.dirty = '1';
      const badge = el.querySelector('#lineup-dirty-badge');
      if (badge) {
        badge.textContent = 'มีการแก้ไขที่ยังไม่บันทึก';
        badge.className = 'badge badge-warn';
      }
    };

    form.querySelectorAll('[data-lu-inc]').forEach((cb) => {
      cb.addEventListener('change', () => {
        lineupDraft.rows[Number(cb.dataset.luInc)].included = cb.checked;
        markDirty();
      });
    });
    form.querySelectorAll('[data-lu-role]').forEach((sel) => {
      sel.addEventListener('change', () => {
        lineupDraft.rows[Number(sel.dataset.luRole)].role_type = sel.value;
        markDirty();
      });
    });
    form.querySelectorAll('[data-lu-jersey]').forEach((inp) => {
      inp.addEventListener('input', () => {
        lineupDraft.rows[Number(inp.dataset.luJersey)].jersey_no = inp.value;
        markDirty();
      });
    });

    el.querySelector('#btn-reload-lineup')?.addEventListener('click', async () => {
      lineupDirty = false;
      await refreshLiveData(true);
      toast('โหลดรายชื่อรุ่นล่าสุดแล้ว', 'info');
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const entries = lineupDraft.rows
        .filter((r) => r.included)
        .map((r) => ({ athlete_id: r.athlete_id, role_type: r.role_type, jersey_no: r.jersey_no }));
      if (!entries.length) {
        toast('กรุณาเลือกนักกีฬาอย่างน้อย 1 คน', 'error');
        return;
      }
      try {
        await apiPost(`/api/matches/${selectedMatchId}/lineups`, {
          entries,
          expected_lineup_version: lineupDraft.baseVersion,
          submit: true,
        });
        lineupDirty = false;
        toast('บันทึกรายชื่อตัวจริง/สำรองเรียบร้อยแล้ว', 'success');
        await refreshLiveData(true);
      } catch (err) {
        toast(err.message, 'error');
        if (err.status === 409) {
          lineupDirty = false;
          await refreshLiveData(true);
        }
      }
    });
  }

  function renderSportWindowsTable() {
    const el = hostEl.querySelector('#sport-windows-table');
    if (!el) return;
    const rows = sportWinData.sport_windows || [];
    el.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>ชนิดกีฬา</th><th>เปิดก่อนแข่ง (นาที)</th><th>ปิดก่อนแข่ง (นาที)</th><th>จัดการ</th></tr></thead>
          <tbody>
            ${rows.map((s) => `
              <tr>
                <td><strong>${esc(s.sport_name)}</strong></td>
                <td>${s.open_before_min} นาที</td>
                <td>${s.close_before_min} นาที</td>
                <td><button type="button" class="btn btn-sm" data-edit-sw="${esc(s.sport_id)}" data-sw-name="${esc(s.sport_name)}" data-sw-open="${s.open_before_min}" data-sw-close="${s.close_before_min}">ปรับค่าเริ่มต้น</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    el.querySelectorAll('[data-edit-sw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sportId = btn.dataset.editSw;
        const sportName = btn.dataset.swName;
        openModal(`ตั้งค่าเวลาเช็กอินเริ่มต้น: ${sportName}`, `
          <form id="form-sw" class="form-grid">
            <div class="form-field">
              <label class="form-label">เปิดรับเช็กอินก่อนเริ่มแข่ง (นาที)</label>
              <input class="input" type="number" name="open_before_min" value="${esc(btn.dataset.swOpen)}" min="5" max="1440" required />
            </div>
            <div class="form-field">
              <label class="form-label">ปิดรับเช็กอินก่อนเริ่มแข่ง (นาที)</label>
              <input class="input" type="number" name="close_before_min" value="${esc(btn.dataset.swClose)}" min="0" max="720" required />
            </div>
            <div class="form-field full btn-row" style="justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">บันทึกค่าเริ่มต้น</button>
            </div>
          </form>
        `, (body, close) => {
          body.querySelector('#form-sw').addEventListener('submit', async (e) => {
            e.preventDefault();
            const fd = Object.fromEntries(new FormData(e.target).entries());
            try {
              await apiPost(`/api/checkin-windows/sports/${sportId}`, fd);
              toast(`บันทึกค่าเริ่มต้นเวลาเช็กอินกีฬา${sportName}แล้ว`, 'success');
              close();
              sportWinData = await apiGet('/api/checkin-windows/sports');
              renderSportWindowsTable();
              await refreshLiveData(false);
            } catch (err) { toast(err.message, 'error'); }
          });
        });
      });
    });
  }

  function renderAllMatchesTable() {
    const el = hostEl.querySelector('#station-all-matches-table');
    if (!el) return;
    const list = currentLive.matches || [];
    el.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>คู่แข่ง</th><th>วันเวลาและสนาม</th><th>สถานะเช็กอิน</th><th>ฝั่งเหย้า</th><th>ฝั่งเยือน</th><th>จัดการ</th></tr></thead>
          <tbody>
            ${list.length ? list.map((m) => `
              <tr ${m.match_id === selectedMatchId ? 'style="background:var(--brand-soft);"' : ''}>
                <td><strong>${esc(m.match_code)}</strong><div style="font-size:11.5px;color:var(--ink-muted);">${esc(m.category_name)}</div></td>
                <td>${fmtDateThai(m.match_date)} ${esc(m.start_time || '')} น.<div style="font-size:11.5px;color:var(--ink-soft);">${esc(m.venue_name || '-')}</div></td>
                <td>${windowBadge(m.window)}</td>
                <td>${m.home_side?.faculty ? `${facPill(m.home_side.faculty.short_name, '', m.home_side.faculty.color_hex)} <strong>${m.home_side.summary.checked_in_count}/${m.home_side.summary.total_players}</strong>` : '-'}</td>
                <td>${m.away_side?.faculty ? `${facPill(m.away_side.faculty.short_name, '', m.away_side.faculty.color_hex)} <strong>${m.away_side.summary.checked_in_count}/${m.away_side.summary.total_players}</strong>` : '-'}</td>
                <td><button type="button" class="btn btn-sm" data-pick-match="${esc(m.match_id)}">เปิดคุมเช็กอิน</button></td>
              </tr>
            `).join('') : '<tr><td colspan="6">ไม่มีคู่แข่งขันในขอบเขตนี้</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    el.querySelectorAll('[data-pick-match]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        stopCamera();
        selectedMatchId = btn.dataset.pickMatch;
        const sel = hostEl.querySelector('#chk-match-select');
        if (sel) sel.value = selectedMatchId;
        lookupResult = null;
        lastLookupInput = null;
        renderLookupCard();
        setParams({ ...params, tab: 'checkin', match_id: selectedMatchId, date: selectedDate }, { replace: true, rerender: false });
        await refreshLiveData(true);
      });
    });
  }

  async function refreshLiveData(forceClubRebuild = false) {
    if (disposed || !hostEl.isConnected || pollInFlight) return;
    pollInFlight = true;
    try {
      const qs = selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : '';
      const nextLive = await apiGet(`/api/checkin-live${qs}`);
      if (disposed || !hostEl.isConnected) return;
      currentLive = nextLive;
      const list = nextLive.matches || [];
      if (!list.some((m) => m.match_id === selectedMatchId)) {
        selectedMatchId = list[0]?.match_id || '';
        lookupResult = lastLookupInput = null;
        renderLookupCard();
      }
      currentDetail = list.find((m) => m.match_id === selectedMatchId) || null;

      if (isFieldOrSports && selectedMatchId) {
        try {
          const wRes = await apiGet(`/api/matches/${selectedMatchId}/checkin-window`);
          currentWindowLogs = wRes.logs || [];
        } catch {}
      }

      const sub = hostEl.querySelector('#station-sync-sub');
      if (sub) sub.textContent = `อัปเดตสดอัตโนมัติทุก 3.5 วินาที · ล่าสุด ${fmtBkkTime(currentLive.server_time)}`;

      renderMatchHeader();
      if (isFieldOrSports) {
        renderWindowPanel();
        renderBothSidesPanel();
      } else if (isClub) {
        renderClubLiveTracker();
        renderClubLineupEditor(forceClubRebuild);
      } else {
        renderBothSidesPanel();
      }
      if (!isClub) renderAllMatchesTable();
    } catch {
      // Keep UI intact during transient network drop
    } finally {
      pollInFlight = false;
    }
  }

  // Bind persistent selector & scanner events ONCE (never wiped by polling!)
  hostEl.querySelector('#chk-match-select')?.addEventListener('change', async (e) => {
    stopCamera();
    selectedMatchId = e.target.value;
    lookupResult = null;
    lastLookupInput = null;
    lineupDirty = false;
    setParams({ ...params, tab: 'checkin', match_id: selectedMatchId, date: selectedDate }, { replace: true, rerender: false });
    renderLookupCard();
    await refreshLiveData(true);
  });

  hostEl.querySelector('#chk-date-filter')?.addEventListener('change', async (e) => {
    stopCamera();
    lookupResult = lastLookupInput = null;
    renderLookupCard();
    selectedDate = e.target.value;
    lineupDirty = false;
    setParams({ ...params, tab: 'checkin', date: selectedDate, match_id: '' }, { replace: true, rerender: false });
    await refreshLiveData(true);
    // Update match select options for filtered date
    const sel = hostEl.querySelector('#chk-match-select');
    if (sel) {
      const list = currentLive.matches || [];
      sel.innerHTML = list.length ? list.map((m) => `
        <option value="${esc(m.match_id)}" ${m.match_id === selectedMatchId ? 'selected' : ''}>
          ${esc(m.match_code)} · ${esc(m.category_name)} (${m.window?.is_open ? 'เปิดเช็กอินอยู่' : fmtDateThai(m.match_date)})
        </option>
      `).join('') : '<option value="">— ไม่มีคู่แข่งขันในวันที่เลือก —</option>';
    }
  });

  if (isFieldOrSports) {
    const camToggleBtn = hostEl.querySelector('#btn-toggle-camera');
    const camBox = hostEl.querySelector('#scanner-camera-box');
    const videoEl = hostEl.querySelector('#scanner-video');
    const statusLine = hostEl.querySelector('#scanner-status-line');
    const fileInput = hostEl.querySelector('#input-qr-image');
    const manualForm = hostEl.querySelector('#form-manual-lookup');

    const scanCanvas = document.createElement('canvas');

    const scanLoop = () => {
      if (disposed || !cameraStream || !videoEl || !hostEl.isConnected) {
        stopCamera();
        return;
      }
      const now = performance.now();
      if (videoEl.readyState >= 2 && videoEl.videoWidth > 0 && now - cameraLastScanTs > 180) {
        cameraLastScanTs = now;
        scanCanvas.width = videoEl.videoWidth;
        scanCanvas.height = videoEl.videoHeight;
        const ctx2d = scanCanvas.getContext('2d', { willReadFrequently: true });
        ctx2d.drawImage(videoEl, 0, 0, scanCanvas.width, scanCanvas.height);
        const decoded = decodeQrFromCanvas(scanCanvas);
        if (decoded.error === 'NOT_LOADED') {
          statusLine.textContent = 'ยังไม่พบไฟล์ public/vendor/jsQR.js สำหรับอ่าน QR (ยังสามารถค้นหารหัสนักศึกษาได้)';
          stopCamera();
          return;
        }
        if (decoded.data) {
          stopCamera();
          statusLine.textContent = 'อ่าน QR จากกล้องสำเร็จ กำลังตรวจสอบสิทธิ์ล่าสุดกับระบบ...';
          runLookup({ qr_token: decoded.data, method: 'qr_camera' });
          return;
        }
      }
      cameraRaf = requestAnimationFrame(scanLoop);
    };

    camToggleBtn?.addEventListener('click', async () => {
      if (cameraStream) {
        stopCamera();
        statusLine.textContent = 'ปิดกล้องสแกนแล้ว';
        return;
      }
      if (typeof window.jsQR !== 'function') {
        toast('ยังไม่พบสคริปต์อ่าน QR (public/vendor/jsQR.js) — กรุณาใช้การค้นรหัสนักศึกษาแทน', 'error');
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        toast('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง กรุณาใช้ปุ่ม "เลือกรูปบัตร PNG" หรือค้นรหัสนักศึกษา', 'error');
        return;
      }
      try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (disposed || !hostEl.isConnected) { stopCamera(); return; }
        videoEl.srcObject = cameraStream;
        await videoEl.play();
        camBox.classList.remove('hidden');
        camToggleBtn.textContent = 'ปิดกล้องสแกน';
        statusLine.textContent = 'กำลังสแกน QR ด้วยกล้องหลัง... (ส่องกรอบให้เห็นบัตรชัดเจน)';
        const marker = document.createElement('span');
        marker.id = 'checkin-camera-active';
        marker.className = 'hidden';
        hostEl.appendChild(marker);
        cameraRaf = requestAnimationFrame(scanLoop);
      } catch {
        toast('ไม่สามารถเปิดกล้องได้ (อาจไม่ได้อนุญาตสิทธิ์หรือไม่ได้เปิดผ่าน HTTPS) กรุณาใช้ปุ่ม "เลือกรูปบัตร PNG" แทน', 'error');
      }
    });

    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      if (typeof window.jsQR !== 'function') {
        toast('ยังไม่พบสคริปต์อ่าน QR (public/vendor/jsQR.js)', 'error');
        return;
      }
      statusLine.textContent = `กำลังอ่าน QR จากไฟล์ ${file.name}...`;
      const imgUrl = URL.createObjectURL(file);
      try {
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = imgUrl;
        });
        const decoded = decodeQrFromImageElement(img);
        if (!decoded.data) {
          statusLine.textContent = 'ไม่พบ QR Code ในรูปภาพที่เลือก กรุณาเลือกรูปบัตร PNG ที่ชัดเจนกว่านี้หรือค้นรหัสนักศึกษา';
          toast('ไม่พบ QR Code ในรูปภาพที่เลือก', 'error');
          return;
        }
        statusLine.textContent = 'อ่าน QR จากรูป PNG สำเร็จ กำลังตรวจสอบสิทธิ์ล่าสุดกับระบบ...';
        await runLookup({ qr_token: decoded.data, method: 'qr_image' });
      } catch {
        toast('ไม่สามารถอ่านไฟล์รูปภาพได้', 'error');
      } finally {
        URL.revokeObjectURL(imgUrl);
      }
    });

    manualForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const sid = hostEl.querySelector('#manual-student-input').value.trim();
      if (!sid) {
        toast('กรุณากรอกรหัสนักศึกษาที่ต้องการตรวจสอบ', 'error');
        return;
      }
      await runLookup({ student_id: sid, method: 'manual_student_id' });
    });

    renderLookupCard();
  }

  // Initial render
  if (canEditSportWindows) renderSportWindowsTable();
  await refreshLiveData(true);

  // Poll every 3.5 seconds (<= 4s requirement) without losing camera or unsaved edits
  pollTimer = setInterval(() => {
    if (disposed || !hostEl.isConnected) {
      stopPreviousStation();
      return;
    }
    if (document.visibilityState === 'visible') {
      refreshLiveData(false);
    }
  }, 3500);
}

// API timestamps can be either UTC (audit events) or Bangkok time (windows).
function bangkokWallTime(iso) {
  const value = String(iso);
  const ms = Date.parse(value);
  return Number.isFinite(ms) && /(Z|[+-]\d\d:\d\d)$/.test(value)
    ? new Date(ms + 7 * 3600000).toISOString().slice(0,19) : value;
}
