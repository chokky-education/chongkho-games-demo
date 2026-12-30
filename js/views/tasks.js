import { apiGet, apiPost } from '../api.js?v=1.1.0';
import { esc, fmtDateThai, statusBadge, openModal, toast } from '../ui.js?v=1.1.0';
import { icon } from '../icons.js?v=1.1.0';

export async function renderTasks(container, ctx, params = {}) {
  const { user, bootstrap, reload, setParams } = ctx;
  const activeTab = params.tab || 'tasks';
  const filterDept = params.department_id || '';
  const filterStatus = params.status || '';

  const [taskData, issueData] = await Promise.all([
    apiGet(`/api/tasks${filterDept ? `?department_id=${encodeURIComponent(filterDept)}` : ''}`),
    apiGet('/api/issues'),
  ]);

  let tasks = taskData.tasks;
  if (filterStatus) tasks = tasks.filter((t) => t.status === filterStatus);
  const issues = issueData.issues;
  const mainTasks = tasks.filter((t) => !t.parent_task_id);
  const subsByParent = new Map();
  for (const t of tasks) {
    if (t.parent_task_id) {
      if (!subsByParent.has(t.parent_task_id)) subsByParent.set(t.parent_task_id, []);
      subsByParent.get(t.parent_task_id).push(t);
    }
  }
  const orphanSubs = tasks.filter((t) => t.parent_task_id && !mainTasks.some((m) => m.id === t.parent_task_id));

  const isLeadUser = [
    'admin_year', 'president', 'director', 'secretary', 'sports_lead',
    'venue_lead', 'ceremony_lead', 'pr_lead', 'medical_lead', 'welfare_lead', 'av_lead',
  ].includes(user.role);

  const canWorkOnTask = (t) =>
    t.assignee_id === user.id ||
    Boolean(user.department_id && t.department_id === user.department_id) ||
    user.role === 'director';

  const canReviewTask = (t) =>
    isLeadUser &&
    (['director', 'president', 'admin_year'].includes(user.role) ||
      Boolean(user.department_id && t.department_id === user.department_id));

  container.innerHTML = `
    <div class="tabs">
      <button class="tab-btn ${activeTab === 'tasks' ? 'active' : ''}" data-tab="tasks">งานหลักและงานย่อย (${tasks.length})</button>
      <button class="tab-btn ${activeTab === 'issues' ? 'active' : ''}" data-tab="issues">ปัญหาและประสานข้ามฝ่าย (${issues.length})</button>
    </div>

    ${activeTab === 'tasks' ? `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('tasks')} รายการงานมอบหมายและการตรวจรับ</h2>
            <div class="panel-sub">งานที่ส่งตรวจยังไม่นับว่าเสร็จ · ไม่แสดง 100% เมื่อยังมีงานย่อยที่ต้องแก้ · แยกงานไม่อัปเดตออกจากงานล่าช้า</div>
          </div>
          <button class="btn btn-primary" id="btn-new-task">+ เพิ่มงานใหม่</button>
        </div>

        <div class="filter-bar">
          <select class="input" id="f-dept">
            <option value="">ทุกฝ่าย</option>
            ${bootstrap.departments.map((d) => `<option value="${esc(d.id)}" ${filterDept === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
          </select>
          <select class="input" id="f-status">
            <option value="">ทุกสถานะ</option>
            <option value="todo" ${filterStatus === 'todo' ? 'selected' : ''}>รอดำเนินการ</option>
            <option value="in_progress" ${filterStatus === 'in_progress' ? 'selected' : ''}>กำลังทำ</option>
            <option value="submitted" ${filterStatus === 'submitted' ? 'selected' : ''}>ส่งรอตรวจรับ</option>
            <option value="returned" ${filterStatus === 'returned' ? 'selected' : ''}>ส่งคืนแก้ไข</option>
            <option value="done" ${filterStatus === 'done' ? 'selected' : ''}>ผ่านตรวจรับ</option>
          </select>
        </div>

        ${[...mainTasks, ...orphanSubs].length ? [...mainTasks, ...orphanSubs].map((t) => renderTaskCard(t, subsByParent.get(t.id) || [], canWorkOnTask, canReviewTask)).join('') : '<div class="empty-box">ไม่พบงานตามเงื่อนไขที่เลือก</div>'}
      </div>
    ` : `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('alert')} ปัญหาหน้างานและบันทึกประสานข้ามฝ่าย</h2>
            <div class="panel-sub">ปัญหาเร่งด่วนจะแจ้งเตือนหัวหน้าฝ่ายและฝ่ายอำนวยการทันที</div>
          </div>
          <button class="btn btn-danger" id="btn-new-issue">+ แจ้งปัญหาใหม่</button>
        </div>

        ${issues.length ? issues.map((iss) => `
          <div class="item-card ${iss.severity === 'urgent' && iss.status !== 'resolved' ? 'highlight-urgent' : ''}">
            <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap;">
              <div>
                <strong>${esc(iss.title)}</strong>
                ${iss.severity === 'urgent' ? '<span class="badge badge-red">เร่งด่วน</span>' : '<span class="badge">ทั่วไป</span>'}
                ${iss.issue_type === 'cross_dept' ? '<span class="badge badge-blue">ประสานข้ามฝ่าย</span>' : ''}
                ${iss.channel === 'phone' ? '<span class="badge">บันทึกจากโทรศัพท์</span>' : ''}
                ${iss.escalated_to_director ? '<span class="badge badge-warn">ส่งต่ออำนวยการแล้ว</span>' : ''}
              </div>
              ${statusBadge(iss.status)}
            </div>
            <p style="margin:6px 0;font-size:13px;">${esc(iss.description)}</p>
            ${iss.resolution_note ? `<div style="font-size:12.5px;color:var(--brand);">ผลการแก้ไข: ${esc(iss.resolution_note)}</div>` : ''}
            <div class="meta-row" style="justify-content:space-between;align-items:center;">
              <div style="display:flex;gap:12px;flex-wrap:wrap;">
                <span>ฝ่ายแจ้ง: ${esc(iss.dept_short || '-')}</span>
                ${iss.target_dept_short ? `<span>ถึงฝ่าย: ${esc(iss.target_dept_short)}</span>` : ''}
                <span>ผู้แจ้ง: ${esc(iss.reported_by_name)}</span>
                ${iss.contact_name ? `<span>ผู้ประสานงาน: ${esc(iss.contact_name)}</span>` : ''}
              </div>
              ${iss.status !== 'resolved' ? `
                <div class="btn-row">
                  ${!iss.escalated_to_director ? `<button class="btn btn-warn btn-sm" data-issue-escalate="${esc(iss.id)}">ส่งต่ออำนวยการ</button>` : ''}
                  <button class="btn btn-primary btn-sm" data-issue-resolve="${esc(iss.id)}">ปิดปัญหา</button>
                </div>
              ` : ''}
            </div>
          </div>
        `).join('') : '<div class="empty-box">ไม่มีรายการปัญหาเปิดอยู่</div>'}
      </div>
    `}
  `;

  // Tab switch (persisted in app routeParams & hash)
  container.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => setParams({ ...params, tab: b.dataset.tab }));
  });

  // Filters (persisted in app routeParams & hash)
  const fDept = container.querySelector('#f-dept');
  const fStatus = container.querySelector('#f-status');
  if (fDept) fDept.addEventListener('change', () => setParams({ ...params, department_id: fDept.value }, { replace: true }));
  if (fStatus) fStatus.addEventListener('change', () => setParams({ ...params, status: fStatus.value }, { replace: true }));

  // Create Task Modal
  const newTaskBtn = container.querySelector('#btn-new-task');
  if (newTaskBtn) {
    newTaskBtn.addEventListener('click', () => {
      const staffUsers = bootstrap.demo_users.filter((u) => !['public', 'club', 'judge'].includes(u.role));
      const allowedDepts = isLeadUser
        ? bootstrap.departments
        : bootstrap.departments.filter((d) => d.id === user.department_id);
      openModal('มอบหมายงานใหม่หรือแตกงานย่อย', `
        <form id="form-new-task" class="form-grid">
          <div class="form-field full">
            <label class="form-label">ชื่องานที่ต้องส่งมอบ *</label>
            <input class="input" name="title" required placeholder="เช่น ตรวจความพร้อมป้ายบอกทางเข้าสนามกลาง" />
          </div>
          <div class="form-field">
            <label class="form-label">ฝ่ายรับผิดชอบ</label>
            <select class="input" name="department_id">
              ${(allowedDepts.length ? allowedDepts : bootstrap.departments).map((d) => `<option value="${esc(d.id)}" ${d.id === user.department_id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ผู้รับผิดชอบหลัก</label>
            <select class="input" name="assignee_id">
              ${staffUsers.map((u) => `<option value="${esc(u.id)}" ${u.id === user.id ? 'selected' : ''}>${esc(u.full_name)} (${esc(u.role_label)})</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">แตกเป็นงานย่อยภายใต้งานหลัก (ถ้ามี)</label>
            <select class="input" name="parent_task_id">
              <option value="">— เป็นงานหลัก —</option>
              ${mainTasks.map((m) => `<option value="${esc(m.id)}">${esc(m.title)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">วันครบกำหนด (เว้นว่างหากรอกำหนด)</label>
            <input class="input" type="date" name="due_date" />
          </div>
          <div class="form-field full">
            <label class="form-label">รายละเอียดและสิ่งที่ต้องส่ง</label>
            <textarea class="input" name="description" placeholder="ระบุรายละเอียดและหลักฐานที่ต้องแนบ"></textarea>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกงาน</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-new-task').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          try {
            await apiPost('/api/tasks', fd);
            toast('สร้างและมอบหมายงานเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    });
  }

  // Task Transition Buttons (Start / Submit / Approve / Return with reason)
  container.querySelectorAll('[data-task-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const taskId = btn.dataset.taskId;
      const action = btn.dataset.taskAction;
      if (action === 'return') {
        openModal('ส่งคืนงานให้แก้ไข', `
          <form id="form-return-task" class="form-grid">
            <div class="form-field full">
              <label class="form-label">เหตุผลและจุดที่ต้องแก้ไข *</label>
              <textarea class="input" name="note" required placeholder="ระบุรายละเอียดให้ผู้รับงานแก้ไขได้ตรงจุด"></textarea>
            </div>
            <div class="form-field full btn-row" style="justify-content:flex-end;">
              <button type="submit" class="btn btn-danger">ยืนยันส่งคืน</button>
            </div>
          </form>
        `, (body, close) => {
          body.querySelector('#form-return-task').addEventListener('submit', async (e) => {
            e.preventDefault();
            const note = new FormData(e.target).get('note');
            try {
              await apiPost(`/api/tasks/${taskId}/transition`, { action: 'return', note });
              toast('ส่งคืนงานพร้อมเหตุผลและแจ้งเตือนเจ้าของงานแล้ว', 'success');
              close();
              await reload();
            } catch (err) {
              toast(err.message, 'error');
            }
          });
        });
        return;
      }
      try {
        await apiPost(`/api/tasks/${taskId}/transition`, { action });
        toast(action === 'approve' ? 'ตรวจรับงานผ่านเรียบร้อย' : action === 'submit' ? 'ส่งงานเข้าคิวรอตรวจรับแล้ว' : 'เริ่มดำเนินงานแล้ว', 'success');
        await reload();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // New Issue Modal
  const newIssueBtn = container.querySelector('#btn-new-issue');
  if (newIssueBtn) {
    newIssueBtn.addEventListener('click', () => {
      openModal('แจ้งปัญหาหน้างานหรือประสานข้ามฝ่าย', `
        <form id="form-new-issue" class="form-grid">
          <div class="form-field full">
            <label class="form-label">หัวข้อปัญหาหรือสิ่งที่ขอประสาน *</label>
            <input class="input" name="title" required placeholder="เช่น ต้องการปลั๊กพ่วงเพิ่มที่จุดเช็กอินสนามฟุตบอล" />
          </div>
          <div class="form-field">
            <label class="form-label">ความเร่งด่วน</label>
            <select class="input" name="severity">
              <option value="normal">ทั่วไป (หัวหน้าฝ่ายรับเรื่อง)</option>
              <option value="urgent">เร่งด่วน (แจ้งอำนวยการทันที)</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ช่องทางการแจ้ง</label>
            <select class="input" name="channel">
              <option value="web">แจ้งผ่านระบบโดยตรง</option>
              <option value="phone">บันทึกข้อตกลงหลังประสานทางโทรศัพท์</option>
              <option value="radio">บันทึกข้อตกลงหน้างาน</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ฝ่ายที่รับเรื่องประสาน</label>
            <select class="input" name="target_department_id">
              <option value="">— ไม่ระบุ —</option>
              ${bootstrap.departments.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ช่องทางติดต่อกลับภายใน (ถ้ามี)</label>
            <input class="input" name="contact_phone" placeholder="ระบุช่องทางติดต่อภายในทีม" />
          </div>
          <div class="form-field full">
            <label class="form-label">รายละเอียด *</label>
            <textarea class="input" name="description" required placeholder="ระบุรายละเอียด สิ่งที่ตกลง และเวลาที่ต้องการ"></textarea>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-danger">บันทึกแจ้งเรื่อง</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-new-issue').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.issue_type = fd.target_department_id ? 'cross_dept' : 'blocker';
          try {
            await apiPost('/api/issues', fd);
            toast('บันทึกแจ้งปัญหาเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    });
  }

  container.querySelectorAll('[data-issue-escalate]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost(`/api/issues/${btn.dataset.issueEscalate}/status`, { escalate: true });
        toast('ส่งต่อปัญหาให้ฝ่ายอำนวยการแล้ว', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  container.querySelectorAll('[data-issue-resolve]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost(`/api/issues/${btn.dataset.issueResolve}/status`, { status: 'resolved', resolution_note: 'แก้ไขและตรวจสอบเรียบร้อยแล้ว' });
        toast('ปิดรายการปัญหาแล้ว', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

function renderTaskCard(t, subs, canWorkOnTask, canReviewTask) {
  const canWork = canWorkOnTask(t);
  const canReview = canReviewTask(t);
  const hasUnfinishedSubs = t.subtask_total > 0 && t.subtask_approved < t.subtask_total;
  const showStart = canWork && (t.status === 'todo' || t.status === 'returned');
  const showSubmit = canWork && (t.status === 'in_progress' || t.status === 'returned');
  const showApprove = canReview && t.status === 'submitted' && !hasUnfinishedSubs;
  const showReturn = canReview && t.status === 'submitted';
  const showSubtaskBlockNote = canReview && t.status === 'submitted' && hasUnfinishedSubs;

  return `
    <div class="item-card ${t.status === 'returned' ? 'highlight-urgent' : t.is_overdue ? 'highlight-warn' : ''}">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap;">
        <div>
          <strong>${esc(t.title)}</strong>
          ${t.is_overdue ? '<span class="badge badge-red">ล่าช้า</span>' : ''}
          ${t.is_stale ? '<span class="badge badge-warn">ไม่อัปเดต</span>' : ''}
          ${t.linked_resolution_id ? '<span class="badge badge-blue">เชื่อมมติประชุม</span>' : ''}
        </div>
        ${statusBadge(t.status)}
      </div>
      ${t.description ? `<div style="font-size:12.5px;color:var(--ink-muted);margin-top:4px;">${esc(t.description)}</div>` : ''}
      ${t.return_reason ? `<div class="callout callout-danger" style="margin:8px 0 4px;padding:7px 10px;font-size:12.5px;"><strong>เหตุผลที่ส่งคืน:</strong> ${esc(t.return_reason)}</div>` : ''}
      <div class="meta-row" style="margin-bottom:8px;">
        <span>ฝ่าย: <strong>${esc(t.department_short || '-')}</strong></span>
        <span>ผู้รับผิดชอบ: ${esc(t.assignee_name || '-')}</span>
        <span>กำหนด: ${t.due_date ? fmtDateThai(t.due_date) : '<strong>รอกำหนด</strong>'}</span>
        <span>ความคืบหน้า: <strong>${t.progress_pct}%</strong>${t.subtask_total ? ` (งานย่อยผ่าน ${t.subtask_approved}/${t.subtask_total})` : ''}</span>
      </div>
      <div class="progress-track" style="margin-bottom:10px;"><div class="progress-fill" style="width:${t.progress_pct}%"></div></div>
      ${(showStart || showSubmit || showApprove || showReturn || showSubtaskBlockNote) ? `
        <div class="btn-row">
          ${showStart ? `<button class="btn btn-sm" data-task-id="${esc(t.id)}" data-task-action="start">${t.status === 'returned' ? 'รับไปแก้ไข' : 'เริ่มดำเนินการ'}</button>` : ''}
          ${showSubmit ? `<button class="btn btn-primary btn-sm" data-task-id="${esc(t.id)}" data-task-action="submit">ส่งตรวจงาน</button>` : ''}
          ${showApprove ? `<button class="btn btn-primary btn-sm" data-task-id="${esc(t.id)}" data-task-action="approve">ตรวจรับผ่าน</button>` : ''}
          ${showReturn ? `<button class="btn btn-danger btn-sm" data-task-id="${esc(t.id)}" data-task-action="return">ส่งคืนแก้ไข</button>` : ''}
          ${showSubtaskBlockNote ? '<span class="badge badge-warn">รอตรวจรับงานย่อยให้ครบก่อนอนุมัติงานหลัก</span>' : ''}
        </div>
      ` : ''}
      ${subs.length ? `
        <div style="margin-top:12px;padding-left:14px;border-left:2px solid var(--line);">
          <div style="font-size:11.5px;font-weight:600;color:var(--ink-muted);margin-bottom:6px;">งานย่อย (${subs.filter((s) => s.status === 'done').length}/${subs.length} ผ่านตรวจรับ):</div>
          ${subs.map((s) => renderTaskCard(s, [], canWorkOnTask, canReviewTask)).join('')}
        </div>
      ` : ''}
    </div>
  `;
}
