import { apiGet, apiPost } from '../api.js?v=1.1.0';
import { esc, fmtDateThai, statusBadge, openModal, toast } from '../ui.js?v=1.1.0';
import { icon } from '../icons.js?v=1.1.0';

function cueStatusBadge(status) {
  if (status === 'live') return '<span class="badge badge-green">กำลังดำเนินการ</span>';
  if (status === 'done') return '<span class="badge">เสร็จสิ้น</span>';
  return '<span class="badge badge-blue">รอเริ่มคิว</span>';
}

export async function renderShowOps(container, ctx, params = {}) {
  const { user, bootstrap, reload, setParams } = ctx;
  const activeTab = params.tab || 'cues';

  let showData;
  try {
    showData = await apiGet('/api/show');
  } catch (err) {
    container.innerHTML = `<div class="callout callout-danger">${esc(err.message)}</div>`;
    return;
  }

  const cues = showData.cues;
  const awards = showData.awards;
  const venues = showData.venues || [];
  const isController = ['ceremony_lead', 'director', 'president'].includes(user.role);
  const canManageCues = ['ceremony_lead', 'director'].includes(user.role);
  const isAv = ['av_lead', 'director', 'ceremony_lead'].includes(user.role);

  const activeLiveCue = cues.find((c) => c.status === 'live') || null;
  const liveCue = activeLiveCue || cues.find((c) => c.status !== 'done') || cues[0] || null;
  const nextCue = liveCue ? (cues.find((c) => c.order_no > liveCue.order_no && c.status !== 'done') || null) : null;

  container.innerHTML = `
    <div class="tabs">
      <button class="tab-btn ${activeTab === 'cues' ? 'active' : ''}" data-tab="cues">คุมคิววันงานและความพร้อม (${cues.length})</button>
      <button class="tab-btn ${activeTab === 'mc' ? 'active' : ''}" data-tab="mc">หน้าพิธีกรและสคริปต์</button>
      <button class="tab-btn ${activeTab === 'awards' ? 'active' : ''}" data-tab="awards">ลำดับรับรางวัล (${awards.length})</button>
      <button class="tab-btn ${activeTab === 'av' ? 'active' : ''}" data-tab="av">คิวเสียงและภาพ โสตทัศนูปกรณ์</button>
    </div>

    ${activeTab === 'cues' ? `
      <div class="callout callout-info">
        <strong>หลักการคุมคิวร่วมกัน:</strong>
        แยกการกดรับทราบเวลาออกจากสถานะความพร้อมหน้างาน · เมื่อผู้คุมคิวปรับเวลา ระบบจะสร้างรุ่นคิวใหม่ ขอให้ฝ่ายที่เกี่ยวข้องยืนยันใหม่ เก็บประวัติเดิมไว้ และย้ายสคริปต์กับไฟล์เสียงและภาพตามกิจกรรมให้อัตโนมัติ
      </div>

      ${liveCue ? `
        <div class="grid grid-2" style="margin-bottom:14px;">
          <div class="panel" style="border-left:4px solid var(--brand);margin-bottom:0;">
            <div style="font-size:11.5px;font-weight:700;color:var(--brand);">${activeLiveCue ? 'กำลังดำเนินการตอนนี้' : 'คิวปัจจุบันที่รอเริ่ม'}</div>
            <div style="font-size:16px;font-weight:700;margin-top:2px;">คิวที่ ${liveCue.order_no} · ${esc(liveCue.estimated_time)} น. · ${esc(liveCue.title)}</div>
            <div class="meta-row"><span>รุ่น ${liveCue.version}</span>${liveCue.actual_start ? `<span>เริ่มจริง: ${esc(liveCue.actual_start)} น.</span>` : ''}<span>ยังไม่รับทราบ: ${liveCue.not_acked_count}</span><span>ยังไม่พร้อม: ${liveCue.not_ready_count}</span></div>
          </div>
          <div class="panel" style="border-left:4px solid var(--info);margin-bottom:0;">
            <div style="font-size:11.5px;font-weight:700;color:var(--info);">คิวถัดไป</div>
            <div style="font-size:16px;font-weight:700;margin-top:2px;">${nextCue ? `${esc(nextCue.estimated_time)} น. · ${esc(nextCue.title)}` : 'สิ้นสุดกำหนดการ'}</div>
            <div class="meta-row">${nextCue ? `<span>รุ่น ${nextCue.version}</span><span>ยังไม่รับทราบ: ${nextCue.not_acked_count}</span><span>ยังไม่พร้อม: ${nextCue.not_ready_count}</span>` : ''}</div>
          </div>
        </div>
      ` : ''}

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('clock')} ตารางคิววันสุดท้าย (${fmtDateThai(cues[0]?.cue_date || '2027-01-24')})</h2>
            <div class="panel-sub">แสดงแผนเดิม เวลาล่าสุด เวลาจริง และรายชื่อฝ่ายที่ยังไม่รับทราบหรือยังไม่พร้อม</div>
          </div>
          ${canManageCues ? `
            <div class="btn-row">
              <button class="btn btn-primary btn-sm" id="btn-add-cue">+ เพิ่มคิวใหม่</button>
              <button class="btn btn-sm" id="btn-reorder-cues" ${cues.length < 2 ? 'disabled' : ''}>จัดลำดับคิว</button>
            </div>
          ` : ''}
        </div>

        ${cues.map((c) => {
          const myRow = c.response_matrix.find((m) => m.department_id === user.department_id);
          return `
            <div class="item-card ${c.status === 'live' ? 'highlight-live' : c.not_ready_count > 0 ? 'highlight-warn' : ''}">
              <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start;">
                <div>
                  <span class="badge">คิวที่ ${c.order_no}</span>
                  <span class="badge badge-blue">รุ่น ${c.version}</span>
                  <strong style="font-size:15px;margin-left:4px;">${esc(c.title)}</strong>
                  <div class="meta-row">
                    <span>แผนเดิม: ${esc(c.original_time)} น.</span>
                    <span>ล่าสุด: <strong style="color:${c.estimated_time !== c.original_time ? 'var(--danger)' : 'var(--brand)'};">${esc(c.estimated_time)} น.</strong> (${c.duration_min} นาที)</span>
                    ${c.actual_start ? `<span>เริ่มจริง: ${esc(c.actual_start)} น.</span>` : ''}
                    ${c.actual_end ? `<span>จบจริง: ${esc(c.actual_end)} น.</span>` : ''}
                    <span>เจ้าของคิว: ${esc(c.owner_dept_short || '-')}</span>
                    <span>สถานที่: ${esc(c.venue_name || '-')}</span>
                  </div>
                </div>
                <div class="btn-row">
                  ${cueStatusBadge(c.status)}
                  ${canManageCues ? (
                    c.status === 'live'
                      ? `<button class="btn btn-danger btn-sm" data-cue-status="${esc(c.id)}" data-next-status="done">จบคิว</button>`
                      : c.status === 'done'
                        ? `<button class="btn btn-sm" data-cue-status="${esc(c.id)}" data-next-status="live">เริ่มใหม่</button>`
                        : `<button class="btn btn-primary btn-sm" data-cue-status="${esc(c.id)}" data-next-status="live">เริ่มคิว</button>`
                  ) : ''}
                  ${isController ? `
                    <button class="btn btn-warn btn-sm" data-shift-cue="${esc(c.id)}">ขยับเวลาคิว</button>
                    <button class="btn btn-sm" data-radio-log="${esc(c.id)}">${icon('radio', 14)} บันทึกสถานะแทนฝ่าย</button>
                  ` : ''}
                </div>
              </div>

              ${c.last_change_reason && c.version > 1 ? `<div class="callout callout-warn" style="margin:8px 0;padding:7px 10px;font-size:12px;"><strong>อัปเดตล่าสุด (รุ่น ${c.version} โดย ${esc(c.last_announced_by || '-')}):</strong> ${esc(c.last_change_reason)} ${c.radio_text ? `<br/><button class="btn btn-sm" style="margin-top:4px;" data-copy-text="${esc(c.radio_text)}">คัดลอกข้อความประกาศคิว</button>` : ''}</div>` : ''}

              ${myRow ? `
                <div style="margin:10px 0;padding:10px 12px;background:var(--brand-soft);border:1px solid var(--brand-border);border-radius:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                  <div style="font-size:12.5px;">
                    <strong>สถานะฝ่ายของคุณ (${esc(myRow.department_short)}) สำหรับรุ่น ${c.version}:</strong>
                    รับทราบ: ${myRow.acknowledged ? '<span class="badge badge-green">รับทราบแล้ว</span>' : '<span class="badge badge-red">ยังไม่รับทราบ</span>'} ·
                    ความพร้อม: ${statusBadge(myRow.readiness)}
                  </div>
                  <div class="btn-row">
                    ${!myRow.acknowledged ? `<button class="btn btn-sm" data-cue-ack="${esc(c.id)}">รับทราบคิวรุ่น ${c.version}</button>` : ''}
                    <button class="btn btn-primary btn-sm" data-cue-ready="${esc(c.id)}" data-state="ready">พร้อมแล้ว</button>
                    <button class="btn btn-sm" data-cue-ready="${esc(c.id)}" data-state="preparing">กำลังเตรียม</button>
                    <button class="btn btn-danger btn-sm" data-cue-ready="${esc(c.id)}" data-state="issue">ติดปัญหา</button>
                  </div>
                </div>
              ` : ''}

              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
                ${c.response_matrix.map((m) => `
                  <span class="badge ${m.readiness === 'ready' ? 'badge-green' : m.readiness === 'issue' ? 'badge-red' : m.acknowledged ? 'badge-warn' : ''}">
                    ${esc(m.department_short)}:
                    ${m.acknowledged ? 'รับทราบแล้ว' : 'ยังไม่รับทราบ'} ·
                    ${m.readiness === 'ready' ? 'พร้อม' : m.readiness === 'preparing' ? 'กำลังเตรียม' : m.readiness === 'issue' ? `ติดปัญหา (${esc(m.issue_reason)})` : 'รอความพร้อม'}
                    ${m.channel === 'radio' ? ' (แจ้งหน้างาน)' : ''}
                  </span>
                `).join('')}
              </div>

              ${c.history_responses && c.history_responses.length ? `
                <div style="font-size:11.5px;color:var(--ink-soft);margin-top:6px;">
                  ประวัติการยืนยันรุ่นก่อนหน้า: เก็บไว้ครบ ${c.history_responses.length} รายการ (เมื่อเวลาเปลี่ยน ระบบขอให้ยืนยันใหม่สำหรับรุ่น ${c.version})
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    ` : activeTab === 'mc' ? `
      ${liveCue && liveCue.mc_script ? `
        <div class="mc-stage">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div>
              <span class="badge badge-green">คิวปัจจุบัน #${liveCue.order_no} · ${esc(liveCue.estimated_time)} น.</span>
              <span class="badge">สคริปต์รุ่น ${liveCue.mc_script.version} (${liveCue.mc_script.script_stage === 'live' ? 'ฉบับใช้จริง' : 'ฉบับซ้อม'})</span>
            </div>
            <button class="btn btn-sm" id="btn-print-mc" style="background:#fff;color:#181a1c;">พิมพ์ชุดสำรอง</button>
          </div>
          <h2 style="margin:10px 0 4px;font-size:20px;">${esc(liveCue.title)}</h2>
          ${liveCue.mc_script.controller_note ? `<div style="color:#86efac;font-size:13px;">ข้อความจากผู้ควบคุมคิว: ${esc(liveCue.mc_script.controller_note)}</div>` : ''}
          <div class="mc-stage-spoken">${esc(liveCue.mc_script.spoken_text)}</div>
          ${liveCue.mc_script.vip_pronunciation ? `<div style="margin-bottom:8px;font-size:14px;color:#93c5fd;"><strong>คำอ่านชื่อแขกผู้มีเกียรติ:</strong> ${esc(liveCue.mc_script.vip_pronunciation)}</div>` : ''}
          <div class="mc-stage-backstage"><strong>คำสั่งหลังเวที (ไม่อ่านออกไมค์):</strong> ${esc(liveCue.mc_script.backstage_cue)}</div>
          ${nextCue ? `<div style="margin-top:12px;font-size:13px;color:#d1d5db;"><strong>คิวถัดไป:</strong> ${esc(nextCue.estimated_time)} น. — ${esc(nextCue.title)}</div>` : ''}
        </div>
      ` : ''}

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('megaphone')} สคริปต์พิธีกรทั้งหมด (ผูกกับกิจกรรม ไม่ผูกกับเลขลำดับ)</h2>
            <div class="panel-sub">เมื่อสลับคิวหรือเลื่อนเวลา สคริปต์จะติดตามกิจกรรมเดิมไปโดยอัตโนมัติ</div>
          </div>
        </div>
        ${cues.map((c) => c.mc_script ? `
          <div class="item-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div><strong>คิวที่ ${c.order_no} (${esc(c.estimated_time)} น.) — ${esc(c.title)}</strong></div>
              ${canManageCues ? `<button class="btn btn-sm" data-edit-script="${esc(c.activity_id)}">แก้ไขสคริปต์</button>` : ''}
            </div>
            <div style="margin:8px 0;font-size:13.5px;"><strong>คำอ่านออกไมค์:</strong> ${esc(c.mc_script.spoken_text)}</div>
            <div style="font-size:12.5px;color:var(--warn);"><strong>หลังเวที:</strong> ${esc(c.mc_script.backstage_cue)}</div>
            ${c.mc_script.vip_pronunciation ? `<div style="font-size:12.5px;color:var(--info);"><strong>คำอ่านชื่อแขก:</strong> ${esc(c.mc_script.vip_pronunciation)}</div>` : ''}
          </div>
        ` : '').join('')}
      </div>
    ` : activeTab === 'awards' ? `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('trophy')} ลำดับพิธีรับรางวัล</h2>
            <div class="panel-sub">ตรวจสอบว่าผู้รับมาถึงจุดรวมตัวหรือยัง และเตือนหากรายการใดยังมีผลถูกพักอยู่ก่อนส่งชื่อให้พิธีกร</div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>ลำดับและรายการรางวัล</th><th>ผู้มอบและผู้รับ</th><th>จุดรวมตัวและไฟล์จอ</th><th>สถานะมาถึงจุดรวมตัว</th><th>จัดการ</th></tr></thead>
            <tbody>
              ${awards.map((a) => `
                <tr>
                  <td>
                    <strong>#${a.order_no} ${esc(a.title)}</strong>
                    ${a.is_held ? '<div class="badge badge-red" style="margin-top:4px;">งดประกาศ: ผลกำลังถูกพักอยู่</div>' : '<div class="badge badge-green" style="margin-top:4px;">ผลรับรองพร้อมมอบ</div>'}
                  </td>
                  <td>
                    <div><strong>ผู้มอบ:</strong> ${esc(a.presenter_name)}</div>
                    <div style="font-size:12px;color:var(--ink-muted);">${esc(a.recipient_label)}</div>
                  </td>
                  <td>
                    <div>${esc(a.staging_point)} (${esc(a.trophy_preparer)})</div>
                    <div style="font-size:11.5px;color:var(--ink-soft);">ไฟล์ขึ้นจอ: ${esc(a.screen_file_ref)}</div>
                  </td>
                  <td>${statusBadge(a.arrived_status)}</td>
                  <td>
                    ${['ceremony_lead', 'welfare_lead', 'director', 'sports_lead'].includes(user.role) ? `
                      <button class="btn btn-sm ${a.arrived_status === 'arrived' ? '' : 'btn-primary'}" data-toggle-award="${esc(a.id)}" data-next="${a.arrived_status === 'arrived' ? 'waiting' : 'arrived'}">
                        ${a.arrived_status === 'arrived' ? 'เปลี่ยนเป็นรอมาถึง' : 'แจ้งมาถึงแล้ว'}
                      </button>
                    ` : '-'}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('radio')} คิวเสียง ภาพ และแผนสำรอง ฝ่ายโสตทัศนูปกรณ์</h2>
            <div class="panel-sub">ไฟล์เสียงและภาพเรียงตามลำดับคิวล่าสุดโดยอัตโนมัติ — เตือนทันทีหากไฟล์อ้างอิงเปิดไม่ได้เพื่อสลับใช้ไฟล์สำรอง</div>
          </div>
        </div>

        ${cues.map((c) => {
          const av = c.av_cue;
          if (!av) return '';
          const fileBroken = av.doc_access_status && av.doc_access_status !== 'accessible';
          return `
            <div class="item-card ${fileBroken ? 'highlight-urgent' : av.using_backup ? 'highlight-warn' : ''}">
              <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;">
                <div>
                  <span class="badge">คิวที่ ${c.order_no} · ${esc(c.estimated_time)} น.</span>
                  <strong>${esc(c.title)}</strong>
                </div>
                <div class="btn-row">
                  ${av.mic_tested ? '<span class="badge badge-green">ตรวจไมค์แล้ว</span>' : '<span class="badge badge-warn">ยังไม่ตรวจไมค์</span>'}
                  ${av.screen_tested ? '<span class="badge badge-green">ตรวจจอแล้ว</span>' : '<span class="badge badge-warn">ยังไม่ตรวจจอ</span>'}
                  ${av.using_backup ? '<span class="badge badge-warn">กำลังใช้ไฟล์สำรองในเครื่อง</span>' : ''}
                </div>
              </div>
              <div style="margin:8px 0;font-size:13px;">
                <strong>ไฟล์สื่อที่อนุมัติ:</strong> ${esc(av.media_title)} (${esc(av.file_version)}) · ผู้คุม: ${esc(av.operator_name)}
              </div>
              ${fileBroken ? `<div class="callout callout-danger" style="padding:7px 10px;margin:6px 0;font-size:12px;"><strong>เตือนไฟล์อ้างอิงมีปัญหา:</strong> กรุณาสลับใช้ไฟล์สำรองในเครื่องทันที</div>` : ''}
              <div class="meta-row">
                <span>จุดเริ่มเล่น: ${esc(av.start_trigger)}</span>
                <span>จุดหยุด: ${esc(av.stop_trigger)}</span>
                <span><strong>แผนสำรอง:</strong> ${esc(av.backup_plan)}</span>
              </div>
              ${isAv ? `
                <div class="btn-row" style="margin-top:10px;">
                  <button class="btn btn-sm" data-av-toggle="${esc(c.activity_id)}" data-field="mic_tested" data-val="${av.mic_tested ? 0 : 1}">${av.mic_tested ? 'ยกเลิกสถานะตรวจไมค์' : 'ยืนยันตรวจไมค์ผ่าน'}</button>
                  <button class="btn btn-sm" data-av-toggle="${esc(c.activity_id)}" data-field="screen_tested" data-val="${av.screen_tested ? 0 : 1}">${av.screen_tested ? 'ยกเลิกสถานะตรวจจอ' : 'ยืนยันตรวจจอผ่าน'}</button>
                  <button class="btn btn-warn btn-sm" data-av-toggle="${esc(c.activity_id)}" data-field="using_backup" data-val="${av.using_backup ? 0 : 1}">${av.using_backup ? 'กลับไปใช้ไฟล์หลัก' : 'สลับใช้ไฟล์สำรองในเครื่อง'}</button>
                  <button class="btn btn-sm" data-edit-av="${esc(c.activity_id)}">แก้ไขสื่อและแผนสำรอง</button>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;

  container.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => setParams({ ...params, tab: b.dataset.tab }));
  });

  // Copy broadcast text
  container.querySelectorAll('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copyText);
        toast('คัดลอกข้อความประกาศคิวเรียบร้อย', 'success');
      } catch {
        toast('ข้อความพร้อมใช้งาน กรุณาคัดลอกจากกล่องข้อความ', 'info');
      }
    });
  });

  // Print MC backup sheet
  const printBtn = container.querySelector('#btn-print-mc');
  if (printBtn) printBtn.addEventListener('click', () => window.print());

  // Shift Cue Modal
  container.querySelectorAll('[data-shift-cue]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = cues.find((x) => x.id === btn.dataset.shiftCue);
      if (!c) return;
      openModal(`ขยับเวลาคิว: ${c.title} (รุ่นปัจจุบัน ${c.version})`, `
        <form id="form-shift" class="form-grid">
          <div class="form-field">
            <label class="form-label">ขยับเวลา (นาที เช่น +30 หรือ -15)</label>
            <input class="input" type="number" name="delta_minutes" value="30" required />
          </div>
          <div class="form-field" style="justify-content:flex-end;">
            <label style="display:flex;align-items:center;gap:6px;margin-top:20px;">
              <input type="checkbox" name="cascade" checked /> เลื่อนคิวถัดไปทั้งหมดตามไปด้วย
            </label>
          </div>
          <div class="form-field full">
            <label class="form-label">เหตุผลการปรับเวลา *</label>
            <input class="input" name="reason" required value="ขบวนพาเหรดตั้งแถวช้ากว่ากำหนด 30 นาที" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-warn">ประกาศเวลาใหม่และขอให้ยืนยันใหม่</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-shift').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          try {
            const res = await apiPost(`/api/show/cues/${c.id}/shift`, {
              delta_minutes: Number(fd.delta_minutes),
              cascade: body.querySelector('[name=cascade]').checked,
              reason: fd.reason,
              expected_version: c.version,
            });
            close();
            openModal('ประกาศคิวฉบับใหม่เรียบร้อย — ข้อความสำหรับแจ้งทีมงาน', `
              <div class="callout callout-green">ปรับเวลาคิวที่กระทบทั้งหมด ${res.affected_count} รายการ และแจ้งให้ฝ่ายที่เกี่ยวข้องยืนยันความพร้อมใหม่แล้ว</div>
              <textarea class="input" rows="6" readonly>${esc(res.broadcast_text)}</textarea>
            `);
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Start / End Cue with confirmation & single active live cue protection
  container.querySelectorAll('[data-cue-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = cues.find((x) => x.id === btn.dataset.cueStatus);
      const nextStatus = btn.dataset.nextStatus;
      if (!c || !nextStatus) return;

      if (nextStatus === 'done') {
        openModal(`ยืนยันจบคิวที่ ${c.order_no}: ${c.title}`, `
          <form id="form-cue-status" class="form-grid">
            <div class="form-field full">
              <div class="callout callout-info" style="margin:0;">
                ระบบจะบันทึก<strong>เวลาจบจริงตามเวลาประเทศไทย</strong> และเปลี่ยนสถานะคิวนี้เป็น <strong>เสร็จสิ้น</strong>
              </div>
            </div>
            <div class="form-field full btn-row" style="justify-content:flex-end;">
              <button type="button" class="btn btn-sm" id="btn-cancel-status">ยกเลิก</button>
              <button type="submit" class="btn btn-danger">ยืนยันจบคิว</button>
            </div>
          </form>
        `, (body, close) => {
          body.querySelector('#btn-cancel-status').addEventListener('click', close);
          body.querySelector('#form-cue-status').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              const res = await apiPost(`/api/show/cues/${c.id}/status`, {
                status: 'done',
                expected_version: c.version,
              });
              toast(`จบคิวที่ ${c.order_no} แล้ว (เวลาจบจริง ${res.recorded_time_bkk || res.cue?.actual_end || '-'} น.)`, 'success');
              close();
              await reload();
            } catch (err) { toast(err.message, 'error'); }
          });
        });
        return;
      }

      const otherLive = cues.find((x) => x.status === 'live' && x.id !== c.id);
      openModal(`ยืนยันเริ่มคิวที่ ${c.order_no}: ${c.title}`, `
        <form id="form-cue-status" class="form-grid">
          <div class="form-field full">
            ${otherLive ? `
              <div class="callout callout-warn" style="margin:0 0 10px;">
                <strong>มีคิวกำลังดำเนินการอยู่แล้ว:</strong> คิวที่ ${otherLive.order_no} ${esc(otherLive.title)}<br/>
                ระบบกำหนดให้มีคิวที่กำลังดำเนินการได้ครั้งละ 1 คิวเท่านั้น เพื่อไม่ให้หน้าพิธีกรและฝ่ายโสตฯ สับสน
              </div>
              <label style="display:flex;align-items:flex-start;gap:8px;font-size:13px;cursor:pointer;">
                <input type="checkbox" name="end_active_cue" required style="margin-top:3px;" />
                <span>ยืนยัน<strong>จบคิวเดิม (คิวที่ ${otherLive.order_no} ${esc(otherLive.title)})</strong> พร้อมบันทึกเวลาจบจริง แล้วเริ่มคิวนี้ทันที</span>
              </label>
            ` : `
              <div class="callout callout-info" style="margin:0;">
                ระบบจะบันทึก<strong>เวลาเริ่มจริงตามเวลาประเทศไทย</strong> และสลับหน้าพิธีกรไปยังคิวนี้ทันที
              </div>
            `}
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn btn-sm" id="btn-cancel-status">ยกเลิก</button>
            <button type="submit" class="btn btn-primary">${otherLive ? 'จบคิวเดิมและเริ่มคิวนี้' : 'ยืนยันเริ่มคิว'}</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#btn-cancel-status').addEventListener('click', close);
        body.querySelector('#form-cue-status').addEventListener('submit', async (e) => {
          e.preventDefault();
          const endActive = Boolean(otherLive && body.querySelector('[name=end_active_cue]')?.checked);
          try {
            const res = await apiPost(`/api/show/cues/${c.id}/status`, {
              status: 'live',
              expected_version: c.version,
              end_active_cue: endActive,
            });
            toast(`เริ่มคิวที่ ${c.order_no} แล้ว (เวลาเริ่มจริง ${res.recorded_time_bkk || res.cue?.actual_start || '-'} น.)`, 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Add New Show Cue Modal (with matching editable MC script & AV cue rows)
  const addCueBtn = container.querySelector('#btn-add-cue');
  if (addCueBtn) {
    addCueBtn.addEventListener('click', () => {
      const defaultDate = cues[0]?.cue_date || bootstrap.edition?.final_day || '2027-01-24';
      const defaultChecked = new Set(['dept-1', 'dept-5', 'dept-9']);
      openModal('เพิ่มคิววันงานใหม่ (พร้อมสคริปต์พิธีกรและคิวเสียงและภาพ)', `
        <form id="form-add-cue" class="form-grid">
          <div class="form-field full">
            <label class="form-label">ชื่อคิวหรือกิจกรรม *</label>
            <input class="input" name="title" required maxlength="200" placeholder="เช่น การแสดงเปิดสนามจากชมรมดนตรี" />
          </div>
          <div class="form-field">
            <label class="form-label">ฝ่ายผู้รับผิดชอบหลัก *</label>
            <select class="input" name="owner_department_id" required>
              ${bootstrap.departments.map((d) => `<option value="${esc(d.id)}" ${d.id === 'dept-5' ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">สถานที่จัดกิจกรรม</label>
            <select class="input" name="venue_id">
              <option value="">— ไม่ระบุ / พื้นที่ส่วนกลาง —</option>
              ${venues.map((v) => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">วันที่จัดกิจกรรม *</label>
            <input class="input" type="date" name="cue_date" required value="${esc(defaultDate)}" />
          </div>
          <div class="form-field">
            <label class="form-label">เวลาเริ่มตามแผน (24 ชม.) *</label>
            <input class="input" type="time" name="original_time" required value="16:30" />
          </div>
          <div class="form-field">
            <label class="form-label">ระยะเวลา (นาที) *</label>
            <input class="input" type="number" name="duration_min" min="1" max="600" required value="30" />
          </div>
          <div class="form-field">
            <label class="form-label">หมายเหตุเงื่อนไขก่อนเริ่มคิว</label>
            <input class="input" name="dependency_note" placeholder="เช่น รอทีมแสดงพร้อมหลังเวที 10 นาที" />
          </div>
          <div class="form-field full">
            <label class="form-label">ฝ่ายที่ต้องกดรับทราบและยืนยันความพร้อม *</label>
            <div style="display:flex;flex-wrap:wrap;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg-soft, #f8fafc);">
              ${bootstrap.departments.map((d) => `
                <label style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;cursor:pointer;">
                  <input type="checkbox" name="req_dept" value="${esc(d.id)}" ${defaultChecked.has(d.id) ? 'checked' : ''} />
                  <span>${esc(d.short_name)}</span>
                </label>
              `).join('')}
            </div>
          </div>

          <div class="form-field full" style="margin-top:4px;padding-top:8px;border-top:1px solid var(--border);">
            <strong style="font-size:13px;">สคริปต์พิธีกร (แก้ไขเพิ่มเติมได้ในแท็บหน้าพิธีกร)</strong>
          </div>
          <div class="form-field full">
            <label class="form-label">คำพูดอ่านออกไมค์</label>
            <textarea class="input" name="spoken_text" rows="2" placeholder="ระบุบทพูดเบื้องต้นสำหรับพิธีกร (เว้นว่างได้ ระบบจะสร้างโครงให้)"></textarea>
          </div>
          <div class="form-field">
            <label class="form-label">คำสั่งหลังเวที</label>
            <input class="input" name="backstage_cue" placeholder="เช่น ให้สัญญาณโสตฯ เปิดไฟเวที" />
          </div>
          <div class="form-field">
            <label class="form-label">คำอ่านชื่อแขกผู้มีเกียรติ</label>
            <input class="input" name="vip_pronunciation" placeholder="ถ้ามี" />
          </div>

          <div class="form-field full" style="margin-top:4px;padding-top:8px;border-top:1px solid var(--border);">
            <strong style="font-size:13px;">คิวเสียงและภาพ ฝ่ายโสตฯ (แก้ไขเพิ่มเติมได้ในแท็บคิวเสียงและภาพ)</strong>
          </div>
          <div class="form-field">
            <label class="form-label">ชื่อไฟล์หรือสื่อที่ใช้งาน</label>
            <input class="input" name="media_title" placeholder="เช่น เพลงประกอบและกราฟิกขึ้นจอ" />
          </div>
          <div class="form-field">
            <label class="form-label">ผู้ควบคุมสื่อ</label>
            <input class="input" name="operator_name" value="ฝ่ายโสตทัศนูปกรณ์" />
          </div>
          <div class="form-field">
            <label class="form-label">จุดเริ่มเล่น</label>
            <input class="input" name="start_trigger" placeholder="เช่น เปิดเมื่อพิธีกรเชิญขึ้นเวที" />
          </div>
          <div class="form-field">
            <label class="form-label">แผนสำรองในเครื่อง</label>
            <input class="input" name="backup_plan" placeholder="เช่น แฟลชไดรฟ์สำรองช่อง B" />
          </div>

          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn btn-sm" id="btn-cancel-add-cue">ยกเลิก</button>
            <button type="submit" class="btn btn-primary">สร้างคิวพร้อมสคริปต์และคิวโสตฯ</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#btn-cancel-add-cue').addEventListener('click', close);
        const submitIdemKey = `add-cue-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        body.querySelector('#form-add-cue').addEventListener('submit', async (e) => {
          e.preventDefault();
          const form = e.target;
          const reqDepts = Array.from(form.querySelectorAll('input[name="req_dept"]:checked')).map((el) => el.value);
          if (reqDepts.length === 0) {
            toast('กรุณาเลือกฝ่ายที่เกี่ยวข้องอย่างน้อย 1 ฝ่าย', 'error');
            return;
          }
          const fd = Object.fromEntries(new FormData(form).entries());
          try {
            await apiPost('/api/show/cues', {
              title: fd.title,
              owner_department_id: fd.owner_department_id,
              required_departments: reqDepts,
              venue_id: fd.venue_id || null,
              cue_date: fd.cue_date,
              original_time: fd.original_time,
              duration_min: Number(fd.duration_min),
              dependency_note: fd.dependency_note || '',
              mc_script: {
                spoken_text: fd.spoken_text || '',
                backstage_cue: fd.backstage_cue || '',
                vip_pronunciation: fd.vip_pronunciation || '',
              },
              av_cue: {
                media_title: fd.media_title || '',
                operator_name: fd.operator_name || '',
                start_trigger: fd.start_trigger || '',
                backup_plan: fd.backup_plan || '',
              },
            }, { idempotencyKey: submitIdemKey });
            toast('เพิ่มคิวใหม่พร้อมสคริปต์พิธีกรและคิวโสตฯ เรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  // Interactive Reorder Modal (choose actual order of any cues; scripts & media follow activity)
  const reorderBtn = container.querySelector('#btn-reorder-cues');
  if (reorderBtn && cues.length >= 2) {
    reorderBtn.addEventListener('click', () => {
      const initialIds = cues.map((c) => c.id);
      let draftOrder = cues.map((c) => ({ ...c }));

      openModal('จัดลำดับคิววันงาน', `
        <div class="callout callout-info" style="margin-top:0;font-size:12.5px;">
          เลือกย้ายคิวใดก็ได้ไปยังลำดับที่ต้องการ · สคริปต์พิธีกรและคิวเสียงและภาพจะติดตามกิจกรรมเดิมโดยอัตโนมัติ คิวที่เปลี่ยนลำดับจะปรับรุ่นและแจ้งฝ่ายที่เกี่ยวข้องรับทราบใหม่
        </div>
        <div id="reorder-list" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;"></div>
        <form id="form-reorder" class="form-grid">
          <div class="form-field full">
            <label class="form-label">เหตุผลการปรับลำดับคิว (ไม่บังคับ)</label>
            <input class="input" name="reason" placeholder="เช่น ปรับลำดับคิวหน้างานตามความพร้อมขบวน" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn btn-sm" id="btn-cancel-reorder">ยกเลิก</button>
            <button type="submit" class="btn btn-primary" id="btn-save-reorder" disabled>บันทึกลำดับคิวใหม่</button>
          </div>
        </form>
      `, (body, close) => {
        const listEl = body.querySelector('#reorder-list');
        const saveBtn = body.querySelector('#btn-save-reorder');
        body.querySelector('#btn-cancel-reorder').addEventListener('click', close);

        function renderList() {
          const changed = draftOrder.some((c, idx) => c.id !== initialIds[idx]);
          saveBtn.disabled = !changed;
          listEl.innerHTML = draftOrder.map((c, idx) => {
            const moved = c.order_no !== idx + 1;
            return `
              <div class="item-card ${moved ? 'highlight-warn' : ''}" style="margin:0;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <div style="min-width:0;flex:1;">
                  <div>
                    <span class="badge ${moved ? 'badge-warn' : 'badge-blue'}">คิวที่ ${idx + 1}</span>
                    ${moved ? `<span style="font-size:11.5px;color:var(--ink-soft);">(เดิมคิวที่ ${c.order_no})</span>` : ''}
                    <strong style="margin-left:4px;font-size:13.5px;">${esc(c.title)}</strong>
                  </div>
                  <div style="font-size:12px;color:var(--ink-soft);margin-top:2px;">
                    ${esc(c.estimated_time)} น. · รุ่น ${c.version} · ${c.status === 'live' ? 'กำลังดำเนินการ' : c.status === 'done' ? 'เสร็จสิ้น' : 'รอเริ่มคิว'}
                  </div>
                </div>
                <div class="btn-row" style="flex-shrink:0;">
                  <select class="input" data-pos-select="${idx}" aria-label="เลือกลำดับคิว" style="width:auto;padding:4px 8px;font-size:12.5px;">
                    ${draftOrder.map((_, pos) => `<option value="${pos}" ${pos === idx ? 'selected' : ''}>ลำดับที่ ${pos + 1}</option>`).join('')}
                  </select>
                  <button type="button" class="btn btn-sm" data-move-up="${idx}" ${idx === 0 ? 'disabled' : ''}>ขึ้น</button>
                  <button type="button" class="btn btn-sm" data-move-down="${idx}" ${idx === draftOrder.length - 1 ? 'disabled' : ''}>ลง</button>
                </div>
              </div>
            `;
          }).join('');

          listEl.querySelectorAll('[data-move-up]').forEach((b) => {
            b.addEventListener('click', () => {
              const idx = Number(b.dataset.moveUp);
              if (idx > 0) {
                [draftOrder[idx - 1], draftOrder[idx]] = [draftOrder[idx], draftOrder[idx - 1]];
                renderList();
              }
            });
          });
          listEl.querySelectorAll('[data-move-down]').forEach((b) => {
            b.addEventListener('click', () => {
              const idx = Number(b.dataset.moveDown);
              if (idx < draftOrder.length - 1) {
                [draftOrder[idx], draftOrder[idx + 1]] = [draftOrder[idx + 1], draftOrder[idx]];
                renderList();
              }
            });
          });
          listEl.querySelectorAll('[data-pos-select]').forEach((sel) => {
            sel.addEventListener('change', () => {
              const fromIdx = Number(sel.dataset.posSelect);
              const toIdx = Number(sel.value);
              if (fromIdx !== toIdx) {
                const [item] = draftOrder.splice(fromIdx, 1);
                draftOrder.splice(toIdx, 0, item);
                renderList();
              }
            });
          });
        }

        renderList();

        body.querySelector('#form-reorder').addEventListener('submit', async (e) => {
          e.preventDefault();
          const reason = String(new FormData(e.target).get('reason') || '').trim();
          try {
            const res = await apiPost('/api/show/cues/reorder', {
              cue_ids: draftOrder.map((c) => c.id),
              expected_versions: Object.fromEntries(cues.map((c) => [c.id, c.version])),
              reason,
            });
            toast(`จัดลำดับคิวใหม่เรียบร้อย (อัปเดต ${res.changed_count ?? 0} คิว สคริปต์และไฟล์เสียงและภาพย้ายตามกิจกรรมแล้ว)`, 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  // Acknowledge only (separated from Readiness)
  container.querySelectorAll('[data-cue-ack]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const c = cues.find((x) => x.id === btn.dataset.cueAck);
      try {
        await apiPost(`/api/show/cues/${btn.dataset.cueAck}/respond`, {
          acknowledged: true,
          readiness: 'pending',
          expected_version: c?.version,
        });
        toast('บันทึกรับทราบคิวฉบับล่าสุดแล้ว กรุณากดยืนยันความพร้อมเมื่อเตรียมงานเสร็จ', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Readiness response
  container.querySelectorAll('[data-cue-ready]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const cueId = btn.dataset.cueReady;
      const state = btn.dataset.state;
      const c = cues.find((x) => x.id === cueId);
      if (state === 'issue') {
        openModal('แจ้งติดปัญหาสำหรับคิวนี้', `
          <form id="form-cue-iss" class="form-grid">
            <div class="form-field full">
              <label class="form-label">สาเหตุที่ติดปัญหา *</label>
              <input class="input" name="issue_reason" required placeholder="เช่น ไมโครโฟนลอยตัวที่ 2 แบตอ่อนกำลังเปลี่ยนถ่าน" />
            </div>
            <div class="form-field full btn-row" style="justify-content:flex-end;">
              <button type="submit" class="btn btn-danger">แจ้งติดปัญหา</button>
            </div>
          </form>
        `, (body, close) => {
          body.querySelector('#form-cue-iss').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              await apiPost(`/api/show/cues/${cueId}/respond`, {
                acknowledged: true,
                readiness: 'issue',
                issue_reason: new FormData(e.target).get('issue_reason'),
                expected_version: c?.version,
              });
              toast('บันทึกสถานะติดปัญหาให้ผู้คุมคิวทราบแล้ว', 'success');
              close();
              await reload();
            } catch (err) { toast(err.message, 'error'); }
          });
        });
        return;
      }
      try {
        await apiPost(`/api/show/cues/${cueId}/respond`, {
          acknowledged: true,
          readiness: state,
          expected_version: c?.version,
        });
        toast(state === 'ready' ? 'ยืนยันความพร้อมเรียบร้อย' : 'อัปเดตสถานะเป็นกำลังเตรียม', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Log on behalf of department (on-site / radio)
  container.querySelectorAll('[data-radio-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = cues.find((x) => x.id === btn.dataset.radioLog);
      if (!c) return;
      openModal(`บันทึกสถานะคิวแทนฝ่าย — ${c.title}`, `
        <form id="form-radio" class="form-grid">
          <div class="form-field">
            <label class="form-label">ฝ่ายที่แจ้งสถานะ</label>
            <select class="input" name="department_id">
              ${bootstrap.departments.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">สถานะความพร้อมที่แจ้ง</label>
            <select class="input" name="readiness">
              <option value="ready">พร้อมแล้ว</option>
              <option value="preparing">กำลังเตรียม</option>
              <option value="issue">ติดปัญหา</option>
            </select>
          </div>
          <div class="form-field full">
            <label class="form-label">ชื่อผู้แจ้งสถานะ *</label>
            <input class="input" name="reported_by_name" required placeholder="ระบุชื่อผู้แจ้งสถานะของฝ่าย" />
          </div>
          <div class="form-field full">
            <label class="form-label">หมายเหตุหรือสาเหตุ (กรณีติดปัญหา)</label>
            <input class="input" name="issue_reason" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกสถานะแทนฝ่าย</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-radio').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          try {
            await apiPost(`/api/show/cues/${c.id}/respond`, { ...fd, channel: 'radio', acknowledged: true, expected_version: c.version });
            toast('บันทึกสถานะคิวแทนฝ่ายเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Edit MC Script
  container.querySelectorAll('[data-edit-script]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = cues.find((x) => x.activity_id === btn.dataset.editScript);
      if (!c || !c.mc_script) return;
      openModal(`แก้ไขสคริปต์พิธีกร: ${c.title}`, `
        <form id="form-script" class="form-grid">
          <div class="form-field full">
            <label class="form-label">คำพูดอ่านออกไมค์</label>
            <textarea class="input" name="spoken_text" rows="4">${esc(c.mc_script.spoken_text)}</textarea>
          </div>
          <div class="form-field full">
            <label class="form-label">คำสั่งหลังเวที (แยกจากคำอ่าน)</label>
            <textarea class="input" name="backstage_cue">${esc(c.mc_script.backstage_cue)}</textarea>
          </div>
          <div class="form-field">
            <label class="form-label">คำอ่านชื่อแขกผู้มีเกียรติ</label>
            <input class="input" name="vip_pronunciation" value="${esc(c.mc_script.vip_pronunciation || '')}" />
          </div>
          <div class="form-field">
            <label class="form-label">ข้อความด่วนจากผู้คุมคิวถึงพิธีกร</label>
            <input class="input" name="controller_note" value="${esc(c.mc_script.controller_note || '')}" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกสคริปต์รุ่นใหม่</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-script').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost(`/api/show/scripts/${c.activity_id}`, Object.fromEntries(new FormData(e.target).entries()));
            toast('บันทึกสคริปต์พิธีกรเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Toggle Award Arrived
  container.querySelectorAll('[data-toggle-award]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost(`/api/show/awards/${btn.dataset.toggleAward}/status`, { arrived_status: btn.dataset.next });
        toast('อัปเดตสถานะผู้รับรางวัลที่จุดรวมตัวแล้ว', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // AV Toggles
  container.querySelectorAll('[data-av-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost(`/api/show/av/${btn.dataset.avToggle}`, { [btn.dataset.field]: Number(btn.dataset.val) === 1 });
        toast('อัปเดตสถานะคิวโสตทัศนูปกรณ์แล้ว', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Edit AV Cue Details
  container.querySelectorAll('[data-edit-av]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = cues.find((x) => x.activity_id === btn.dataset.editAv);
      if (!c || !c.av_cue) return;
      const av = c.av_cue;
      openModal(`แก้ไขคิวเสียงและภาพ: ${c.title}`, `
        <form id="form-av-edit" class="form-grid">
          <div class="form-field full">
            <label class="form-label">ชื่อไฟล์หรือสื่อที่อนุมัติ *</label>
            <input class="input" name="media_title" required value="${esc(av.media_title)}" />
          </div>
          <div class="form-field">
            <label class="form-label">รุ่นไฟล์</label>
            <input class="input" name="file_version" value="${esc(av.file_version || 'v1')}" />
          </div>
          <div class="form-field">
            <label class="form-label">ผู้ควบคุมสื่อ</label>
            <input class="input" name="operator_name" value="${esc(av.operator_name || '')}" />
          </div>
          <div class="form-field">
            <label class="form-label">จุดเริ่มเล่น</label>
            <input class="input" name="start_trigger" value="${esc(av.start_trigger || '')}" />
          </div>
          <div class="form-field">
            <label class="form-label">จุดหยุด</label>
            <input class="input" name="stop_trigger" value="${esc(av.stop_trigger || '')}" />
          </div>
          <div class="form-field full">
            <label class="form-label">แผนสำรองในเครื่อง</label>
            <input class="input" name="backup_plan" value="${esc(av.backup_plan || '')}" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกข้อมูลสื่อและแผนสำรอง</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-av-edit').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost(`/api/show/av/${c.activity_id}`, Object.fromEntries(new FormData(e.target).entries()));
            toast('บันทึกข้อมูลคิวโสตทัศนูปกรณ์เรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });
}
