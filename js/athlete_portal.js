import { portalFetch } from './api.js?v=1.1.0';
import { esc, fmtDateThai, fmtTime24, statusBadge, toast } from './ui.js?v=1.1.0';

const state = {
  authenticated: false,
  data: null,
  activeTab: 'pass',
  portalToken: new URLSearchParams(window.location.search).get('t') || '',
  lastRenderedQrKey: null,
  pollTimer: null,
  inFlight: false,
};

const METHOD_LABELS = {
  qr_camera: 'สแกน QR ด้วยกล้อง',
  qr_image: 'สแกน QR จากรูป PNG',
  manual_student_id: 'ตรวจรหัสนักศึกษาด้วยตนเอง',
};

const ROLE_LABELS = {
  starter: 'ตัวจริง',
  substitute: 'สำรอง',
  approved_roster: 'รายชื่ออนุมัติ (รอสโมสรจัดตัวจริง/สำรอง)',
  not_selected: 'ไม่ได้อยู่ในรายชื่อตัวจริง/สำรองของคู่นี้',
};

function fmtBangkokDateTime(iso) {
  if (!iso) return '-';
  const m = bangkokWallTime(iso).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (!m) return esc(iso);
  return `${fmtDateThai(m[1])} ${m[2]} น.`;
}

function fmtBangkokTimeOnly(iso) {
  if (!iso) return '-';
  const m = bangkokWallTime(iso).match(/T(\d{2}:\d{2})/);
  return m ? `${m[1]} น.` : fmtTime24(iso);
}

function drawQrToCanvas(canvas, value, quietModules = 4) {
  if (!canvas || !value) return false;
  if (typeof window.qrcode !== 'function') {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#181a1c';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('รอติดตั้ง public/vendor/qrcode.js', canvas.width / 2, canvas.height / 2);
    return false;
  }

  const qr = window.qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  const margin = Math.max(4, quietModules);
  const totalModules = count + margin * 2;
  const size = canvas.width;
  const cell = Math.max(2, Math.floor(size / totalModules));
  const actualQrPx = totalModules * cell;
  const offset = Math.floor((size - actualQrPx) / 2);

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#000000';

  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) {
        ctx.fillRect(offset + (col + margin) * cell, offset + (row + margin) * cell, cell, cell);
      }
    }
  }
  return true;
}

function downloadPassCardPng(pass, editionName) {
  if (!pass || !pass.qr_token) {
    toast('บัตรไม่อยู่ในสถานะใช้งานได้ ไม่สามารถดาวน์โหลด PNG ได้', 'error');
    return;
  }
  if (typeof window.qrcode !== 'function') {
    toast('ยังไม่พบไฟล์ public/vendor/qrcode.js สำหรับสร้างรูป QR', 'error');
    return;
  }

  const width = 760;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Card background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Faculty color header bar
  const facColor = pass.color_hex || '#006b31';
  ctx.fillStyle = '#006b31';
  ctx.fillRect(0, 0, width, 152);
  ctx.fillStyle = facColor;
  ctx.fillRect(0, 140, width, 16);

  // Header text
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 34px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif';
  ctx.fillText('บัตรนักกีฬาดิจิทัล · ชงโคเกมส์ 2569', 44, 68);
  ctx.fillStyle = '#d8f3e2';
  ctx.font = '22px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif';
  ctx.fillText(editionName || 'มหาวิทยาลัยราชภัฏบ้านสมเด็จเจ้าพระยา', 44, 112);

  // Athlete Info
  ctx.fillStyle = '#181a1c';
  ctx.font = 'bold 40px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif';
  ctx.fillText(pass.full_name || '-', 44, 224);

  ctx.fillStyle = '#3f4750';
  ctx.font = '24px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif';
  ctx.fillText(`คณะ${pass.faculty_name || pass.faculty_short || '-'} (สี${pass.color_name || '-'})`, 44, 268);

  ctx.fillStyle = '#5a6169';
  ctx.font = '22px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif';
  ctx.fillText(`รหัสนักศึกษา: ${pass.student_id || '-'}   ·   รุ่นบัตร v${pass.pass_version || 1}`, 44, 308);

  // Status pill
  ctx.fillStyle = '#edf7f1';
  ctx.strokeStyle = '#bfe0cd';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(44, 330, 320, 44, 22);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#006b31';
  ctx.font = 'bold 21px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif';
  ctx.fillText('สถานะบัตร: ใช้งานได้ (1 ใบต่อ 1 งาน)', 64, 359);

  // Crisp QR code block with >= 5 module white quiet zone
  const qrBoxSize = 460;
  const qrX = Math.floor((width - qrBoxSize) / 2);
  const qrY = 408;

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#cfd4da';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(qrX - 16, qrY - 16, qrBoxSize + 32, qrBoxSize + 32, 18);
  ctx.fill();
  ctx.stroke();

  const qrCanvas = document.createElement('canvas');
  qrCanvas.width = qrBoxSize;
  qrCanvas.height = qrBoxSize;
  drawQrToCanvas(qrCanvas, pass.qr_token, 5);
  ctx.drawImage(qrCanvas, qrX, qrY);

  // Sports summary
  const sportNames = [...new Set((pass.approved_categories || []).map((c) => c.sport_name))];
  ctx.fillStyle = '#181a1c';
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif';
  ctx.fillText(
    sportNames.length ? `กีฬาที่ได้รับอนุมัติ: ${sportNames.join(', ')}` : 'ใช้สแกนที่จุดรายงานตัวทุกแมตช์ในงานนี้',
    width / 2,
    928
  );

  ctx.fillStyle = '#5a6169';
  ctx.font = '19px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif';
  ctx.fillText(`วันหมดอายุบัตร: ${fmtBangkokDateTime(pass.expires_at)}`, width / 2, 968);
  ctx.fillText('เก็บรูปนี้ไว้แสดงเมื่อเน็ตช้าได้ · เจ้าหน้าที่ตรวจสิทธิ์ล่าสุดกับระบบทุกครั้ง', width / 2, 1006);
  ctx.fillStyle = '#7b838c';
  ctx.font = '17px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif';
  ctx.fillText('ห้ามส่งต่อรูปบัตรให้ผู้อื่น หากบัตรหายให้แจ้งสโมสรคณะเพื่อออกบัตรใหม่ทันที', width / 2, 1042);

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `chongkho-pass-${pass.student_id || pass.id}-v${pass.pass_version || 1}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  toast('ดาวน์โหลดรูปบัตร PNG เรียบร้อยแล้ว', 'success');
}

function updateOfflineBanner() {
  const banner = document.getElementById('portal-offline-banner');
  if (banner) banner.classList.toggle('hidden', navigator.onLine !== false);
}

function renderUnauthenticated(info) {
  const sub = document.getElementById('portal-sub');
  if (sub) sub.textContent = 'มรภ.บ้านสมเด็จเจ้าพระยา · หน้าเฉพาะบุคคล';
  state.authenticated = false;
  state.data = null;
  state.lastRenderedQrKey = null;
  stopPolling();

  const tabsEl = document.getElementById('portal-tabs');
  if (tabsEl) tabsEl.classList.add('hidden');
  const actionsEl = document.getElementById('portal-header-actions');
  if (actionsEl) actionsEl.innerHTML = '';

  const main = document.getElementById('portal-main');
  const needsCode = info.link_valid && info.link_status === 'needs_code';

  main.innerHTML = `
    <div class="portal-auth-card">
      <div class="portal-auth-badge">หน้าเฉพาะนักกีฬา · ไม่ต้องสมัครบัญชี</div>
      <h1 class="portal-auth-title">ยืนยันเปิดบัตรนักกีฬา</h1>
      <p class="portal-auth-desc">${esc(info.message || 'กรุณาเปิดจากลิงก์ส่วนตัวและกรอกรหัส 6 หลักที่ได้รับจากสโมสรคณะ')}</p>

      ${needsCode ? `
        <form id="portal-verify-form" class="portal-verify-form">
          <label class="form-label" for="portal-code-input">รหัสเปิดบัตร 6 หลัก (ใช้ครั้งเดียวเพื่อจำอุปกรณ์นี้)</label>
          <input
            id="portal-code-input"
            class="input portal-code-input"
            name="access_code"
            type="text"
            inputmode="numeric"
            pattern="[0-9]{6}"
            maxlength="6"
            autocomplete="one-time-code"
            placeholder="000000"
            required
          />
          <div id="portal-verify-error" class="callout callout-danger hidden" style="margin:10px 0 0;"></div>
          <button type="submit" id="portal-verify-btn" class="btn btn-primary portal-full-btn" style="margin-top:12px;">ยืนยันเปิดบัตรนักกีฬา</button>
        </form>
        <div class="portal-help-note">
          • เมื่อยืนยันสำเร็จ เบราว์เซอร์นี้จะจำสิทธิ์ไว้โดยไม่ต้องกรอกรหัสซ้ำ<br />
          • หากเปลี่ยนเครื่องหรือบัตรหาย กรุณาขอรหัสหรือบัตรใหม่จากสโมสรคณะของคุณ
        </div>
      ` : `
        <div class="callout ${info.link_status === 'revoked' || info.link_status === 'suspended' ? 'callout-danger' : 'callout-warn'}" style="margin-top:12px;">
          <strong>ไม่สามารถเปิดบัตรได้:</strong> ${esc(info.message || 'ไม่พบลิงก์ส่วนตัว')}
        </div>
        <div class="portal-help-note">
          กรุณาติดต่อผู้ประสานงานสโมสรคณะของคุณเพื่อขอลิงก์ส่วนตัวและรหัสเปิดบัตร 6 หลักชุดล่าสุด
        </div>
      `}
    </div>
  `;

  const form = main.querySelector('#portal-verify-form');
  if (form) {
    const input = form.querySelector('#portal-code-input');
    const errBox = form.querySelector('#portal-verify-error');
    const btn = form.querySelector('#portal-verify-btn');
    input.focus();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = input.value.trim().replace(/\s+/g, '');
      if (!/^\d{6}$/.test(code)) {
        errBox.textContent = 'กรุณากรอกรหัสตัวเลข 6 หลักให้ครบถ้วน';
        errBox.classList.remove('hidden');
        return;
      }
      errBox.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'กำลังตรวจสอบรหัส...';
      try {
        const res = await portalFetch('/api/portal/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ portal_token: state.portalToken, access_code: code }),
        });
        if (!res.ok) {
          errBox.textContent = res.data?.error || 'ไม่สามารถยืนยันรหัสได้';
          errBox.classList.remove('hidden');
          btn.disabled = false;
          btn.textContent = 'ยืนยันเปิดบัตรนักกีฬา';
          return;
        }
        state.authenticated = true;
        state.data = res.data;
        toast('เปิดบัตรนักกีฬาสำเร็จ! ระบบจำอุปกรณ์นี้ไว้แล้ว', 'success');
        renderAuthenticated(true);
        startPolling();
      } catch {
        errBox.textContent = 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง';
        errBox.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'ยืนยันเปิดบัตรนักกีฬา';
      }
    });
  }
}

function renderPassTab(data) {
  const p = data.pass;
  const isActive = p.status === 'active' && Boolean(p.qr_token);
  const sports = [...new Set((p.approved_categories || []).map((c) => c.sport_name))];

  return `
    <div class="pass-card">
      <div class="pass-card-banner" style="border-bottom: 5px solid ${esc(p.color_hex || '#006b31')};">
        <div class="pass-card-brand">ชงโคเกมส์ 2569 · บัตรนักกีฬา</div>
        <div class="pass-card-ver">รุ่นบัตร v${p.pass_version}</div>
      </div>

      <div class="pass-card-body">
        <div class="pass-identity-row">
          <div class="pass-avatar" style="background:${esc(p.color_hex || '#006b31')}1a;color:${esc(p.color_hex || '#006b31')};border-color:${esc(p.color_hex || '#006b31')}55;">
            ${esc((p.full_name || 'น').replace(/^(นาย|นางสาว|นาง)/, '').trim().slice(0, 2) || 'นก')}
          </div>
          <div style="min-width:0;flex:1;">
            <div class="pass-name">${esc(p.full_name)}</div>
            <div class="pass-fac">
              <span class="fac-dot" style="background:${esc(p.color_hex || '#006b31')};display:inline-block;"></span>
              ${esc(p.faculty_name)} (สี${esc(p.color_name)})
            </div>
            <div class="pass-meta">รหัสนักศึกษา <code>${esc(p.student_id)}</code> · ชั้นปี ${p.year_level}</div>
          </div>
        </div>

        <div class="pass-status-row">
          ${statusBadge(p.status)}
          <span class="badge badge-blue">อนุมัติแล้ว ${sports.length} ชนิดกีฬา (${(p.approved_categories || []).length} ประเภท)</span>
        </div>

        ${isActive ? `
          <div class="pass-qr-wrap">
            <canvas id="portal-qr-canvas" width="260" height="260" class="pass-qr-canvas" aria-label="คิวอาร์โค้ดบัตรนักกีฬา"></canvas>
            <div class="pass-qr-hint">แสดงบัตรนี้ให้เจ้าหน้าที่สแกนทุกแมตช์</div>
          </div>
          <button type="button" id="btn-download-png" class="btn btn-primary portal-full-btn">
            ดาวน์โหลดบัตร PNG
          </button>
        ` : `
          <div class="callout callout-danger" style="margin:14px 0;">
            <strong>บัตรไม่อยู่ในสถานะใช้งานได้:</strong> ${esc(p.revoked_reason || 'กรุณาติดต่อสโมสรคณะของคุณ')}
          </div>
        `}

        <div class="pass-details-list">
          <div class="pass-detail-item">
            <span>รายการแข่งขันที่ได้รับอนุมัติ</span>
            <strong>${(p.approved_categories || []).length ? (p.approved_categories || []).map((c) => esc(c.category_name)).join(', ') : 'ไม่มีรายการที่อนุมัติ'}</strong>
          </div>
          <div class="pass-detail-item">
            <span>วันหมดอายุบัตร</span>
            <strong>${fmtBangkokDateTime(p.expires_at)}</strong>
          </div>
          <div class="pass-detail-item">
            <span>หมายเหตุการใช้งาน</span>
            <span>รูป PNG ใช้แสดงตอนเน็ตช้าได้ แต่เจ้าหน้าที่สนามจะเชื่อมต่อระบบเพื่อตรวจสิทธิ์ล่าสุดทุกครั้ง</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderScheduleTab(data) {
  const list = data.schedule || [];
  return `
    <div class="panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">ตารางแข่งขันและการรายงานตัวของฉัน (${list.length})</h2>
          <div class="panel-sub">แสดงคู่แข่งขันที่ประกาศแล้วในประเภทที่คุณได้รับอนุมัติ รวมรอบถัดไปเมื่อทราบคู่แข่ง · อัปเดตอัตโนมัติ</div>
        </div>
      </div>
      ${list.length ? list.map((m) => `
        <div class="item-card ${m.my_checkin.checked_in ? 'highlight-live' : m.window.is_open ? 'highlight-warn' : ''}">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;">
            <div>
              <strong>${esc(m.match_code)}</strong> · ${esc(m.category_name)}
              <div style="font-size:12px;color:var(--ink-muted);">${esc(m.round_name)}</div>
            </div>
            <div>
              ${m.my_checkin.checked_in
                ? `<span class="badge badge-green">รายงานตัวแล้ว (${fmtBangkokTimeOnly(m.my_checkin.checked_in_at)})</span>`
                : m.window.is_open
                  ? '<span class="badge badge-warn">เปิดเช็กอินอยู่ · ยังไม่รายงานตัว</span>'
                  : '<span class="badge">ยังไม่รายงานตัว</span>'}
            </div>
          </div>

          <div style="margin:8px 0;font-size:13.5px;">
            พบ <span class="fac-pill"><span class="fac-dot" style="background:${esc(m.opponent_color_hex)}"></span>${esc(m.opponent_short)}</span>
          </div>

          <div class="meta-row">
            <span>วันเวลา: <strong>${fmtDateThai(m.match_date)} ${esc(m.start_time || '-')}–${esc(m.end_time || '-')} น.</strong></span>
            <span>สนาม: <strong>${esc(m.venue_name)}</strong> (คอร์ต ${m.court_no})</span>
          </div>
          <div class="meta-row">
            <span>บทบาทในคู่นี้: <strong>${esc(ROLE_LABELS[m.my_role] || m.my_role)}</strong></span>
            <span>รายชื่อแมตช์: ${statusBadge(m.lineup_status)}</span>
          </div>
          <div class="meta-row">
            <span>เวลาเช็กอิน: <strong>${fmtBangkokDateTime(m.window.open_at)} – ${fmtBangkokTimeOnly(m.window.close_at)}</strong></span>
            <span>${m.window.is_open ? '<span class="badge badge-green">กำลังเปิดรับเช็กอิน</span>' : statusBadge(m.window.effective_status)}</span>
          </div>
          ${m.my_checkin.checked_in ? `
            <div style="font-size:12px;color:var(--brand);margin-top:6px;">
              ยืนยันรายงานตัวเมื่อ ${fmtBangkokDateTime(m.my_checkin.checked_in_at)} (${esc(METHOD_LABELS[m.my_checkin.method] || m.my_checkin.method)})
            </div>
          ` : ''}
        </div>
      `).join('') : '<div class="empty-box">ยังไม่มีตารางแข่งขันที่ประกาศแล้วในรายการของคุณ</div>'}
    </div>
  `;
}

function renderResultsTab(data) {
  const list = data.results || [];
  return `
    <div class="panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">ผลการแข่งขันอย่างเป็นทางการ (${list.length})</h2>
          <div class="panel-sub">แสดงเฉพาะผลที่ฝ่ายจัดการแข่งขันกีฬารับรองแล้วเท่านั้น (ผลร่างและคะแนนสดยังไม่แสดงในหน้านี้)</div>
        </div>
      </div>
      ${list.length ? list.map((r) => `
        <div class="item-card ${r.outcome === 'won' ? 'highlight-live' : ''}">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;">
            <div>
              <strong>${esc(r.match_code)}</strong> · ${esc(r.category_name)}
              <div style="font-size:12px;color:var(--ink-muted);">${esc(r.round_name)} · ${fmtDateThai(r.match_date)}</div>
            </div>
            <div class="btn-row">
              ${r.outcome === 'won' ? '<span class="badge badge-green">ชนะ</span>' : '<span class="badge">แพ้</span>'}
              ${r.medal ? `<span class="badge badge-warn">เหรียญ${esc(r.medal)}</span>` : ''}
              <span class="badge badge-blue">รับรองผล v${r.result_version}</span>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;margin:10px 0 4px;flex-wrap:wrap;">
            <span class="fac-pill"><span class="fac-dot" style="background:${esc(r.home_color_hex)}"></span>${esc(r.home_short)}</span>
            <strong style="font-size:18px;">${r.home_score} : ${r.away_score}</strong>
            <span class="fac-pill"><span class="fac-dot" style="background:${esc(r.away_color_hex)}"></span>${esc(r.away_short)}</span>
            <span style="font-size:12px;color:var(--ink-muted);">(${esc(r.score_unit)})</span>
          </div>
        </div>
      `).join('') : '<div class="empty-box">ยังไม่มีผลการแข่งขันที่ฝ่ายกีฬารับรองอย่างเป็นทางการในรายการของคุณ</div>'}
    </div>
  `;
}

function renderNotificationsTab(data) {
  const list = data.notifications || [];
  const unread = list.filter((n) => !n.is_read).length;
  return `
    <div class="panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">แจ้งเตือนของฉัน (${list.length})</h2>
          <div class="panel-sub">แยกสถานะยังไม่อ่าน (${unread}) และอ่านแล้ว — อัปเดตเมื่อรายชื่อ เวลา/สนาม ช่วงเช็กอิน หรือผลรับรองเปลี่ยน</div>
        </div>
        ${unread > 0 ? '<button type="button" id="btn-read-all" class="btn btn-sm">อ่านทั้งหมด</button>' : ''}
      </div>
      ${list.length ? list.map((n) => `
        <div class="item-card ${n.is_read ? '' : 'highlight-warn'}">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
            <strong>${esc(n.title)}</strong>
            ${n.is_read ? '<span class="badge">อ่านแล้ว</span>' : '<span class="badge badge-blue">ยังไม่อ่าน</span>'}
          </div>
          <div style="font-size:13px;color:var(--ink-muted);margin:4px 0 6px;">${esc(n.message)}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span style="font-size:11.5px;color:var(--ink-soft);">${fmtBangkokDateTime(n.created_at)}</span>
            ${!n.is_read ? `<button type="button" class="btn btn-sm" data-read-ntf="${esc(n.id)}">ทำเครื่องหมายว่าอ่านแล้ว</button>` : ''}
          </div>
        </div>
      `).join('') : '<div class="empty-box">ยังไม่มีการแจ้งเตือน</div>'}
    </div>
  `;
}

function renderBottomTabs() {
  const tabsEl = document.getElementById('portal-tabs');
  if (!tabsEl || !state.authenticated || !state.data) return;
  const unread = state.data.unread_count || 0;
  const tabs = [
    { id: 'pass', label: 'บัตรของฉัน' },
    { id: 'schedule', label: 'ตารางแข่ง' },
    { id: 'results', label: 'ผลการแข่ง' },
    { id: 'notifications', label: unread > 0 ? `แจ้งเตือน (${unread})` : 'แจ้งเตือน' },
  ];
  tabsEl.classList.remove('hidden');
  tabsEl.innerHTML = tabs.map((t) => `
    <button type="button" class="portal-tab-btn ${state.activeTab === t.id ? 'active' : ''}" data-ptab="${esc(t.id)}">
      <span>${esc(t.label)}</span>
    </button>
  `).join('');

  tabsEl.querySelectorAll('[data-ptab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.ptab;
      state.lastRenderedQrKey = null;
      renderAuthenticated(true);
    });
  });
}

function renderAuthenticated(forceDom = false) {
  if (!state.data || !state.authenticated) return;
  const data = state.data;

  const subEl = document.getElementById('portal-sub');
  if (subEl) subEl.textContent = `${data.pass.full_name} · คณะ${data.pass.faculty_short} · อัปเดต ${fmtBangkokTimeOnly(data.server_time)}`;

  const actionsEl = document.getElementById('portal-header-actions');
  if (actionsEl && !actionsEl.querySelector('#btn-portal-logout')) {
    actionsEl.innerHTML = '<button type="button" id="btn-portal-logout" class="btn btn-ghost btn-sm">ออกจากระบบ</button>';
    actionsEl.querySelector('#btn-portal-logout').addEventListener('click', async () => {
      await portalFetch('/api/portal/logout', { method: 'POST' });
      toast('ออกจากระบบบนเครื่องนี้แล้ว', 'info');
      await initPortal();
    });
  }

  renderBottomTabs();

  const main = document.getElementById('portal-main');

  // If on pass tab and QR hasn't changed on silent poll, avoid flickering QR canvas!
  const qrKey = `${data.pass.id}:${data.pass.status}:${data.pass.qr_token || ''}:${(data.pass.approved_categories || []).length}`;
  if (!forceDom && state.activeTab === 'pass' && state.lastRenderedQrKey === qrKey && main.querySelector('#portal-qr-canvas')) {
    return;
  }

  if (state.activeTab === 'pass') {
    main.innerHTML = renderPassTab(data);
    const qrCanvas = main.querySelector('#portal-qr-canvas');
    if (qrCanvas && data.pass.qr_token) {
      drawQrToCanvas(qrCanvas, data.pass.qr_token, 4);
      state.lastRenderedQrKey = qrKey;
    }
    const dlBtn = main.querySelector('#btn-download-png');
    if (dlBtn) {
      dlBtn.addEventListener('click', () => downloadPassCardPng(data.pass, data.edition_name));
    }
  } else if (state.activeTab === 'schedule') {
    main.innerHTML = renderScheduleTab(data);
  } else if (state.activeTab === 'results') {
    main.innerHTML = renderResultsTab(data);
  } else if (state.activeTab === 'notifications') {
    main.innerHTML = renderNotificationsTab(data);
    main.querySelectorAll('[data-read-ntf]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await portalFetch(`/api/portal/notifications/${encodeURIComponent(btn.dataset.readNtf)}/read`, { method: 'POST' });
        await pollPortal(true);
      });
    });
    const readAllBtn = main.querySelector('#btn-read-all');
    if (readAllBtn) {
      readAllBtn.addEventListener('click', async () => {
        await portalFetch('/api/portal/notifications/read-all', { method: 'POST' });
        await pollPortal(true);
      });
    }
  }
}

async function pollPortal(forceDom = false) {
  if (!state.authenticated || state.inFlight) return;
  if (document.visibilityState === 'hidden' && !forceDom) return;
  state.inFlight = true;
  try {
    const res = await portalFetch('/api/portal/me');
    if (res.status === 401) {
      renderUnauthenticated({
        link_valid: false,
        link_status: 'revoked',
        message: res.data?.error || 'สิทธิ์การใช้งานบนเครื่องนี้ถูกยกเลิก กรุณาใช้ลิงก์และรหัสล่าสุดจากสโมสรคณะ',
      });
      return;
    }
    if (res.ok && res.data?.authenticated) {
      if (state.data?.pass?.id !== res.data.pass.id) {
        renderUnauthenticated({link_valid:false, message:'มีการเปลี่ยนบัตรบนเบราว์เซอร์นี้ กรุณาเปิดลิงก์ของคุณอีกครั้ง'});
        return;
      }
      state.data = res.data;
      renderAuthenticated(forceDom);
    }
  } catch {
    updateOfflineBanner();
  } finally {
    state.inFlight = false;
  }
}

function startPolling() {
  stopPolling();
  // Poll every 3.5 seconds (<= 4s requirement)
  state.pollTimer = setInterval(() => pollPortal(false), 3500);
}

function stopPolling() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
}

async function initPortal() {
  updateOfflineBanner();
  const qs = state.portalToken ? `?t=${encodeURIComponent(state.portalToken)}` : '';
  try {
    const res = await portalFetch(`/api/portal/session${qs}`);
    if (res.ok && res.data?.authenticated) {
      state.authenticated = true;
      state.data = res.data;
      renderAuthenticated(true);
      startPolling();
    } else {
      renderUnauthenticated(res.data || { link_valid: false, link_status: 'missing_link' });
    }
  } catch {
    document.getElementById('portal-main').innerHTML = `
      <div class="callout callout-danger">ไม่สามารถเชื่อมต่อระบบได้ กรุณาตรวจสอบเครือข่ายแล้วลองรีเฟรชหน้าเว็บ</div>
    `;
  }
}

window.addEventListener('online', () => {
  updateOfflineBanner();
  if (state.authenticated) pollPortal(true);
});
window.addEventListener('offline', updateOfflineBanner);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.authenticated) pollPortal(false);
});

initPortal();

// API timestamps can be either UTC (audit events) or Bangkok time (windows).
function bangkokWallTime(iso) {
  const value = String(iso);
  const ms = Date.parse(value);
  return Number.isFinite(ms) && /(Z|[+-]\d\d:\d\d)$/.test(value)
    ? new Date(ms + 7 * 3600000).toISOString().slice(0,19) : value;
}
