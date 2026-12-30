import { apiGet, apiPost } from '../api.js?v=1.1.0';
import { esc, fmtDateThai, fmtTime24, facPill, statusBadge, openModal, toast } from '../ui.js?v=1.1.0';
import { icon } from '../icons.js?v=1.1.0';

export async function renderSupport(container, ctx, params = {}) {
  const { user, reload, setParams } = ctx;
  const activeTab = params.tab || 'welfare';

  let welData, medData;
  try {
    [welData, medData] = await Promise.all([apiGet('/api/welfare'), apiGet('/api/medical')]);
  } catch (err) {
    container.innerHTML = `<div class="callout callout-danger">${esc(err.message)}</div>`;
    return;
  }

  const isWelfare = ['welfare_lead', 'director', 'member', 'ceremony_lead'].includes(user.role);
  const isMedLead = user.role === 'medical_lead';

  container.innerHTML = `
    <div class="tabs">
      <button class="tab-btn ${activeTab === 'welfare' ? 'active' : ''}" data-tab="welfare">จุดบริการสวัสดิการ (${welData.items.length})</button>
      <button class="tab-btn ${activeTab === 'medical' ? 'active' : ''}" data-tab="medical">จุดปฐมพยาบาลและประสานเหตุ (${medData.stations.length})</button>
    </div>

    ${activeTab === 'welfare' ? `
      <div class="callout callout-info">
        <strong>หลักการติดตามยอดจุดบริการ:</strong>
        แยกของสิ้นเปลือง (น้ำดื่มและอาหาร) ออกจากภาชนะที่ต้องส่งคืน (เช่น ถังน้ำแข็ง) · ระบบคำนวณยอดที่ต้องส่งเพิ่ม ส่วนต่างระหว่างยอดส่งกับรับจริง และยอดขาดรวมที่จุดบริการให้อัตโนมัติ
      </div>
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('box')} แผนจัดส่งและยอดคงเหลือจุดบริการสวัสดิการ</h2>
            <div class="panel-sub">เจ้าของจุดยืนยันยอดรับจริงและแจ้งของขาดได้ทันที</div>
          </div>
          ${['welfare_lead', 'director'].includes(user.role) ? '<button class="btn btn-primary btn-sm" id="btn-new-wel">+ เพิ่มจุดบริการ</button>' : ''}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>จุดบริการและรายการ</th>
                <th>ประเภท</th>
                <th>ขอ / ส่ง / รับจริง / คงเหลือ</th>
                <th>ต้องส่งเพิ่ม / ส่วนต่าง / ขาดรวม</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              ${welData.items.map((w) => `
                <tr>
                  <td>
                    <strong>${esc(w.service_point)}</strong>
                    <div>${esc(w.item_name)} (${esc(w.activity_round)})</div>
                    <div style="font-size:11.5px;color:var(--ink-soft);">${esc(w.note || '')}</div>
                  </td>
                  <td>${w.is_consumable ? '<span class="badge">ของสิ้นเปลือง</span>' : '<span class="badge badge-warn">ภาชนะต้องคืน</span>'}</td>
                  <td>
                    ขอ <strong>${w.requested_qty}</strong> · ส่ง <strong>${w.dispatched_qty}</strong> · รับจริง <strong>${w.received_qty}</strong> · เหลือ <strong>${w.remaining_qty}</strong> ${esc(w.unit)}
                  </td>
                  <td>
                    <span class="badge badge-blue">ต้องส่งเพิ่ม ${w.pending_dispatch}</span>
                    ${w.transit_discrepancy > 0 ? `<span class="badge badge-red">ส่วนต่างส่ง-รับ ${w.transit_discrepancy}</span>` : ''}
                    <span class="badge ${w.point_shortage > 0 ? 'badge-warn' : 'badge-green'}">ขาดรวม ${w.point_shortage}</span>
                  </td>
                  <td>${isWelfare ? `<button class="btn btn-sm" data-edit-wel="${esc(w.id)}">อัปเดตยอด</button>` : '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : `
      <div class="callout callout-warn">
        <strong>หลักการคุ้มครองความเป็นส่วนตัวด้านปฐมพยาบาล:</strong> ${esc(medData.privacy_notice)}
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('heart')} จุดประจำการพยาบาลและความพร้อม</h2>
            <div class="panel-sub">แสดงสถานะความพร้อม รอบเวร และกำลังคนของแต่ละจุดปฐมพยาบาล</div>
          </div>
          <button class="btn btn-danger btn-sm" id="btn-new-dispatch">+ แจ้งประสานเหตุปฐมพยาบาล</button>
        </div>
        <div class="grid grid-2">
          ${medData.stations.map((st) => `
            <div class="item-card ${st.needs_backup ? 'highlight-urgent' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <strong>${esc(st.name)}</strong>
                ${statusBadge(st.readiness_status)}
              </div>
              <div class="meta-row">
                <span>รอบเวร: ${esc(st.shift_label)}</span>
                <span>กำลังคน: <strong>${st.staff_count} คน</strong></span>
              </div>
              ${['medical_lead', 'director'].includes(user.role) ? `
                <div class="btn-row" style="margin-top:10px;">
                  <button class="btn btn-sm ${st.readiness_status === 'ready' ? 'btn-primary' : ''}" data-med-st="${esc(st.id)}" data-state="ready">พร้อมรับเหตุ</button>
                  <button class="btn btn-sm" data-med-st="${esc(st.id)}" data-state="busy">กำลังดูแลเหตุ</button>
                  <button class="btn btn-danger btn-sm" data-med-st="${esc(st.id)}" data-state="needs_support">ขอกำลังเสริม</button>
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('shield')} รายการประสานเหตุปฐมพยาบาล (เฉพาะผู้รับผิดชอบ)</h2>
            <div class="panel-sub">เก็บเฉพาะสถานที่ เวลา และความต้องการประสานงาน — ไม่เก็บประวัติการรักษาหรือภาพผู้บาดเจ็บ</div>
          </div>
        </div>
        ${medData.can_view_dispatches ? (
          medData.dispatches.length ? medData.dispatches.map((d) => `
            <div class="item-card ${d.urgency === 'urgent' && d.status !== 'closed' ? 'highlight-urgent' : ''}">
              <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;">
                <div><strong>${esc(d.location_text)}</strong> · เวลา ${esc(d.reported_time)} น. <span class="badge">${esc(d.station_name)}</span></div>
                ${statusBadge(d.status)}
              </div>
              <div style="margin:6px 0;font-size:13px;">${esc(d.summary_ops)}</div>
              <div class="meta-row" style="justify-content:space-between;align-items:center;">
                <span>ผู้แจ้ง: ${esc(d.reported_by_name)} · ผู้เข้าดูแล: ${esc(d.responder_name || 'รอรับเรื่อง')}</span>
                ${isMedLead && d.status !== 'closed' ? `
                  <div class="btn-row">
                    <button class="btn btn-sm" data-disp-st="${esc(d.id)}" data-state="on_site">ถึงจุดแล้ว</button>
                    <button class="btn btn-warn btn-sm" data-disp-st="${esc(d.id)}" data-state="transferred">ส่งต่อ</button>
                    <button class="btn btn-primary btn-sm" data-disp-st="${esc(d.id)}" data-state="closed">ปิดเหตุ</button>
                  </div>
                ` : ''}
              </div>
            </div>
          `).join('') : '<div class="empty-box">ยังไม่มีรายการประสานเหตุ</div>'
        ) : '<div class="callout callout-info">บทบาทปัจจุบันมองเห็นเฉพาะความพร้อมกำลังคนของจุดพยาบาล (สงวนรายละเอียดรายการเหตุตามหลักคุ้มครองความเป็นส่วนตัว)</div>'}
      </div>
    `}
  `;

  container.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => setParams({ ...params, tab: b.dataset.tab }));
  });

  // Update Welfare Qty
  container.querySelectorAll('[data-edit-wel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const w = welData.items.find((x) => x.id === btn.dataset.editWel);
      if (!w) return;
      openModal(`อัปเดตยอดจุดบริการ: ${w.item_name}`, `
        <form id="form-wel-upd" class="form-grid">
          <div class="form-field"><label class="form-label">จำนวนที่ต้องการ (ขอ)</label><input class="input" type="number" name="requested_qty" value="${w.requested_qty}" min="0" /></div>
          <div class="form-field"><label class="form-label">จำนวนที่จัดส่งออกจากคลัง</label><input class="input" type="number" name="dispatched_qty" value="${w.dispatched_qty}" min="0" /></div>
          <div class="form-field"><label class="form-label">จำนวนที่จุดรับจริง</label><input class="input" type="number" name="received_qty" value="${w.received_qty}" min="0" /></div>
          <div class="form-field"><label class="form-label">คงเหลือที่จุดตอนนี้</label><input class="input" type="number" name="remaining_qty" value="${w.remaining_qty}" min="0" /></div>
          <div class="form-field full"><label class="form-label">หมายเหตุ</label><input class="input" name="note" value="${esc(w.note || '')}" /></div>
          <div class="form-field full btn-row" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary">บันทึกและคำนวณยอดขาดใหม่</button></div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-wel-upd').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost(`/api/welfare/${w.id}/update`, Object.fromEntries(new FormData(e.target).entries()));
            toast('อัปเดตยอดสวัสดิการเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // New Welfare Item
  const newWelBtn = container.querySelector('#btn-new-wel');
  if (newWelBtn) {
    newWelBtn.addEventListener('click', () => {
      openModal('เพิ่มรายการจุดบริการสวัสดิการ', `
        <form id="form-new-wel" class="form-grid">
          <div class="form-field full"><label class="form-label">จุดบริการ *</label><input class="input" name="service_point" required placeholder="เช่น จุดบริการสนามเปตอง" /></div>
          <div class="form-field"><label class="form-label">รายการของ *</label><input class="input" name="item_name" required placeholder="เช่น น้ำดื่มขวดเล็ก" /></div>
          <div class="form-field"><label class="form-label">หน่วยนับ</label><input class="input" name="unit" value="แพ็ก" /></div>
          <div class="form-field"><label class="form-label">จำนวนที่ขอ *</label><input class="input" type="number" name="requested_qty" value="40" min="1" required /></div>
          <div class="form-field"><label class="form-label">จำนวนที่จัดส่งแล้ว</label><input class="input" type="number" name="dispatched_qty" value="0" min="0" /></div>
          <div class="form-field full btn-row" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary">เพิ่มรายการ</button></div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-new-wel').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost('/api/welfare', Object.fromEntries(new FormData(e.target).entries()));
            toast('เพิ่มจุดบริการสวัสดิการแล้ว', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  // Medical Station Status
  container.querySelectorAll('[data-med-st]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost(`/api/medical/stations/${btn.dataset.medSt}`, { readiness_status: btn.dataset.state });
        toast('อัปเดตสถานะจุดพยาบาลแล้ว', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Medical Dispatch Create
  const newDispBtn = container.querySelector('#btn-new-dispatch');
  if (newDispBtn) {
    newDispBtn.addEventListener('click', () => {
      openModal('แจ้งประสานเหตุปฐมพยาบาล (งดระบุข้อมูลการรักษาและภาพผู้บาดเจ็บ)', `
        <form id="form-disp" class="form-grid">
          <div class="form-field">
            <label class="form-label">จุดพยาบาลรับเรื่อง</label>
            <select class="input" name="station_id">
              ${medData.stations.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ความเร่งด่วน</label>
            <select class="input" name="urgency">
              <option value="normal">ปกติ</option>
              <option value="urgent">เร่งด่วน</option>
            </select>
          </div>
          <div class="form-field full">
            <label class="form-label">สถานที่ที่ต้องการทีมช่วยเหลือ *</label>
            <input class="input" name="location_text" required placeholder="เช่น ขอบสนามฟุตบอลฝั่งทิศใต้" />
          </div>
          <div class="form-field full">
            <label class="form-label">รายละเอียดประสานงานที่จำเป็น (ห้ามกรอกชื่อ รหัสนักศึกษา หรือคำวินิจฉัย) *</label>
            <textarea class="input" name="summary_ops" required placeholder="เช่น ขอทีมปฐมพยาบาลพร้อมเปลสนามและน้ำแข็งประคบ"></textarea>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-danger">ส่งแจ้งเหตุถึงจุดพยาบาล</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-disp').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost('/api/medical/dispatches', Object.fromEntries(new FormData(e.target).entries()));
            toast('ส่งเรื่องประสานทีมปฐมพยาบาลเรียบร้อยแล้ว', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  // Dispatch Status
  container.querySelectorAll('[data-disp-st]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost(`/api/medical/dispatches/${btn.dataset.dispSt}/status`, { status: btn.dataset.state });
        toast('อัปเดตสถานะการเข้าดูแลแล้ว', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ======================== PR PUBLISH ========================
export async function renderPr(container, ctx) {
  const { user, reload } = ctx;
  const [prData, pubData] = await Promise.all([apiGet('/api/pr/posts'), apiGet('/api/public/overview')]);
  const canEditPr = ['pr_lead', 'director'].includes(user.role);
  const stalePosts = prData.posts.filter((p) => p.needs_update);

  const approvedMatches = pubData.matches.filter((m) => m.result_status === 'approved');
  const canvaText = approvedMatches.map((m) =>
    `[${m.category_name} · ${m.round_name}] ${m.home_short} (${m.home_color_name}) ${m.home_score} - ${m.away_score} ${m.away_short} (${m.away_color_name}) | ผู้ชนะ: ${m.winner_short}`
  ).join('\n');

  container.innerHTML = `
    ${stalePosts.length ? `
      <div class="callout callout-danger">
        <strong>พบสื่อที่เผยแพร่ไปแล้วและข้อมูลต้นทางเปลี่ยน (${stalePosts.length} รายการ):</strong>
        กรุณาตรวจสอบและแก้ไขโพสต์เดิมตามช่องทางที่เผยแพร่ แล้วกดยืนยันเผยแพร่รุ่นปรับปรุง
      </div>
    ` : ''}

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">${icon('megaphone')} ศูนย์ประชาสัมพันธ์และเผยแพร่ข่าว</h2>
          <div class="panel-sub">ดึงตารางประกาศและผลรับรองจากชุดข้อมูลเดียวกับหน้าผู้ชม · ชี้สื่อที่ต้องแก้ทันทีเมื่อตารางหรือผลแข่งเปลี่ยน</div>
        </div>
        <div class="btn-row">
          <button class="btn btn-sm" id="btn-copy-canva">คัดลอกสรุปผลทางการ</button>
          ${canEditPr ? '<button class="btn btn-primary btn-sm" id="btn-new-pr">+ สร้างข่าวหรือประกาศ</button>' : ''}
        </div>
      </div>

      ${prData.posts.map((p) => `
        <div class="item-card ${p.needs_update ? 'highlight-urgent' : ''}">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;">
            <div>
              <strong>${esc(p.title)}</strong>
              <span class="badge">${esc(p.channel)}</span>
              ${p.needs_update ? '<span class="badge badge-red">ต้องแก้ไขสื่อ (ข้อมูลต้นทางเปลี่ยน)</span>' : ''}
            </div>
            ${statusBadge(p.status)}
          </div>
          ${p.stale_reason ? `<div class="callout callout-danger" style="margin:6px 0;padding:6px 10px;font-size:12px;">สาเหตุที่ต้องแก้: ${esc(p.stale_reason)}</div>` : ''}
          <p style="margin:6px 0;font-size:13px;">${esc(p.body_text)}</p>
          <div class="meta-row" style="justify-content:space-between;align-items:center;">
            <span>${p.published_by ? `เผยแพร่โดย: ${esc(p.published_by)} (${fmtTime24(p.published_at)})` : 'ฉบับร่าง ยังไม่ขึ้นหน้าสาธารณะ'}</span>
            ${canEditPr ? `
              <button class="btn btn-primary btn-sm" data-pub-pr="${esc(p.id)}">${p.needs_update ? 'แก้ไขและยืนยันรุ่นล่าสุด' : p.status === 'published' ? 'แก้ไขข้อความ' : 'เผยแพร่ขึ้นหน้าสาธารณะ'}</button>
            ` : ''}
          </div>
        </div>
      `).join('')}
    </div>
  `;

  container.querySelector('#btn-copy-canva').addEventListener('click', () => {
    openModal('สรุปผลทางการพร้อมคัดลอกทำสื่อประชาสัมพันธ์', `
      <div class="callout callout-info">ข้อมูลด้านล่างดึงจากผลรับรองทางการเท่านั้น ไม่มีข้อมูลส่วนบุคคลของนักกีฬา</div>
      <textarea class="input" rows="8" readonly>${esc(canvaText || 'ยังไม่มีผลรับรองทางการ')}</textarea>
    `);
  });

  const newPrBtn = container.querySelector('#btn-new-pr');
  if (newPrBtn) {
    newPrBtn.addEventListener('click', () => {
      openModal('สร้างข่าวหรือประกาศสาธารณะ', `
        <form id="form-pr" class="form-grid">
          <div class="form-field full"><label class="form-label">หัวข้อข่าว *</label><input class="input" name="title" required placeholder="เช่น สรุปเหรียญรางวัลล่าสุดชงโคเกมส์ 2569" /></div>
          <div class="form-field"><label class="form-label">ช่องทาง</label><input class="input" name="channel" value="หน้าเว็บสาธารณะและเพจองค์การนักศึกษา" /></div>
          <div class="form-field">
            <label class="form-label">ผูกกับคู่แข่ง (เพื่อแจ้งเตือนอัตโนมัติหากผลเปลี่ยน)</label>
            <select class="input" name="linked_match_id">
              <option value="">— ไม่ผูกคู่แข่ง —</option>
              ${pubData.matches.map((m) => `<option value="${esc(m.id)}">${esc(m.match_code)} · ${esc(m.category_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field full"><label class="form-label">ข้อความประกาศ *</label><textarea class="input" name="body_text" rows="4" required>${esc(canvaText)}</textarea></div>
          <div class="form-field full"><label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" name="publish" checked /> เผยแพร่ขึ้นหน้าผู้ชมทันทีหลังตรวจทาน</label></div>
          <div class="form-field full btn-row" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary">บันทึกข่าวประชาสัมพันธ์</button></div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-pr').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.publish = body.querySelector('[name=publish]').checked;
          try {
            await apiPost('/api/pr/posts', fd);
            toast('บันทึกและเผยแพร่ข่าวประชาสัมพันธ์เรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  container.querySelectorAll('[data-pub-pr]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = prData.posts.find((x) => x.id === btn.dataset.pubPr);
      if (!p) return;
      openModal(`เผยแพร่หรือปรับปรุงสื่อ: ${p.title}`, `
        <form id="form-upd-pr" class="form-grid">
          <div class="form-field full"><label class="form-label">หัวข้อ</label><input class="input" name="title" value="${esc(p.title)}" required /></div>
          <div class="form-field full"><label class="form-label">เนื้อหาล่าสุด</label><textarea class="input" name="body_text" rows="4" required>${esc(p.body_text)}</textarea></div>
          <div class="form-field full btn-row" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary">ยืนยันเผยแพร่และล้างสถานะสื่อเก่า</button></div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-upd-pr').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost(`/api/pr/posts/${p.id}/publish`, Object.fromEntries(new FormData(e.target).entries()));
            toast('อัปเดตและเผยแพร่ข่าวรุ่นล่าสุดเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });
}

// ======================== PUBLIC VIEW ========================
export async function renderPublic(container) {
  const data = await apiGet('/api/public/overview');
  const liveMatches = data.matches.filter((m) => m.result_status === 'live_unverified');
  const approvedMatches = data.matches.filter((m) => m.result_status === 'approved');
  const upcomingMatches = data.matches.filter((m) => m.result_status === 'none');

  container.innerHTML = `
    <div class="callout callout-green" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
      <div>
        <strong>ชงโคเกมส์ 2569 — หน้าข้อมูลสำหรับผู้ชมทั่วไป (สาธารณะ)</strong>
        <div style="font-size:12px;">แสดงเฉพาะตารางที่ประกาศแล้ว คะแนนสด (ระบุยังไม่รับรอง) ผลรับรองทางการ และข่าวประชาสัมพันธ์ โดยสงวนข้อมูลส่วนบุคคลและข้อมูลภายในทั้งหมด</div>
      </div>
      <span class="badge badge-green">อัปเดต ${fmtTime24(data.updated_at)}</span>
    </div>

    ${liveMatches.length ? `
      <div class="panel" style="border-left:4px solid var(--brand);">
        <div class="panel-head"><h2 class="panel-title">${icon('clock')} คะแนนสดระหว่างแข่งขัน (ยังไม่รับรองทางการ)</h2></div>
        <div class="grid grid-2">
          ${liveMatches.map((m) => `
            <div class="item-card highlight-live" style="margin:0;">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
                <strong>${esc(m.category_name)} · ${esc(m.round_name)}</strong>
                <span class="badge badge-warn">${esc(m.score_badge)}</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap;">
                ${facPill(m.home_short, m.home_color_name, m.home_color_hex)}
                <strong style="font-size:18px;">${m.home_score ?? 0} : ${m.away_score ?? 0}</strong>
                ${facPill(m.away_short, m.away_color_name, m.away_color_hex)}
              </div>
              <div class="meta-row"><span>${esc(m.venue_name || '-')}</span><span>${esc(m.start_time)} น.</span></div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    <div class="grid grid-2">
      <div class="panel">
        <div class="panel-head"><h2 class="panel-title">${icon('trophy')} ตารางเหรียญและคะแนนถ้วยรวม</h2></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>คณะ (สีประจำคณะ)</th><th>ทอง</th><th>เงิน</th><th>ทองแดง</th>${data.standings.formula_enabled ? '<th>คะแนนรวม</th>' : ''}</tr></thead>
            <tbody>
              ${data.standings.medal_table.map((r) => `
                <tr>
                  <td>${facPill(r.short_name, r.color_name, r.color_hex)}</td>
                  <td><strong>${r.gold}</strong></td>
                  <td>${r.silver}</td>
                  <td>${r.bronze}</td>
                  ${data.standings.formula_enabled ? `<td><strong style="color:var(--brand);">${r.points}</strong></td>` : ''}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div style="font-size:11.5px;color:var(--ink-soft);margin-top:8px;">หมายเหตุ: คะแนนสะสมถ้วยรวมใช้สูตรตัวอย่างเพื่อสาธิตระบบ (ทอง ${data.standings.gold_points} / เงิน ${data.standings.silver_points} / ทองแดง ${data.standings.bronze_points}) ยังไม่ใช่หลักเกณฑ์ทางการ</div>
      </div>

      <div class="panel">
        <div class="panel-head"><h2 class="panel-title">${icon('megaphone')} ข่าวประกาศและผลรับรองล่าสุด</h2></div>
        ${data.posts.map((p) => `
          <div class="item-card">
            <strong>${esc(p.title)}</strong>
            <p style="margin:5px 0;font-size:12.5px;color:var(--ink-muted);">${esc(p.body_text)}</p>
            <div class="meta-row"><span>${esc(p.channel)}</span><span>เผยแพร่ ${fmtTime24(p.published_at)}</span></div>
          </div>
        `).join('')}
      </div>
    </div>

    ${data.approved_contests.length ? `
      <div class="panel">
        <div class="panel-head"><h2 class="panel-title">${icon('trophy')} ผลการประกวดที่รับรองแล้ว (รางวัลแยกจากถ้วยกีฬา)</h2></div>
        ${data.approved_contests.map((c) => `
          <div style="margin-bottom:10px;">
            <strong>${esc(c.contest.name)} (${esc(c.contest.round_name)})</strong>
            <div class="table-wrap" style="margin-top:6px;">
              <table>
                <thead><tr><th>อันดับ</th><th>คณะ</th><th>คะแนนรวม</th></tr></thead>
                <tbody>
                  ${c.standings.map((s, idx) => `<tr><td>#${idx + 1}</td><td>${facPill(s.short_name, s.color_name, s.color_hex)}</td><td><strong>${s.total_score}</strong></td></tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `).join('')}
      </div>
    ` : ''}

    <div class="panel">
      <div class="panel-head"><h2 class="panel-title">${icon('calendar')} ตารางแข่งขันและผลรับรองทางการ (${data.matches.length} คู่)</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>วันและเวลา</th><th>กีฬาและรอบ</th><th>คู่แข่งขัน</th><th>สนาม</th><th>ผลและสถานะ</th></tr></thead>
          <tbody>
            ${[...approvedMatches, ...upcomingMatches].map((m) => `
              <tr>
                <td><strong>${fmtDateThai(m.match_date)}</strong><div>${esc(m.start_time)}–${esc(m.end_time)} น.</div></td>
                <td><strong>${esc(m.category_name)}</strong><div style="font-size:11.5px;color:var(--ink-soft);">${esc(m.round_name)}</div></td>
                <td>${facPill(m.home_short, m.home_color_name, m.home_color_hex)} พบ ${facPill(m.away_short, m.away_color_name, m.away_color_hex)}</td>
                <td>${esc(m.venue_name || '-')} (คอร์ต ${m.court_no || 1})</td>
                <td>
                  ${m.result_status === 'approved' ? `<strong>${m.home_score} - ${m.away_score}</strong> <span class="badge badge-green">รับรองแล้ว</span>` : `<span class="badge">${esc(m.score_badge)}</span>`}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
