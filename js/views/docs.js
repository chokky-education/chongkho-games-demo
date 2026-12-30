import { apiGet, apiPost } from '../api.js?v=1.1.0';
import { esc, fmtDateThai, statusBadge, openModal, toast } from '../ui.js?v=1.1.0';
import { icon } from '../icons.js?v=1.1.0';

export async function renderDocs(container, ctx, params = {}) {
  const { user, bootstrap, reload, setParams } = ctx;
  const activeTab = params.tab || 'meetings';
  const searchQ = params.q || '';
  const filterDept = params.department_id || '';

  const [mtgData, docData, letterData, venueData] = await Promise.all([
    apiGet('/api/meetings'),
    apiGet(`/api/documents?q=${encodeURIComponent(searchQ)}&department_id=${encodeURIComponent(filterDept)}`),
    apiGet('/api/venue-letters'),
    apiGet('/api/venues'),
  ]);

  const canManageSec = ['secretary', 'director', 'president', 'admin_year'].includes(user.role);
  const canManageAccess = ['admin_year', 'secretary', 'director'].includes(user.role);
  const userNameById = new Map((bootstrap.demo_users || []).map((u) => [u.id, `${u.full_name} (${u.role_label})`]));

  container.innerHTML = `
    <div class="tabs">
      <button class="tab-btn ${activeTab === 'meetings' ? 'active' : ''}" data-tab="meetings">การประชุมและมติ (${mtgData.meetings.length})</button>
      <button class="tab-btn ${activeTab === 'drive' ? 'active' : ''}" data-tab="drive">ศูนย์เอกสาร (${docData.documents.length})</button>
      <button class="tab-btn ${activeTab === 'letters' ? 'active' : ''}" data-tab="letters">หนังสือขอใช้สนาม (${letterData.letters.length})</button>
    </div>

    ${activeTab === 'meetings' ? `
      ${mtgData.carryover_tasks.length ? `
        <div class="callout callout-warn">
          <strong>งานค้างจากมติประชุมรอบก่อน (${mtgData.carryover_tasks.length} รายการ):</strong>
          ${mtgData.carryover_tasks.map((ct) => `<div style="margin-top:3px;">• ${esc(ct.title)} (${esc(ct.department_short || '')} · ${esc(ct.assignee_name || '')}) ${statusBadge(ct.status)}</div>`).join('')}
        </div>
      ` : ''}

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('docs')} บันทึกการประชุมและมติ</h2>
            <div class="panel-sub">แยกมติ "เพื่อดำเนินการ" ออกจาก "เพื่อทราบ" และสร้างงานเชื่อมสองทางโดยป้องกันการสร้างซ้ำ</div>
          </div>
          ${canManageSec ? '<button class="btn btn-primary" id="btn-new-meeting">+ สร้างบันทึกการประชุม</button>' : ''}
        </div>

        ${mtgData.meetings.map((m) => `
          <div class="item-card">
            <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;">
              <div><strong>${esc(m.meeting_no)} — ${esc(m.title)}</strong></div>
              <span class="badge">${fmtDateThai(m.meeting_date)}</span>
            </div>
            <div class="meta-row">
              <span>สถานที่: ${esc(m.location)}</span>
              <span>ผู้เข้าร่วม: ${esc(m.attendees)}</span>
            </div>
            ${m.summary ? `<p style="margin:6px 0 10px;font-size:13px;color:var(--ink-muted);">${esc(m.summary)}</p>` : ''}
            <div style="margin-top:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <strong style="font-size:12.5px;">รายการมติ (${m.resolutions.length})</strong>
                ${canManageSec ? `<button class="btn btn-sm" data-add-res="${esc(m.id)}">+ เพิ่มมติ</button>` : ''}
              </div>
              ${m.resolutions.map((r) => `
                <div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--line);border-radius:8px;margin-bottom:6px;background:var(--bg);">
                  <div>
                    ${r.kind === 'action' ? '<span class="badge badge-green">เพื่อดำเนินการ</span>' : '<span class="badge">เพื่อทราบ</span>'}
                    <strong style="margin-left:4px;">${esc(r.title)}</strong>
                    <div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">
                      ฝ่าย: ${esc(r.department_short || '-')} · เจ้าของ: ${esc(r.owner_name || '-')} · กำหนด: ${r.due_date ? fmtDateThai(r.due_date) : 'รอกำหนด'}
                    </div>
                  </div>
                  <div class="btn-row">
                    ${r.kind === 'action' ? (
                      r.linked_task_id
                        ? `<span class="badge badge-blue">เชื่อมงานแล้ว</span> ${statusBadge(r.linked_task_status || 'todo')} ${canManageSec ? `<button class="btn btn-sm" data-res-to-task="${esc(r.id)}">ตรวจการเชื่อมงาน</button>` : ''}`
                        : (canManageSec ? `<button class="btn btn-primary btn-sm" data-res-to-task="${esc(r.id)}">สร้างงานจากมติ</button>` : '<span class="badge">รอฝ่ายเลขานุการสร้างงาน</span>')
                    ) : ''}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    ` : activeTab === 'drive' ? `
      <div class="callout callout-info">
        <strong>ขอบเขตโฟลเดอร์ปีงาน:</strong> ${esc((docData.drive_scope.drive_root_folder_name || '').replace(/\s*\(Demo Folder\)/gi, ''))} · ผู้ดูแล: ${esc(docData.drive_scope.drive_admin_name)}
        <div style="font-size:12px;margin-top:3px;">หมายเหตุ: ระบบตัวอย่างนี้จัดเก็บเฉพาะข้อมูลกำกับและลิงก์อ้างอิง Google Drive เท่านั้น ยังไม่ได้เชื่อมต่อบัญชี Google Drive จริง และไม่สร้างลิงก์สาธารณะอัตโนมัติ</div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('docs')} ศูนย์เอกสารอ้างอิง Google Drive</h2>
            <div class="panel-sub">ค้นหาตามชื่อเอกสาร สนาม หรือฝ่าย · ตรวจสอบสิทธิ์ทุกครั้งก่อนเปิดดูข้อมูลไฟล์</div>
          </div>
          <button class="btn btn-primary" id="btn-new-doc">+ ลงทะเบียนเอกสาร</button>
        </div>

        <div class="filter-bar">
          <input class="input" id="doc-search" value="${esc(searchQ)}" placeholder="ค้นชื่อเอกสาร สนาม หรือผู้รับผิดชอบ..." />
          <select class="input" id="doc-dept">
            <option value="">ทุกฝ่าย</option>
            ${bootstrap.departments.map((d) => `<option value="${esc(d.id)}" ${filterDept === d.id ? 'selected' : ''}>${esc(d.short_name)}</option>`).join('')}
          </select>
          <button class="btn btn-sm" id="btn-doc-search">ค้นหา</button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ชื่อเอกสาร</th>
                <th>หมวดและฝ่าย</th>
                <th>ผูกสนามหรืองาน</th>
                <th>สถานะสิทธิ์</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              ${docData.documents.length ? docData.documents.map((d) => `
                <tr>
                  <td>
                    <strong>${esc(d.title)}</strong> <span class="badge">${esc(d.version_label)}</span>
                    <div style="font-size:11.5px;color:var(--ink-soft);">ผู้รับผิดชอบ: ${esc(d.owner_name)}</div>
                  </td>
                  <td>${esc(d.category)}<div style="font-size:11.5px;color:var(--ink-soft);">${esc(d.department_short || '-')}</div></td>
                  <td>${esc(d.venue_name || d.task_title || '-')}</td>
                  <td>
                    ${statusBadge(d.access_status)}
                    ${d.revoked_user_ids.length ? `<div style="font-size:11px;color:var(--danger);margin-top:2px;">ถอนสิทธิ์แล้ว ${d.revoked_user_ids.length} บัญชี</div>` : ''}
                  </td>
                  <td>
                    <div class="btn-row">
                      <button class="btn btn-sm" data-open-doc="${esc(d.id)}">ดูข้อมูลไฟล์</button>
                      ${canManageAccess ? `<button class="btn btn-warn btn-sm" data-manage-doc="${esc(d.id)}">จัดการสิทธิ์</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('') : '<tr><td colspan="5">ไม่พบเอกสารที่คุณมีสิทธิ์เข้าถึง</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    ` : `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('docs')} ติดตามหนังสือขอใช้สนาม</h2>
            <div class="panel-sub">เชื่อมโยงกับสนาม วัน เวลา และผู้ประสานงาน โดยอัปเดตสถานะไปยังฝ่ายสถานที่ทันที</div>
          </div>
          ${canManageSec || user.role === 'venue_lead' ? '<button class="btn btn-primary" id="btn-new-letter">+ ออกหนังสือขอใช้สนาม</button>' : ''}
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>เลขที่หนังสือและเรื่อง</th><th>สนามและวันเวลา</th><th>ผู้ประสานงาน</th><th>สถานะ</th><th>เปลี่ยนสถานะ</th></tr></thead>
            <tbody>
              ${letterData.letters.map((l) => `
                <tr>
                  <td><strong>${esc(l.doc_no)}</strong><div>${esc(l.title)}</div><div style="font-size:11.5px;color:var(--ink-soft);">${esc(l.note || '')}</div></td>
                  <td><strong>${esc(l.venue_name || l.venue_id)}</strong><div style="font-size:12px;">${esc(l.use_date)} · ${esc(l.time_range)}</div></td>
                  <td>${esc(l.coordinator_name || '-')}</td>
                  <td>${statusBadge(l.status)}</td>
                  <td>
                    ${canManageSec || user.role === 'venue_lead' ? `
                      <select class="input" style="min-width:135px;padding:5px 8px;" data-letter-status="${esc(l.id)}">
                        <option value="draft" ${l.status === 'draft' ? 'selected' : ''}>ร่าง</option>
                        <option value="sent" ${l.status === 'sent' ? 'selected' : ''}>ส่งแล้ว</option>
                        <option value="pending_approval" ${l.status === 'pending_approval' ? 'selected' : ''}>รอผลอนุมัติ</option>
                        <option value="approved" ${l.status === 'approved' ? 'selected' : ''}>อนุมัติแล้ว</option>
                        <option value="rejected" ${l.status === 'rejected' ? 'selected' : ''}>ไม่อนุมัติ</option>
                      </select>
                    ` : statusBadge(l.status)}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `}
  `;

  // Tab switch
  container.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => setParams({ ...params, tab: b.dataset.tab }));
  });

  // Search docs
  const searchBtn = container.querySelector('#btn-doc-search');
  if (searchBtn) {
    const searchInput = container.querySelector('#doc-search');
    const deptSelect = container.querySelector('#doc-dept');
    const runSearch = () => {
      setParams({
        ...params,
        tab: 'drive',
        q: searchInput.value.trim(),
        department_id: deptSelect.value,
      }, { replace: true });
    };
    searchBtn.addEventListener('click', runSearch);
    deptSelect.addEventListener('change', runSearch);
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runSearch();
      }
    });
  }

  // Convert resolution -> task (idempotent)
  container.querySelectorAll('[data-res-to-task]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiPost(`/api/resolutions/${btn.dataset.resToTask}/create-task`, {});
        toast(res.deduplicated ? res.message : 'สร้างงานจากมติประชุมและเชื่อมสองทางเรียบร้อย', res.deduplicated ? 'info' : 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // New Meeting
  const newMtgBtn = container.querySelector('#btn-new-meeting');
  if (newMtgBtn) {
    newMtgBtn.addEventListener('click', () => {
      openModal('สร้างบันทึกการประชุมใหม่', `
        <form id="form-mtg" class="form-grid">
          <div class="form-field">
            <label class="form-label">ครั้งที่ *</label>
            <input class="input" name="meeting_no" required placeholder="ครั้งที่ 3/2569" />
          </div>
          <div class="form-field">
            <label class="form-label">วันที่ประชุม</label>
            <input class="input" type="date" name="meeting_date" value="2026-12-30" />
          </div>
          <div class="form-field full">
            <label class="form-label">หัวข้อการประชุม *</label>
            <input class="input" name="title" required placeholder="เช่น ประชุมซ้อมใหญ่คิววันสุดท้าย" />
          </div>
          <div class="form-field full">
            <label class="form-label">ผู้เข้าร่วม</label>
            <input class="input" name="attendees" value="หัวหน้าทุกฝ่ายและตัวแทนสโมสร 7 คณะ" />
          </div>
          <div class="form-field full">
            <label class="form-label">สรุปภาพรวม</label>
            <textarea class="input" name="summary"></textarea>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกการประชุม</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-mtg').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost('/api/meetings', Object.fromEntries(new FormData(e.target).entries()));
            toast('บันทึกการประชุมเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  // Add Resolution
  container.querySelectorAll('[data-add-res]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mtgId = btn.dataset.addRes;
      const staffUsers = bootstrap.demo_users.filter((u) => !['public', 'club', 'judge'].includes(u.role));
      openModal('เพิ่มมติจากการประชุม', `
        <form id="form-res" class="form-grid">
          <div class="form-field full">
            <label class="form-label">หัวข้อมติ *</label>
            <input class="input" name="title" required />
          </div>
          <div class="form-field">
            <label class="form-label">ประเภทมติ</label>
            <select class="input" name="kind">
              <option value="action">เพื่อดำเนินการ (แปลงเป็นงานได้)</option>
              <option value="info">เพื่อทราบ</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ฝ่ายรับผิดชอบ</label>
            <select class="input" name="department_id">
              ${bootstrap.departments.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ผู้รับผิดชอบ</label>
            <select class="input" name="owner_id">
              ${staffUsers.map((u) => `<option value="${esc(u.id)}">${esc(u.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">วันครบกำหนด</label>
            <input class="input" type="date" name="due_date" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกมติ</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-res').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost(`/api/meetings/${mtgId}/resolutions`, Object.fromEntries(new FormData(e.target).entries()));
            toast('เพิ่มมติเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Open Document Detail (Server checks access + clear metadata/link-only limitation)
  container.querySelectorAll('[data-open-doc]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiGet(`/api/documents/${btn.dataset.openDoc}`);
        const d = res.document;
        openModal(`ข้อมูลเอกสาร: ${d.title}`, `
          <div class="callout callout-warn">
            <strong>ข้อจำกัดโหมดตัวอย่าง (Google Drive):</strong><br/>
            ระบบตัวอย่างแสดงเฉพาะข้อมูลกำกับและลิงก์อ้างอิงของเอกสาร ยังไม่ได้เชื่อมต่อบัญชี Google Drive จริง และไม่เปิดลิงก์สาธารณะแทน
          </div>
          <div class="item-card">
            <div><strong>ชื่อไฟล์:</strong> ${esc(d.title)} (${esc(d.version_label)})</div>
            <div><strong>ผู้รับผิดชอบไฟล์:</strong> ${esc(d.owner_name)}</div>
            <div><strong>สถานะสิทธิ์:</strong> ${statusBadge(d.access_status)}</div>
            <div style="margin-top:6px;font-size:12px;color:var(--ink-muted);">รหัสอ้างอิงตัวอย่าง: ${esc(d.drive_file_id)}</div>
            <div style="margin-top:8px;"><strong>ลิงก์อ้างอิง Google Drive (ตัวอย่าง):</strong> <a href="${esc(d.drive_url)}" target="_blank" rel="noopener noreferrer">${esc(d.drive_url)}</a></div>
          </div>
        `);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // Manage Document Access (Revoke / Restore / Relink)
  container.querySelectorAll('[data-manage-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const doc = docData.documents.find((x) => x.id === btn.dataset.manageDoc);
      if (!doc) return;
      const staffUsers = bootstrap.demo_users.filter((u) => u.role !== 'public');
      openModal(`จัดการสิทธิ์เอกสาร: ${doc.title}`, `
        <form id="form-doc-access" class="form-grid">
          <div class="form-field">
            <label class="form-label">สถานะไฟล์ต้นทางใน Google Drive</label>
            <select class="input" name="access_status">
              <option value="accessible" ${doc.access_status === 'accessible' ? 'selected' : ''}>เข้าถึงได้ตามสิทธิ์</option>
              <option value="moved" ${doc.access_status === 'moved' ? 'selected' : ''}>ไฟล์ถูกย้ายหรือเปิดไม่ได้ (รอเชื่อมใหม่)</option>
              <option value="revoked" ${doc.access_status === 'revoked' ? 'selected' : ''}>ปิดสิทธิ์ชั่วคราว</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">เชื่อมรหัสอ้างอิงใหม่ (กรณีไฟล์ถูกย้าย)</label>
            <input class="input" name="relink_drive_file_id" placeholder="ระบุรหัสไฟล์ Google Drive ใหม่" />
          </div>
          <div class="form-field">
            <label class="form-label">ถอนสิทธิ์ผู้ใช้งาน</label>
            <select class="input" name="revoke_user_id">
              <option value="">— ไม่ถอนเพิ่ม —</option>
              ${staffUsers.map((u) => `<option value="${esc(u.id)}">${esc(u.full_name)} (${esc(u.role_label)})</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">คืนสิทธิ์ให้ผู้ใช้ที่ถูกถอน</label>
            <select class="input" name="restore_user_id">
              <option value="">— เลือกเพื่อคืนสิทธิ์ —</option>
              ${doc.revoked_user_ids.map((uid) => `<option value="${esc(uid)}">${esc(userNameById.get(uid) || 'บัญชีที่ถูกถอนสิทธิ์')}</option>`).join('')}
            </select>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกการตั้งค่าสิทธิ์</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-doc-access').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          try {
            await apiPost(`/api/documents/${doc.id}/access`, fd);
            toast('อัปเดตสิทธิ์การเข้าถึงเอกสารแล้ว', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Register New Document
  const newDocBtn = container.querySelector('#btn-new-doc');
  if (newDocBtn) {
    newDocBtn.addEventListener('click', () => {
      openModal('ลงทะเบียนเอกสารอ้างอิง Google Drive', `
        <form id="form-new-doc" class="form-grid">
          <div class="form-field full">
            <label class="form-label">ชื่อเอกสาร *</label>
            <input class="input" name="title" required placeholder="เช่น หนังสือขออนุญาตใช้โรงยิมเนเซียมกลาง" />
          </div>
          <div class="form-field">
            <label class="form-label">หมวดหมู่</label>
            <input class="input" name="category" value="หนังสือขอใช้สนาม" />
          </div>
          <div class="form-field">
            <label class="form-label">ฝ่ายเจ้าของเอกสาร</label>
            <select class="input" name="department_id">
              ${bootstrap.departments.map((d) => `<option value="${esc(d.id)}" ${d.id === user.department_id ? 'selected' : ''}>${esc(d.short_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ผูกกับสนาม (ถ้ามี)</label>
            <select class="input" name="linked_venue_id">
              <option value="">— ไม่ผูก —</option>
              ${venueData.venues.map((v) => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">สิทธิ์การมองเห็น</label>
            <select class="input" name="visibility">
              <option value="internal">เฉพาะทีมงานภายใน</option>
              <option value="public">เผยแพร่สาธารณะได้</option>
            </select>
          </div>
          <div class="form-field full">
            <label class="form-label">รหัสไฟล์ Google Drive อ้างอิง (เว้นว่างเพื่อให้ระบบกำหนดรหัสอ้างอิงอัตโนมัติ)</label>
            <input class="input" name="drive_file_id" placeholder="ระบุรหัสไฟล์จากลิงก์ Google Drive" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">ลงทะเบียนเอกสาร</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-new-doc').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost('/api/documents', Object.fromEntries(new FormData(e.target).entries()));
            toast('ลงทะเบียนเอกสารเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  // Venue Letters
  const newLetterBtn = container.querySelector('#btn-new-letter');
  if (newLetterBtn) {
    newLetterBtn.addEventListener('click', () => {
      openModal('ออกหนังสือขอใช้สนาม', `
        <form id="form-letter" class="form-grid">
          <div class="form-field">
            <label class="form-label">เลขที่หนังสือ</label>
            <input class="input" name="doc_no" placeholder="เช่น อบ.นศ. 025/2569" />
          </div>
          <div class="form-field">
            <label class="form-label">สนามที่ขอใช้ *</label>
            <select class="input" name="venue_id">
              ${venueData.venues.filter((v) => !v.is_online).map((v) => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field full">
            <label class="form-label">เรื่อง *</label>
            <input class="input" name="title" required placeholder="ขออนุญาตใช้สนามเพื่อการแข่งขันชงโคเกมส์ 2569" />
          </div>
          <div class="form-field">
            <label class="form-label">วันที่ขอใช้</label>
            <input class="input" name="use_date" value="2027-01-20 ถึง 2027-01-24" />
          </div>
          <div class="form-field">
            <label class="form-label">ช่วงเวลา</label>
            <input class="input" name="time_range" value="17:00 - 21:00 น." />
          </div>
          <div class="form-field">
            <label class="form-label">หน่วยงานหรือผู้ประสานงานสนาม</label>
            <input class="input" name="coordinator_name" placeholder="เช่น เจ้าหน้าที่ประสานงานอาคารสถานที่" />
          </div>
          <div class="form-field">
            <label class="form-label">ช่องทางติดต่อภายใน (ถ้ามี)</label>
            <input class="input" name="coordinator_phone" placeholder="ระบุช่องทางติดต่อภายใน" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกหนังสือขอใช้สนาม</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-letter').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost('/api/venue-letters', Object.fromEntries(new FormData(e.target).entries()));
            toast('บันทึกหนังสือขอใช้สนามและเชื่อมกับหน้าสถานที่แล้ว', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  container.querySelectorAll('[data-letter-status]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      try {
        await apiPost(`/api/venue-letters/${sel.dataset.letterStatus}/status`, { status: sel.value });
        toast('อัปเดตสถานะหนังสือและซิงก์ไปยังฝ่ายสถานที่แล้ว', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}
