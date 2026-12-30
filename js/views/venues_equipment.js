import { apiGet, apiPost } from '../api.js?v=1.1.0';
import { esc, fmtDateThai, statusBadge, openModal, toast } from '../ui.js?v=1.1.0';
import { icon } from '../icons.js?v=1.1.0';

export async function renderVenuesEquipment(container, ctx, params = {}) {
  const { user, bootstrap, reload, setParams } = ctx;
  const activeTab = params.tab || 'venues';

  let venueData, eqData;
  try {
    [venueData, eqData] = await Promise.all([apiGet('/api/venues'), apiGet('/api/equipment')]);
  } catch (err) {
    container.innerHTML = `<div class="callout callout-danger">${esc(err.message)}</div>`;
    return;
  }

  const isVenueTeam = ['venue_lead', 'director', 'member'].includes(user.role);
  const isSportsTeam = ['sports_lead', 'field_staff'].includes(user.role);
  const staffUsers = bootstrap.demo_users.filter((u) => !['public', 'club', 'judge'].includes(u.role));

  container.innerHTML = `
    <div class="tabs">
      <button class="tab-btn ${activeTab === 'venues' ? 'active' : ''}" data-tab="venues">สนามและการตรวจรับพื้นที่ (${venueData.venues.length})</button>
      <button class="tab-btn ${activeTab === 'equipment' ? 'active' : ''}" data-tab="equipment">อุปกรณ์และการส่งมอบคืน (${eqData.lots.length})</button>
    </div>

    ${activeTab === 'venues' ? `
      <div class="callout callout-info">
        <strong>หลักการตรวจรับสนาม:</strong>
        แยกสถานะ "การจองพื้นที่" ออกจาก "ความพร้อมเตรียมสนาม" · แม้ฝ่ายสถานที่เตรียมครบทุกข้อแล้ว ระบบจะยังแสดง <strong>"รอฝ่ายกีฬาตรวจรับ"</strong> จนกว่าฝ่ายกีฬาจะเดินตรวจและยืนยันรับพื้นที่ (รายการออนไลน์ไม่ต้องจองพื้นที่จริง)
      </div>

      ${venueData.venues.map((v) => {
        const latest = v.inspections[0];
        return `
          <div class="panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">${icon('map')} ${esc(v.name)}</h2>
                <div class="panel-sub">${esc(v.zone)} · จำนวนสนามย่อยหรือคอร์ต: ${v.courts_count} · ช่วงเวลา: ${esc(v.approved_window || '-')}</div>
              </div>
              <div class="btn-row">
                <span>จองพื้นที่: ${statusBadge(v.booking_status)}</span>
                <span>ความพร้อม: ${statusBadge(v.readiness_status)}</span>
              </div>
            </div>
            <div class="meta-row" style="margin-bottom:10px;">
              <span>ผู้ดูแลสนาม: ${esc(v.caretaker_name || '-')}</span>
              <span>บันทึกประสาน: ${esc(v.call_note || '-')}</span>
              ${v.accepted_date ? `<span style="color:var(--brand);">ตรวจรับล่าสุด: ${fmtDateThai(v.accepted_date)}</span>` : ''}
            </div>

            ${!v.is_online ? `
              <div class="btn-row" style="margin-bottom:12px;">
                ${['venue_lead', 'secretary', 'director'].includes(user.role) ? `<button class="btn btn-sm" data-edit-booking="${esc(v.id)}">อัปเดตผลขอจองพื้นที่</button>` : ''}
                ${isVenueTeam ? `<button class="btn btn-primary btn-sm" data-submit-insp="${esc(v.id)}">ส่งตรวจความพร้อมสนาม</button>` : ''}
              </div>

              ${latest ? `
                <div class="item-card ${latest.status === 'awaiting_acceptance' ? 'highlight-warn' : latest.status === 'returned' ? 'highlight-urgent' : ''}">
                  <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
                    <div><strong>รอบตรวจรับล่าสุด (${fmtDateThai(latest.inspection_date)}) — ${esc(latest.sport_label)}</strong></div>
                    ${statusBadge(latest.status)}
                  </div>
                  <div class="grid grid-2" style="gap:6px;margin-bottom:8px;">
                    ${latest.items.map((it) => `
                      <div style="font-size:12.5px;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);">
                        <div><strong>${esc(it.label)}</strong></div>
                        <div style="font-size:11.5px;color:var(--ink-muted);">
                          สถานที่ตรวจ: ${it.venue_checked ? 'ครบแล้ว' : 'ยังไม่ครบ'} ·
                          ฝ่ายกีฬาตรวจ: ${it.sports_passed === true ? '<strong style="color:var(--brand);">ผ่าน</strong>' : it.sports_passed === false ? '<strong style="color:var(--danger);">ส่งแก้</strong>' : 'รอตรวจ'}
                        </div>
                      </div>
                    `).join('')}
                  </div>
                  ${latest.review_note ? `<div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">หมายเหตุ: ${esc(latest.review_note)}</div>` : ''}
                  ${latest.status === 'awaiting_acceptance' ? (
                    isSportsTeam
                      ? `<div class="btn-row">
                          <button class="btn btn-primary btn-sm" data-review-insp="${esc(latest.id)}" data-decision="accepted">ยืนยันตรวจรับผ่านพร้อมแข่ง</button>
                          <button class="btn btn-danger btn-sm" data-review-insp="${esc(latest.id)}" data-decision="returned">ส่งกลับให้ฝ่ายสถานที่แก้ไข</button>
                        </div>`
                      : '<div style="font-size:12px;color:var(--warn);">รอฝ่ายจัดการแข่งขันกีฬาเข้าตรวจรับพื้นที่เพื่อยืนยันความพร้อม</div>'
                  ) : ''}
                </div>
              ` : ''}
            ` : '<div class="callout callout-green" style="margin:0;">รายการอีสปอร์ตแข่งขันออนไลน์ ไม่ต้องจองพื้นที่จริง</div>'}
          </div>
        `;
      }).join('')}
    ` : `
      <div class="callout callout-info">
        <strong>หลักการส่งมอบและติดตามคืนอุปกรณ์:</strong>
        เมื่อส่งมอบ ระบบจะกันยอดรอรับไว้ (ห้ามส่งเกินยอดที่ใช้ได้) · <strong>ผู้รับปลายทางต้องกดยืนยันยอดจริงจากบัญชีของตนเองเท่านั้น</strong> รองรับการรับบางส่วนพร้อมระบุเหตุผลและแยกยอดส่วนต่างชัดเจน
      </div>

      <!-- Pending Transfers for Current User or All -->
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('box')} รายการส่งมอบอุปกรณ์ระหว่างผู้รับผิดชอบ (${eqData.transfers.length})</h2>
            <div class="panel-sub">ผู้รับปลายทางกดยืนยันรับครบ รับบางส่วนพร้อมเหตุผล หรือปฏิเสธได้ทันที</div>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-send-transfer">+ ส่งมอบอุปกรณ์</button>
        </div>

        ${eqData.transfers.length ? eqData.transfers.map((tr) => `
          <div class="item-card ${tr.status === 'pending' ? 'highlight-warn' : ''}">
            <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;">
              <div>
                <strong>${esc(tr.lot_name)}</strong> · ส่งจำนวน <strong>${tr.sent_qty} ${esc(tr.unit)}</strong>
                ${tr.received_qty !== null ? `<span class="badge badge-blue">รับจริง ${tr.received_qty} ${esc(tr.unit)}</span>` : ''}
                ${tr.discrepancy_qty > 0 ? `<span class="badge badge-red">ส่วนต่างรอตรวจ ${tr.discrepancy_qty} ${esc(tr.unit)}</span>` : ''}
              </div>
              ${statusBadge(tr.status)}
            </div>
            <div class="meta-row">
              <span>ผู้ส่ง: <strong>${esc(tr.from_name)}</strong> (${esc(tr.from_location)})</span>
              <span>→ ผู้รับ: <strong>${esc(tr.to_name)}</strong> (${esc(tr.to_location)})</span>
            </div>
            ${tr.note ? `<div style="font-size:12px;color:var(--ink-muted);margin-top:4px;">บันทึกผู้ส่ง: ${esc(tr.note)}</div>` : ''}
            ${tr.recipient_note ? `<div style="font-size:12px;color:var(--warn);margin-top:3px;">บันทึกผู้รับ: ${esc(tr.recipient_note)}</div>` : ''}
            ${tr.status === 'pending' ? (
              tr.to_user_id === user.id
                ? `<div class="btn-row" style="margin-top:10px;">
                    <button class="btn btn-primary btn-sm" data-confirm-trf="${esc(tr.id)}" data-sent="${tr.sent_qty}" data-unit="${esc(tr.unit)}">ยืนยันยอดรับจริง</button>
                  </div>`
                : `<div style="font-size:12px;color:var(--ink-soft);margin-top:6px;">รอ <strong>${esc(tr.to_name)}</strong> ยืนยันรับมอบจากบัญชีของตนเอง (ผู้ส่งไม่สามารถกดรับแทนได้)</div>`
            ) : ''}
          </div>
        `).join('') : '<div class="empty-box">ยังไม่มีรายการส่งมอบอุปกรณ์</div>'}
      </div>

      <!-- Equipment Inventory & Return Closing -->
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('box')} ทะเบียนอุปกรณ์และติดตามการคืน (เรียงของที่ยังไม่คืนขึ้นก่อน)</h2>
            <div class="panel-sub">แยกยอดรวบรวมกลับส่วนกลางออกจากยอดคืนเจ้าของ และแยกของชำรุดหรือสูญหายชัดเจน</div>
          </div>
          ${['venue_lead', 'director', 'welfare_lead', 'av_lead', 'admin_year'].includes(user.role) ? '<button class="btn btn-sm" id="btn-new-lot">+ ลงทะเบียนชุดอุปกรณ์</button>' : ''}
        </div>

        ${eqData.lots.map((l) => `
          <div class="item-card ${l.unreturned_qty > 0 ? 'highlight-warn' : ''}">
            <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;">
              <div>
                <strong>${esc(l.name)}</strong> ${l.is_borrowed ? '<span class="badge badge-warn">ยืมหน่วยงานภายนอก</span>' : '<span class="badge badge-blue">ขององค์การนักศึกษา</span>'}
              </div>
              <div class="btn-row">
                <span class="badge">ทั้งหมด ${l.total_qty} ${esc(l.unit)}</span>
                <span class="badge badge-blue">รวมส่วนกลาง ${l.collected_central_qty}</span>
                <span class="badge badge-green">คืนเจ้าของแล้ว ${l.returned_owner_qty}</span>
                ${l.damaged_lost_qty > 0 ? `<span class="badge badge-red">ชำรุด/หาย ${l.damaged_lost_qty}</span>` : ''}
                <span class="badge ${l.unreturned_qty > 0 ? 'badge-red' : 'badge-green'}">คงค้างคืน ${l.unreturned_qty}</span>
              </div>
            </div>
            <div class="meta-row">
              <span>เจ้าของ: <strong>${esc(l.owner_org)}</strong></span>
              <span>จุดรับ: ${esc(l.pickup_point)}</span>
              <span>กำหนดคืน: ${fmtDateThai(l.return_due_date)}</span>
              <span>ผู้ดูแล: ${esc(l.custodian_name || '-')}</span>
            </div>
            <div style="margin-top:8px;">
              <strong style="font-size:12px;">ผู้ถือครองปัจจุบัน:</strong>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
                ${l.holdings.map((h) => `
                  <span class="badge">
                    ${esc(h.holder_name)} (${esc(h.location)}): ถือครอง <strong>${h.qty_held}</strong>
                    (กันรอรับ ${h.qty_pending_out} · ส่งต่อได้ ${h.qty_available}${h.qty_discrepancy ? ` · <strong style="color:var(--danger);">ส่วนต่าง ${h.qty_discrepancy}</strong>` : ''})
                  </span>
                `).join('')}
              </div>
            </div>
            ${['venue_lead', 'director', 'welfare_lead', 'av_lead'].includes(user.role) ? `
              <div class="btn-row" style="margin-top:10px;">
                <button class="btn btn-sm" data-return-lot="${esc(l.id)}">บันทึกยอดรวบรวมและคืนเจ้าของ</button>
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
    `}
  `;

  container.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => setParams({ ...params, tab: b.dataset.tab }));
  });

  // Update Venue Booking
  container.querySelectorAll('[data-edit-booking]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = venueData.venues.find((x) => x.id === btn.dataset.editBooking);
      if (!v) return;
      openModal(`อัปเดตสถานะการจองสนาม: ${v.name}`, `
        <form id="form-vbook" class="form-grid">
          <div class="form-field full">
            <label class="form-label">สถานะการขอใช้พื้นที่</label>
            <select class="input" name="booking_status">
              <option value="unasked" ${v.booking_status === 'unasked' ? 'selected' : ''}>ยังไม่สอบถาม</option>
              <option value="tentative_free" ${v.booking_status === 'tentative_free' ? 'selected' : ''}>ว่างเบื้องต้น (ประสานแล้ว)</option>
              <option value="letter_drafting" ${v.booking_status === 'letter_drafting' ? 'selected' : ''}>กำลังทำหนังสือขอใช้</option>
              <option value="pending_approval" ${v.booking_status === 'pending_approval' ? 'selected' : ''}>ส่งหนังสือแล้ว / รออนุมัติ</option>
              <option value="approved" ${v.booking_status === 'approved' ? 'selected' : ''}>อนุมัติแล้ว (ใช้ประกาศตารางได้)</option>
              <option value="rejected" ${v.booking_status === 'rejected' ? 'selected' : ''}>ไม่อนุมัติหรือถูกยกเลิก</option>
            </select>
          </div>
          <div class="form-field full">
            <label class="form-label">บันทึกการประสานและช่วงเวลาเปิดใช้</label>
            <textarea class="input" name="call_note">${esc(v.call_note || '')}</textarea>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกสถานะจองสนาม</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-vbook').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost(`/api/venues/${v.id}/booking`, Object.fromEntries(new FormData(e.target).entries()));
            toast('อัปเดตสถานะจองพื้นที่เรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Venue Team Submit Inspection Checklist
  container.querySelectorAll('[data-submit-insp]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const v = venueData.venues.find((x) => x.id === btn.dataset.submitInsp);
      if (!v) return;
      try {
        await apiPost(`/api/venues/${v.id}/inspections`, {
          sport_label: 'รอบแข่งขันประจำวัน',
          submit: true,
          review_note: 'ฝ่ายสถานที่เตรียมพื้นที่ครบทุกข้อแล้ว ส่งให้ฝ่ายกีฬาเข้าตรวจรับ',
        });
        toast('ส่งตรวจสนามแล้ว สถานะจะขึ้น "รอฝ่ายกีฬาตรวจรับ" จนกว่าฝ่ายกีฬายืนยัน', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Sports Team Review Inspection
  container.querySelectorAll('[data-review-insp]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const decision = btn.dataset.decision;
      try {
        await apiPost(`/api/inspections/${btn.dataset.reviewInsp}/review`, {
          decision,
          review_note: decision === 'accepted' ? 'ฝ่ายกีฬาเดินตรวจรับครบทุกข้อ พร้อมใช้งานแข่งขัน' : 'พบจุดที่ต้องปรับปรุง ส่งคืนฝ่ายสถานที่แก้ไข',
        });
        toast(decision === 'accepted' ? 'ยืนยันตรวจรับสนามผ่านพร้อมใช้งานแล้ว' : 'ส่งกลับสนามให้ฝ่ายสถานที่แก้ไขแล้ว', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Send Equipment Transfer
  const sendBtn = container.querySelector('#btn-send-transfer');
  if (sendBtn) {
    sendBtn.addEventListener('click', () => {
      openModal('ส่งมอบอุปกรณ์ให้ผู้รับปลายทาง', `
        <form id="form-trf" class="form-grid">
          <div class="form-field full">
            <label class="form-label">เลือกชุดอุปกรณ์ที่อยู่ในความรับผิดชอบของคุณ</label>
            <select class="input" name="lot_id">
              ${eqData.lots.map((l) => `<option value="${esc(l.id)}">${esc(l.name)} (${esc(l.unit)})</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ผู้รับปลายทาง (ต้องกดยืนยันเอง)</label>
            <select class="input" name="to_user_id">
              ${staffUsers.filter((u) => u.id !== user.id).map((u) => `<option value="${esc(u.id)}">${esc(u.full_name)} (${esc(u.role_label)})</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">จำนวนที่ส่ง *</label>
            <input class="input" type="number" name="sent_qty" min="1" value="5" required />
          </div>
          <div class="form-field full">
            <label class="form-label">จุดปลายทาง *</label>
            <input class="input" name="to_location" required placeholder="เช่น เต็นท์กรรมการสนามฟุตบอล" />
          </div>
          <div class="form-field full">
            <label class="form-label">หมายเหตุ</label>
            <input class="input" name="note" placeholder="เช่น ส่งเพิ่มสำหรับรอบรองชนะเลิศ" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">สร้างรายการส่งมอบ</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-trf').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.sent_qty = Number(fd.sent_qty);
          try {
            await apiPost('/api/equipment/transfers', fd);
            toast('สร้างรายการส่งมอบและกันยอดรอรับเรียบร้อย รอผู้รับกดยืนยัน', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  // Recipient Confirm Transfer (Full / Partial / Reject)
  container.querySelectorAll('[data-confirm-trf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const trfId = btn.dataset.confirmTrf;
      const sent = Number(btn.dataset.sent);
      const unit = btn.dataset.unit;
      openModal(`ยืนยันยอดรับอุปกรณ์จริง (ส่งมา ${sent} ${unit})`, `
        <form id="form-conf-trf" class="form-grid">
          <div class="form-field">
            <label class="form-label">การดำเนินการ</label>
            <select class="input" name="action">
              <option value="receive">ยืนยันรับจริง (ครบหรือบางส่วน)</option>
              <option value="reject">ปฏิเสธรับทั้งหมด</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">จำนวนที่นับรับได้จริง (${esc(unit)})</label>
            <input class="input" type="number" name="received_qty" min="0" max="${sent}" value="${sent}" required />
          </div>
          <div class="form-field full">
            <label class="form-label">เหตุผล (บังคับระบุหากรับไม่ครบ ${sent} ${esc(unit)} หรือปฏิเสธ)</label>
            <textarea class="input" name="recipient_note" placeholder="เช่น นับหน้าเต็นท์ได้ 18 ตัว ขาดอีก 2 ตัวที่รถขนส่ง"></textarea>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">ยืนยันยอดรับมอบ</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-conf-trf').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.received_qty = Number(fd.received_qty);
          try {
            const res = await apiPost(`/api/equipment/transfers/${trfId}/confirm`, fd);
            toast(res.already_confirmed ? res.message : `ยืนยันรับจริง ${res.transfer.received_qty}/${sent} ${unit} เรียบร้อย`, 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Return / Loss / Damage Tracking Modal
  container.querySelectorAll('[data-return-lot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const l = eqData.lots.find((x) => x.id === btn.dataset.returnLot);
      if (!l) return;
      openModal(`บันทึกการรับคืนอุปกรณ์: ${l.name} (ทั้งหมด ${l.total_qty} ${l.unit})`, `
        <form id="form-ret-lot" class="form-grid">
          <div class="form-field">
            <label class="form-label">รวบรวมกลับส่วนกลางแล้ว</label>
            <input class="input" type="number" name="collected_central_qty" min="0" max="${l.total_qty}" value="${l.collected_central_qty}" />
          </div>
          <div class="form-field">
            <label class="form-label">ส่งคืนเจ้าของแล้ว (${esc(l.owner_org)})</label>
            <input class="input" type="number" name="returned_owner_qty" min="0" max="${l.total_qty}" value="${l.returned_owner_qty}" />
          </div>
          <div class="form-field">
            <label class="form-label">ชำรุดหรือสูญหาย (แยกจากยอดคืนแล้ว)</label>
            <input class="input" type="number" name="damaged_lost_qty" min="0" max="${l.total_qty}" value="${l.damaged_lost_qty}" />
          </div>
          <div class="form-field">
            <label class="form-label">ผู้รับคืนและหลักฐานใบส่งคืน</label>
            <input class="input" name="return_evidence" value="${esc(l.return_evidence || '')}" placeholder="เช่น เจ้าหน้าที่ลงนามรับคืนเรียบร้อย" />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกยอดรับคืน</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-ret-lot').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          try {
            await apiPost(`/api/equipment/lots/${l.id}/return`, fd);
            toast('อัปเดตสถานะการรับคืนอุปกรณ์เรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Register New Lot
  const newLotBtn = container.querySelector('#btn-new-lot');
  if (newLotBtn) {
    newLotBtn.addEventListener('click', () => {
      openModal('ลงทะเบียนชุดอุปกรณ์ใหม่', `
        <form id="form-new-lot" class="form-grid">
          <div class="form-field full"><label class="form-label">ชื่ออุปกรณ์ *</label><input class="input" name="name" required placeholder="เช่น โต๊ะพับหน้าขาว" /></div>
          <div class="form-field"><label class="form-label">หน่วยงานเจ้าของ</label><input class="input" name="owner_org" value="กองอาคารสถานที่" /></div>
          <div class="form-field"><label class="form-label">จำนวนทั้งหมด *</label><input class="input" type="number" name="total_qty" min="1" value="10" required /></div>
          <div class="form-field"><label class="form-label">หน่วยนับ</label><input class="input" name="unit" value="ตัว" /></div>
          <div class="form-field"><label class="form-label">กำหนดคืน</label><input class="input" type="date" name="return_due_date" value="2027-01-26" /></div>
          <div class="form-field full"><label class="form-label">จุดรับของ</label><input class="input" name="pickup_point" value="คลังอุปกรณ์กลาง" /></div>
          <div class="form-field full btn-row" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary">ลงทะเบียนอุปกรณ์</button></div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-new-lot').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.is_borrowed = true;
          try {
            await apiPost('/api/equipment/lots', fd);
            toast('ลงทะเบียนชุดอุปกรณ์เรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }
}
