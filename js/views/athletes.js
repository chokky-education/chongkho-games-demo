import { apiGet, apiPost } from '../api.js?v=1.1.0';
import { esc, facPill, statusBadge, openModal, toast } from '../ui.js?v=1.1.0';
import { icon } from '../icons.js?v=1.1.0';

export async function renderAthletes(container, ctx, params = {}) {
  const { user, bootstrap, reload, setParams } = ctx;
  const activeTab = params.tab || 'rosters';

  const canSeePasses = ['club', 'sports_lead', 'director', 'president', 'admin_year'].includes(user.role);
  const canManagePasses = ['club', 'sports_lead', 'admin_year'].includes(user.role);
  const filterPassFac = params.pass_faculty_id || '';

  let athData, rosData, repData, passData;
  try {
    [athData, rosData, repData, passData] = await Promise.all([
      apiGet('/api/athletes'),
      apiGet('/api/rosters'),
      apiGet('/api/replacements'),
      canSeePasses
        ? apiGet(`/api/passes${user.role !== 'club' && filterPassFac ? `?faculty_id=${encodeURIComponent(filterPassFac)}` : ''}`)
        : Promise.resolve({ passes: [] }),
    ]);
  } catch (err) {
    container.innerHTML = `<div class="callout callout-danger"><strong>จำกัดสิทธิ์การเข้าถึงข้อมูลนักกีฬา:</strong> ${esc(err.message)}</div>`;
    return;
  }

  const passes = passData.passes || [];
  const isSports = user.role === 'sports_lead';
  const canEditClub = ['club', 'sports_lead', 'admin_year'].includes(user.role);
  const myFaculty = user.faculty_id ? bootstrap.faculties.find((f) => f.id === user.faculty_id) : null;

  container.innerHTML = `
    ${myFaculty ? `
      <div class="callout callout-green">
        <strong>ขอบเขตสิทธิ์สโมสรคณะ:</strong> คุณกำลังจัดการเฉพาะ ${facPill(myFaculty.name, myFaculty.color_name, myFaculty.color_hex)} — ระบบจำกัดสิทธิ์ให้ดูและแก้ไขได้เฉพาะข้อมูลของคณะตนเองเท่านั้น
      </div>
    ` : ''}

    <div class="tabs">
      <button class="tab-btn ${activeTab === 'rosters' ? 'active' : ''}" data-tab="rosters">รายชื่อทีมและโควตา (${rosData.rosters.length})</button>
      ${canSeePasses ? `<button class="tab-btn ${activeTab === 'passes' ? 'active' : ''}" data-tab="passes">บัตรนักกีฬา QR (${passes.length})</button>` : ''}
      <button class="tab-btn ${activeTab === 'replacements' ? 'active' : ''}" data-tab="replacements">คำร้องเปลี่ยนตัว (${repData.replacements.length})</button>
      <button class="tab-btn ${activeTab === 'athletes' ? 'active' : ''}" data-tab="athletes">ทะเบียนนักกีฬา (${athData.athletes.length})</button>
      <button class="tab-btn ${activeTab === 'varsity' ? 'active' : ''}" data-tab="varsity">รายชื่อตัวแทนมหาวิทยาลัย</button>
    </div>

    ${activeTab === 'rosters' ? `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('users')} รายชื่อส่งเข้าแข่งขัน (7 คณะ · 21 ประเภท)</h2>
            <div class="panel-sub">ใช้เช็กอินได้เฉพาะรายชื่อที่อนุมัติแล้ว · หากยังไม่มีรายชื่อตัวแทนมหาวิทยาลัยอ้างอิง ระบบจะขึ้นสถานะ "รอตรวจสอบด้วยคน"</div>
          </div>
          ${canEditClub ? '<button class="btn btn-primary" id="btn-new-roster">+ ส่งรายชื่อเข้าแข่งขัน</button>' : ''}
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>ทีมและประเภทกีฬา</th><th>คณะ</th><th>นักกีฬา (รุ่น)</th><th>ผลตรวจโควตา</th><th>สถานะอนุมัติ</th><th>จัดการ</th></tr></thead>
            <tbody>
              ${rosData.rosters.map((r) => `
                <tr>
                  <td><strong>${esc(r.category_name)}</strong><div style="font-size:11.5px;color:var(--ink-soft);">${esc(r.team_label)}</div></td>
                  <td>${facPill(r.faculty_short, r.color_name, r.color_hex)}</td>
                  <td>
                    <strong>${r.members.length} คน</strong> <span class="badge">รุ่น ${r.version}</span>
                    <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">${r.members.map((m) => `${esc(m.full_name)} (${esc(m.student_id)})`).join(', ')}</div>
                  </td>
                  <td>
                    ${statusBadge(r.quota_check_status)}
                    <div style="font-size:11.5px;color:var(--ink-muted);margin-top:3px;">${esc(r.quota_note || '-')}</div>
                  </td>
                  <td>
                    ${statusBadge(r.status)}
                    ${r.review_note ? `<div style="font-size:11.5px;color:var(--ink-soft);margin-top:2px;">${esc(r.review_note)}</div>` : ''}
                  </td>
                  <td>
                    <div class="btn-row">
                      ${isSports && r.status !== 'approved' ? `
                        <button class="btn btn-primary btn-sm" data-review-roster="${esc(r.id)}" data-decision="approved" data-needs-manual="${r.quota_check_status === 'pending_manual_review' ? '1' : '0'}">อนุมัติ</button>
                        <button class="btn btn-danger btn-sm" data-review-roster="${esc(r.id)}" data-decision="returned">ส่งคืน</button>
                      ` : ''}
                      ${canEditClub && r.status === 'approved' ? `<button class="btn btn-sm" data-req-replace="${esc(r.id)}">ขอเปลี่ยนตัว</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : activeTab === 'passes' && canSeePasses ? `
      <div class="callout callout-info">
        <strong>บัตรนักกีฬาหนึ่งใบต่อหนึ่งงาน (PASS-01 / PORTAL-01):</strong>
        นักกีฬาที่ได้รับอนุมัติรายชื่อจะได้บัตรถาวรใบเดียวใช้ได้ทุกชนิดกีฬาในงานนี้ ·
        ส่ง <strong>ลิงก์ส่วนตัว</strong> และ <strong>รหัสเปิดบัตร 6 หลัก (ใช้ครั้งเดียว)</strong> แยกกันให้นักกีฬาเพื่อยืนยันอุปกรณ์ครั้งแรก ·
        หากเปลี่ยนเครื่องให้ออกรหัสใหม่ (ยกเลิกเครื่องเดิมอัตโนมัติ) และหากบัตรหาย/ภาพหลุดให้ออกบัตรใหม่เพื่อยกเลิก QR เดิม
      </div>

      <div class="grid grid-4" style="margin-bottom:14px;">
        <div class="kpi-card">
          <div class="kpi-label">บัตรใช้งานได้</div>
          <div class="kpi-value" style="color:var(--brand);">${passes.filter((p) => p.status === 'active').length}</div>
          <div class="kpi-foot">จากทั้งหมด ${passes.length} บัตร</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">ยืนยันอุปกรณ์แล้ว</div>
          <div class="kpi-value">${passes.filter((p) => p.active_sessions_count > 0).length}</div>
          <div class="kpi-foot">เปิดดูบัตรและตารางได้ทันที</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">ลงแข่งหลายชนิดกีฬา</div>
          <div class="kpi-value">${passes.filter((p) => p.distinct_sports_count > 1).length}</div>
          <div class="kpi-foot">ใช้ QR เดิมใบเดียวทั้งงาน</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">ระงับ / ยกเลิก</div>
          <div class="kpi-value" style="color:${passes.some((p) => p.status !== 'active') ? 'var(--danger)' : 'var(--ink)'};">${passes.filter((p) => p.status !== 'active').length}</div>
          <div class="kpi-foot">ประวัติเช็กอินเดิมยังคงอยู่</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('shield')} บัตรนักกีฬาดิจิทัล ลิงก์ส่วนตัว และรหัสเปิดบัตร</h2>
            <div class="panel-sub">รหัส 6 หลักไม่ถูกบันทึกในประวัติงานหรือระบบแจ้งเตือนกลาง และแสดงเฉพาะตอนสร้างใหม่เท่านั้น</div>
          </div>
          ${user.role !== 'club' ? `
            <select class="input" id="pass-fac-filter" style="width:auto;min-width:190px;">
              <option value="">ทุกคณะ (7 คณะ)</option>
              ${bootstrap.faculties.map((f) => `<option value="${esc(f.id)}" ${filterPassFac === f.id ? 'selected' : ''}>${esc(f.short_name)} (สี${esc(f.color_name)})</option>`).join('')}
            </select>
          ` : ''}
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>นักกีฬา</th>
                <th>คณะ</th>
                <th>รายการที่อนุมัติ</th>
                <th>สถานะบัตรและอุปกรณ์</th>
                <th>จัดการลิงก์ รหัส และบัตร</th>
              </tr>
            </thead>
            <tbody>
              ${passes.length ? passes.map((p) => `
                <tr>
                  <td>
                    <strong>${esc(p.full_name)}</strong>
                    <div style="font-size:11.5px;color:var(--ink-soft);"><code>${esc(p.student_id)}</code> · รุ่นบัตร v${p.pass_version}</div>
                  </td>
                  <td>${facPill(p.faculty_short, p.color_name, p.color_hex)}</td>
                  <td>
                    <strong>${p.distinct_sports_count} ชนิดกีฬา</strong> (${p.approved_categories.length} ประเภท)
                    <div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px;">
                      ${p.approved_categories.length ? p.approved_categories.map((c) => esc(c.category_name)).join(', ') : 'ไม่มีรายการที่อนุมัติ'}
                    </div>
                  </td>
                  <td>
                    ${statusBadge(p.status)}
                    <div style="font-size:11.5px;color:var(--ink-muted);margin-top:3px;">
                      ${p.active_sessions_count > 0 ? `จำเครื่องแล้ว ${p.active_sessions_count} เครื่อง` : 'ยังไม่ได้เปิดบัตรบนเครื่อง'}
                      ${p.has_active_access_code ? ' · มีรหัส 6 หลักรอใช้' : ''}
                      ${p.access_code_locked ? ' · <span style="color:var(--danger);">รหัสเดิมถูกล็อก (ลองผิดเกินกำหนด)</span>' : ''}
                      ${p.checkin_count > 0 ? ` · เช็กอินแล้ว ${p.checkin_count} แมตช์` : ''}
                    </div>
                    ${p.revoked_reason ? `<div style="font-size:11px;color:var(--danger);margin-top:2px;">${esc(p.revoked_reason)}</div>` : ''}
                  </td>
                  <td>
                    ${canManagePasses ? `
                      <div class="btn-row">
                        ${p.portal_url && p.status === 'active' ? `
                          <button class="btn btn-sm" data-copy-portal="${esc(p.portal_url)}">คัดลอกลิงก์</button>
                          <button class="btn btn-primary btn-sm" data-issue-code="${esc(p.id)}" data-ath-name="${esc(p.full_name)}">${p.active_sessions_count > 0 || p.has_active_access_code ? 'ออกรหัสใหม่ (เปลี่ยนเครื่อง)' : 'ออกรหัส 6 หลัก'}</button>
                        ` : ''}
                        ${p.approved_categories.length > 0 ? `
                          <button class="btn btn-warn btn-sm" data-reissue-pass="${esc(p.id)}" data-ath-name="${esc(p.full_name)}">ออกบัตรใหม่ (เปลี่ยน QR)</button>
                        ` : ''}
                        ${p.status === 'active' ? `
                          <button class="btn btn-danger btn-sm" data-revoke-pass="${esc(p.id)}" data-ath-name="${esc(p.full_name)}">ยกเลิกบัตร</button>
                        ` : ''}
                      </div>
                    ` : '<span style="color:var(--ink-soft);font-size:12px;">ดูข้อมูลอย่างเดียว</span>'}
                  </td>
                </tr>
              `).join('') : '<tr><td colspan="5">ยังไม่มีบัตรนักกีฬาที่ออกในขอบเขตนี้</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    ` : activeTab === 'replacements' ? `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('refresh')} คำร้องขอเปลี่ยนตัวนักกีฬา</h2>
            <div class="panel-sub">ระหว่างรอพิจารณาหรือหากไม่อนุมัติ รายชื่อสนามยังคงเดิม — เมื่ออนุมัติจะอัปเดตรุ่นรายชื่อ ตรวจโควตาและเวลาชนใหม่ทันที</div>
          </div>
          ${canEditClub || user.role === 'field_staff' ? '<button class="btn btn-primary" id="btn-new-replace">+ ยื่นคำร้องเปลี่ยนตัว</button>' : ''}
        </div>
        ${repData.replacements.length ? repData.replacements.map((rr) => `
          <div class="item-card ${rr.status === 'pending' ? 'highlight-warn' : ''}">
            <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;">
              <div>
                <strong>${esc(rr.category_name)}</strong> · ${facPill(rr.faculty_short, '', rr.color_hex)}
                <span class="badge">รายชื่อปัจจุบัน รุ่น ${rr.roster_version}</span>
                ${rr.reported_channel === 'phone' ? '<span class="badge badge-blue">บันทึกแทนหลังรับแจ้งทางโทรศัพท์</span>' : ''}
              </div>
              ${statusBadge(rr.status)}
            </div>
            <div style="margin:8px 0;font-size:13px;">
              <strong>ออก:</strong> ${esc(rr.out_full_name)} (${esc(rr.out_student_id)}) →
              <strong style="color:var(--brand);">เข้า:</strong> ${esc(rr.in_full_name)} (${esc(rr.in_student_id)})
            </div>
            <div class="meta-row">
              <span>เหตุผล: ${esc(rr.reason)}</span>
              <span>ผู้แจ้ง: ${esc(rr.reported_by_name)}</span>
              ${rr.quota_warning ? `<span>ตรวจโควตา: ${esc(rr.quota_warning)}</span>` : ''}
            </div>
            ${rr.conflict_warning ? `<div class="callout callout-warn" style="margin:8px 0 4px;padding:7px 10px;font-size:12px;">${esc(rr.conflict_warning)}</div>` : ''}
            ${rr.decision_note ? `<div style="font-size:12px;color:var(--ink-muted);margin-top:4px;">บันทึกการพิจารณา: ${esc(rr.decision_note)}</div>` : ''}
            ${isSports && rr.status === 'pending' ? `
              <div class="btn-row" style="margin-top:10px;">
                <button class="btn btn-primary btn-sm" data-decide-rep="${esc(rr.id)}" data-decision="approved">อนุมัติและอัปเดตรายชื่อสนาม</button>
                <button class="btn btn-danger btn-sm" data-decide-rep="${esc(rr.id)}" data-decision="rejected">ไม่อนุมัติ (คงรายชื่อเดิม)</button>
              </div>
            ` : ''}
          </div>
        `).join('') : '<div class="empty-box">ยังไม่มีคำร้องขอเปลี่ยนตัวนักกีฬา</div>'}
      </div>
    ` : activeTab === 'athletes' ? `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('users')} ทะเบียนนักกีฬากลาง</h2>
            <div class="panel-sub">แยกชนิดกีฬาออกจากประเภทในกีฬาเดียวกัน · เพิ่มรายชื่อครั้งเดียวด้วยรหัสนักศึกษาแล้วเลือกลงแข่งได้หลายรายการภายใต้เพดานที่กำหนด</div>
          </div>
          ${canEditClub ? '<button class="btn btn-primary" id="btn-new-athlete">+ เพิ่มนักกีฬา</button>' : ''}
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>รหัสนักศึกษา</th><th>ชื่อ-สกุล</th><th>คณะ</th><th>ชั้นปี</th><th>จำนวนชนิดกีฬาและประเภทที่ลง</th><th>หลักฐานบัตร</th></tr></thead>
            <tbody>
              ${athData.athletes.map((a) => `
                <tr>
                  <td><code>${esc(a.student_id)}</code></td>
                  <td><strong>${esc(a.full_name)}</strong></td>
                  <td>${facPill(a.faculty_short, a.color_name, a.color_hex)}</td>
                  <td>ปี ${a.year_level}</td>
                  <td><strong>${a.distinct_sports_count} ชนิดกีฬา</strong> (${a.distinct_categories_count} ประเภท)</td>
                  <td>${a.photo_status === 'verified' ? '<span class="badge badge-green">ตรวจหลักฐานแล้ว</span>' : '<span class="badge badge-warn">รอตรวจหลักฐาน</span>'}</td>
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
            <h2 class="panel-title">${icon('shield')} รายชื่อตัวแทนมหาวิทยาลัยและโควตารายชนิดกีฬา</h2>
            <div class="panel-sub">กีฬาที่ยังไม่มีรายชื่ออ้างอิงจะถูกติดป้าย "รอตรวจสอบด้วยคน" เสมอจนกว่าฝ่ายกีฬาจะนำเข้ารายชื่อยืนยัน</div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>ชนิดกีฬา</th><th>โควตาตัวแทนต่อทีม</th><th>สถานะรายชื่ออ้างอิง</th><th>รุ่นข้อมูลและแหล่งที่มา</th><th>จัดการ</th></tr></thead>
            <tbody>
              ${bootstrap.sports.map((s) => `
                <tr>
                  <td><strong>${esc(s.name)}</strong></td>
                  <td>สูงสุด ${s.max_varsity_quota ?? '-'} คน</td>
                  <td>${s.varsity_list_status === 'verified' ? '<span class="badge badge-green">มีรายชื่อยืนยันแล้ว</span>' : '<span class="badge badge-warn">ยังไม่มีรายชื่ออ้างอิง (รอตรวจสอบด้วยคน)</span>'}</td>
                  <td>${esc(s.varsity_list_version || '-')} · ${esc(s.varsity_list_source || '-')}</td>
                  <td>${isSports ? `<button class="btn btn-sm" data-import-varsity="${esc(s.id)}" data-sport-name="${esc(s.name)}">นำเข้าหรืออัปเดตรายชื่อ</button>` : '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `}
  `;

  container.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => setParams({ ...params, tab: b.dataset.tab }));
  });

  // Pass faculty filter (Sports Lead / Admin)
  const passFacFilter = container.querySelector('#pass-fac-filter');
  if (passFacFilter) {
    passFacFilter.addEventListener('change', (e) => {
      setParams({ ...params, tab: 'passes', pass_faculty_id: e.target.value }, { replace: true });
    });
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(successMsg, 'success');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast(successMsg, 'success');
    }
  }

  function showIssuedCredentialsModal(title, data) {
    const fullUrl = new URL('.' + data.portal_url, location.href).href;
    openModal(title, `
      <div class="callout callout-warn" style="font-size:12.5px;">
        <strong>เดโมนี้ให้เปิดลิงก์ในแท็บใหม่ของเบราว์เซอร์เดิมเท่านั้น</strong><br>
        รหัสนี้แสดงเพียงครั้งเดียว ใช้ยืนยันได้ 1 เครื่อง และยกเลิกสิทธิ์เครื่องเดิมอัตโนมัติ
      </div>

      <div class="form-field" style="margin-bottom:12px;">
        <label class="form-label">1. ลิงก์ส่วนตัวสำหรับเปิดบัตร (${esc(data.full_name || data.pass?.full_name || '')})</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input class="input" id="cred-link-input" readonly value="${esc(fullUrl)}" style="flex:1;min-width:220px;" />
          <button type="button" class="btn btn-sm" id="btn-copy-cred-link">คัดลอกลิงก์ส่วนตัว</button>
          <a class="btn btn-ghost btn-sm" href="${esc(fullUrl)}" target="_blank" rel="noopener">เปิดทดสอบแท็บใหม่</a>
        </div>
      </div>

      <div class="secret-code-box">
        <div style="font-size:12px;font-weight:600;color:var(--ink-muted);">2. รหัสเปิดบัตร 6 หลัก (ใช้ครั้งเดียว)</div>
        <div class="secret-code-digits" id="cred-code-val">${esc(data.access_code)}</div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary btn-sm" id="btn-copy-cred-code">คัดลอกรหัส 6 หลัก</button>
          ${data.revoked_sessions_count > 0 ? `<span class="badge badge-warn">ยกเลิกสิทธิ์เครื่องเดิมแล้ว ${data.revoked_sessions_count} เครื่อง</span>` : ''}
        </div>
      </div>
    `, (body) => {
      body.querySelector('#btn-copy-cred-link').addEventListener('click', () => copyText(fullUrl, 'คัดลอกลิงก์ส่วนตัวแล้ว'));
      body.querySelector('#btn-copy-cred-code').addEventListener('click', () => copyText(data.access_code, 'คัดลอกรหัสเปิดบัตร 6 หลักแล้ว'));
    });
  }

  // Copy personal link directly from pass row
  container.querySelectorAll('[data-copy-portal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fullUrl = new URL('.' + btn.dataset.copyPortal, location.href).href;
      copyText(fullUrl, 'คัดลอกลิงก์ส่วนตัวของนักกีฬาแล้ว');
    });
  });

  // Issue initial / replacement 6-digit code
  container.querySelectorAll('[data-issue-code]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiPost(`/api/passes/${btn.dataset.issueCode}/access-code`, {});
        showIssuedCredentialsModal(`ลิงก์และรหัสเปิดบัตร 6 หลัก: ${btn.dataset.athName}`, res);
        await reload(true);
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Reissue pass (new QR + new portal link + new 6-digit code)
  container.querySelectorAll('[data-reissue-pass]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const passId = btn.dataset.reissuePass;
      const athName = btn.dataset.athName;
      openModal(`ออกบัตรนักกีฬาใบใหม่ (เปลี่ยน QR): ${athName}`, `
        <form id="form-reissue" class="form-grid">
          <div class="form-field full">
            <div class="callout callout-warn" style="margin-bottom:0;font-size:12.5px;">
              การออกบัตรใหม่จะ<strong>ยกเลิก QR เดิมและสิทธิ์เครื่องเดิมทันที</strong> แม้จะบันทึกรูป PNG เก่าไว้ก็ใช้เช็กอินไม่ได้ แต่ประวัติการเช็กอินเดิมยังคงอยู่ครบถ้วน
            </div>
          </div>
          <div class="form-field full">
            <label class="form-label">เหตุผลการออกบัตรใหม่ *</label>
            <input class="input" name="reason" required value="ภาพบัตรหลุด/เปลี่ยนเครื่อง ขอยกเลิก QR เดิมและออกบัตรใหม่" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-warn">ยืนยันออกบัตรใหม่และสร้างรหัส 6 หลัก</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-reissue').addEventListener('submit', async (e) => {
          e.preventDefault();
          const reason = new FormData(e.target).get('reason');
          try {
            const res = await apiPost(`/api/passes/${passId}/reissue`, { reason });
            close();
            showIssuedCredentialsModal(`ออกบัตรใหม่รุ่น v${res.pass.pass_version} สำเร็จ: ${athName}`, res);
            await reload(true);
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Revoke pass
  container.querySelectorAll('[data-revoke-pass]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const passId = btn.dataset.revokePass;
      const athName = btn.dataset.athName;
      openModal(`ยกเลิกบัตรนักกีฬา: ${athName}`, `
        <form id="form-revoke" class="form-grid">
          <div class="form-field full">
            <div class="callout callout-danger" style="margin-bottom:0;font-size:12.5px;">
              เมื่อยกเลิกแล้ว รูป QR เดิมจะไม่สามารถใช้เช็กอินได้ และเครื่องที่เปิดบัตรอยู่จะถูกตัดสิทธิ์ทันที (ประวัติเช็กอินเดิมยังคงอยู่)
            </div>
          </div>
          <div class="form-field full">
            <label class="form-label">เหตุผลการยกเลิกบัตร *</label>
            <input class="input" name="reason" required placeholder="เช่น บัตรหลุดหรือยกเลิกสิทธิ์ชั่วคราว" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-danger">ยืนยันยกเลิกบัตร</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-revoke').addEventListener('submit', async (e) => {
          e.preventDefault();
          const reason = new FormData(e.target).get('reason');
          try {
            await apiPost(`/api/passes/${passId}/revoke`, { reason });
            toast('ยกเลิกบัตรนักกีฬาและตัดสิทธิ์เครื่องเดิมเรียบร้อยแล้ว', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Add Athlete
  const newAthBtn = container.querySelector('#btn-new-athlete');
  if (newAthBtn) {
    newAthBtn.addEventListener('click', () => {
      openModal('เพิ่มนักกีฬาใหม่เข้าทะเบียนคณะ', `
        <form id="form-ath" class="form-grid">
          <div class="form-field">
            <label class="form-label">รหัสนักศึกษา *</label>
            <input class="input" name="student_id" required placeholder="ระบุรหัสนักศึกษา 10 หลัก" />
          </div>
          <div class="form-field">
            <label class="form-label">ชื่อ-สกุล *</label>
            <input class="input" name="full_name" required placeholder="ระบุชื่อและนามสกุล" />
          </div>
          <div class="form-field">
            <label class="form-label">คณะ</label>
            <select class="input" name="faculty_id" ${user.role === 'club' ? 'disabled' : ''}>
              ${bootstrap.faculties.map((f) => `<option value="${esc(f.id)}" ${(user.faculty_id || 'fac-eng') === f.id ? 'selected' : ''}>${esc(f.name)} (${esc(f.color_name)})</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ชั้นปี</label>
            <input class="input" type="number" name="year_level" value="2" min="1" max="5" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกนักกีฬา</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-ath').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          if (user.role === 'club') fd.faculty_id = user.faculty_id;
          try {
            await apiPost('/api/athletes', fd);
            toast('เพิ่มนักกีฬาเข้าทะเบียนเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  // Submit Roster
  const newRosterBtn = container.querySelector('#btn-new-roster');
  if (newRosterBtn) {
    newRosterBtn.addEventListener('click', () => {
      const defFac = user.faculty_id || 'fac-eng';
      const facAthletes = (fid) => athData.athletes.filter((a) => a.faculty_id === fid);
      openModal('ส่งรายชื่อนักกีฬาเข้าแข่งขัน', `
        <form id="form-roster" class="form-grid">
          <div class="form-field">
            <label class="form-label">คณะ</label>
            <select class="input" name="faculty_id" id="ros-fac" ${user.role === 'club' ? 'disabled' : ''}>
              ${bootstrap.faculties.map((f) => `<option value="${esc(f.id)}" ${defFac === f.id ? 'selected' : ''}>${esc(f.short_name)} (${esc(f.color_name)})</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ประเภทกีฬา (21 ประเภท)</label>
            <select class="input" name="category_id">
              ${bootstrap.categories.map((c) => `<option value="${esc(c.id)}">${esc(c.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field full">
            <label class="form-label">เลือกนักกีฬาในคณะ (เลือกได้หลายคน)</label>
            <div id="ros-ath-list" style="max-height:180px;overflow-y:auto;border:1px solid var(--line);border-radius:8px;padding:8px;"></div>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">ส่งรายชื่อให้ฝ่ายกีฬาตรวจ</button>
          </div>
        </form>
      `, (body, close) => {
        const listEl = body.querySelector('#ros-ath-list');
        const facSel = body.querySelector('#ros-fac');
        const renderCheckboxes = () => {
          const list = facAthletes(user.role === 'club' ? user.faculty_id : facSel.value);
          listEl.innerHTML = list.length ? list.map((a) => `
            <label style="display:flex;align-items:center;gap:8px;padding:4px 0;cursor:pointer;">
              <input type="checkbox" name="ath" value="${esc(a.id)}" />
              <span><strong>${esc(a.full_name)}</strong> (${esc(a.student_id)})</span>
            </label>
          `).join('') : '<div style="color:var(--ink-soft);">ยังไม่มีนักกีฬาในคณะนี้ กรุณาเพิ่มที่แท็บทะเบียนนักกีฬาก่อน</div>';
        };
        renderCheckboxes();
        facSel.addEventListener('change', renderCheckboxes);

        body.querySelector('#form-roster').addEventListener('submit', async (e) => {
          e.preventDefault();
          const athlete_ids = Array.from(listEl.querySelectorAll('input:checked')).map((i) => i.value);
          const category_id = body.querySelector('[name=category_id]').value;
          const faculty_id = user.role === 'club' ? user.faculty_id : facSel.value;
          try {
            await apiPost('/api/rosters', { faculty_id, category_id, athlete_ids, submit: true });
            toast('ส่งรายชื่อและตรวจโควตาเบื้องต้นเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  // Review Roster (Sports Lead)
  container.querySelectorAll('[data-review-roster]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.reviewRoster;
      const decision = btn.dataset.decision;
      const needsManual = btn.dataset.needsManual === '1';
      if (decision === 'returned' || needsManual) {
        openModal(decision === 'approved' ? 'ยืนยันการตรวจโควตาด้วยคน (ไม่มีรายชื่ออ้างอิง)' : 'ส่งคืนรายชื่อให้สโมสรแก้ไข', `
          <form id="form-rev-ros" class="form-grid">
            <div class="form-field full">
              <label class="form-label">${decision === 'approved' ? 'บันทึกหลักฐานการตรวจสิทธิ์ด้วยคน *' : 'เหตุผลที่ส่งคืน *'}</label>
              <textarea class="input" name="note" required placeholder="ระบุรายละเอียดที่ตรวจสอบแล้ว"></textarea>
            </div>
            <div class="form-field full btn-row" style="justify-content:flex-end;">
              <button type="submit" class="btn ${decision === 'approved' ? 'btn-primary' : 'btn-danger'}">ยืนยัน</button>
            </div>
          </form>
        `, (body, close) => {
          body.querySelector('#form-rev-ros').addEventListener('submit', async (e) => {
            e.preventDefault();
            const note = new FormData(e.target).get('note');
            try {
              await apiPost(`/api/rosters/${id}/review`, { decision, review_note: note, manual_override_note: note });
              toast('บันทึกผลตรวจรายชื่อเรียบร้อย', 'success');
              close();
              await reload();
            } catch (err) { toast(err.message, 'error'); }
          });
        });
        return;
      }
      try {
        await apiPost(`/api/rosters/${id}/review`, { decision: 'approved' });
        toast('อนุมัติรายชื่อพร้อมใช้เช็กอินที่สนามแล้ว', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Replacement Modal
  const openReplaceModal = (preRosterId = '') => {
    const approvedRosters = rosData.rosters.filter((r) => r.status === 'approved');
    if (!approvedRosters.length) {
      toast('ยังไม่มีรายชื่อที่อนุมัติแล้วสำหรับขอเปลี่ยนตัว', 'error');
      return;
    }
    const initialId = preRosterId || approvedRosters[0].id;
    openModal('ยื่นคำร้องขอเปลี่ยนตัวนักกีฬา', `
      <form id="form-rep" class="form-grid">
        <div class="form-field full">
          <label class="form-label">ทีมและรายการที่ขอเปลี่ยนตัว</label>
          <select class="input" name="roster_id" id="rep-roster">
            ${approvedRosters.map((r) => `<option value="${esc(r.id)}" ${r.id === initialId ? 'selected' : ''}>${esc(r.team_label)} (รุ่น ${r.version})</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label">นักกีฬาที่ออก</label>
          <select class="input" name="out_athlete_id" id="rep-out"></select>
        </div>
        <div class="form-field">
          <label class="form-label">นักกีฬาที่เข้า (คณะเดียวกัน)</label>
          <select class="input" name="in_athlete_id" id="rep-in"></select>
        </div>
        <div class="form-field">
          <label class="form-label">ช่องทางแจ้ง</label>
          <select class="input" name="reported_channel">
            <option value="web">ยื่นผ่านระบบ</option>
            <option value="phone">เจ้าหน้าที่รับแจ้งทางโทรศัพท์และบันทึกแทน</option>
          </select>
        </div>
        <div class="form-field">
          <label class="form-label">ชื่อผู้แจ้ง</label>
          <input class="input" name="reported_by_name" value="${esc(user.full_name)}" />
        </div>
        <div class="form-field full">
          <label class="form-label">เหตุผลและหลักฐานประกอบ *</label>
          <textarea class="input" name="reason" required placeholder="เช่น บาดเจ็บระหว่างซ้อม มีใบรับรองห้องพยาบาล"></textarea>
        </div>
        <div class="form-field full btn-row" style="justify-content:flex-end;">
          <button type="submit" class="btn btn-primary">ส่งคำร้องให้ฝ่ายกีฬาพิจารณา</button>
        </div>
      </form>
    `, (body, close) => {
      const rosSel = body.querySelector('#rep-roster');
      const outSel = body.querySelector('#rep-out');
      const inSel = body.querySelector('#rep-in');
      const populate = () => {
        const r = approvedRosters.find((x) => x.id === rosSel.value);
        if (!r) return;
        const memberIds = new Set(r.members.map((m) => m.athlete_id));
        outSel.innerHTML = r.members.map((m) => `<option value="${esc(m.athlete_id)}">${esc(m.full_name)} (${esc(m.student_id)})</option>`).join('');
        const candidates = athData.athletes.filter((a) => a.faculty_id === r.faculty_id && !memberIds.has(a.id));
        inSel.innerHTML = candidates.length
          ? candidates.map((a) => `<option value="${esc(a.id)}">${esc(a.full_name)} (${esc(a.student_id)})</option>`).join('')
          : '<option value="">— ไม่มีนักกีฬาสำรองอื่นในคณะ —</option>';
      };
      populate();
      rosSel.addEventListener('change', populate);

      body.querySelector('#form-rep').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiPost('/api/replacements', Object.fromEntries(new FormData(e.target).entries()));
          toast('ส่งคำร้องเปลี่ยนตัวแล้ว รายชื่อสนามยังคงเดิมจนกว่าฝ่ายกีฬาจะอนุมัติ', 'success');
          close();
          await reload();
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  };

  const newRepBtn = container.querySelector('#btn-new-replace');
  if (newRepBtn) newRepBtn.addEventListener('click', () => openReplaceModal());
  container.querySelectorAll('[data-req-replace]').forEach((b) => b.addEventListener('click', () => openReplaceModal(b.dataset.reqReplace)));

  // Decide Replacement
  container.querySelectorAll('[data-decide-rep]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiPost(`/api/replacements/${btn.dataset.decideRep}/decide`, { decision: btn.dataset.decision });
        toast(res.roster_updated ? `อนุมัติเปลี่ยนตัวและอัปเดตรายชื่อสนามเป็นรุ่น ${res.roster.version} แล้ว` : 'ปฏิเสธคำร้องแล้ว รายชื่อสนามยังคงเดิม', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Import Varsity List
  container.querySelectorAll('[data-import-varsity]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sportId = btn.dataset.importVarsity;
      const sportName = btn.dataset.sportName;
      openModal(`นำเข้ารายชื่อตัวแทนมหาวิทยาลัย: ${sportName}`, `
        <form id="form-varsity" class="form-grid">
          <div class="form-field">
            <label class="form-label">ชื่อรุ่นข้อมูล *</label>
            <input class="input" name="version" value="รายชื่อตัวแทน 2569 ฉบับอัปเดต" required />
          </div>
          <div class="form-field">
            <label class="form-label">แหล่งที่มา *</label>
            <input class="input" name="source" value="สำนักกิจการนักศึกษา มรภ.บ้านสมเด็จเจ้าพระยา" required />
          </div>
          <div class="form-field full">
            <label class="form-label">รายชื่อตัวแทน (รหัสนักศึกษา,ชื่อ-สกุล บรรทัดละ 1 คน หรือเว้นว่างหากไม่มีตัวแทน)</label>
            <textarea class="input" name="lines" placeholder="รหัสนักศึกษา,ชื่อ-นามสกุล"></textarea>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">นำเข้ารายชื่อและตรวจโควตาใหม่</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-varsity').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          const entries = String(fd.lines || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
            const [student_id, full_name] = l.split(',').map((s) => s.trim());
            return { student_id, full_name: full_name || student_id };
          });
          try {
            await apiPost(`/api/sports/${sportId}/varsity-list`, { version: fd.version, source: fd.source, entries });
            toast('นำเข้ารายชื่อตัวแทนมหาวิทยาลัยและคำนวณโควตาใหม่เรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });
}
