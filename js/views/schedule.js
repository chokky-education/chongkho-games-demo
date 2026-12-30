import { apiGet, apiPost } from '../api.js?v=1.1.0';
import { esc, fmtDateThai, facPill, statusBadge, openModal, toast } from '../ui.js?v=1.1.0';
import { icon } from '../icons.js?v=1.1.0';

function isProtectedMatch(m) {
  return (
    m.status === 'live' ||
    m.status === 'finished' ||
    ['live_unverified', 'submitted', 'approved'].includes(m.result_status) ||
    (m.home_score !== null && m.home_score !== undefined) ||
    (m.away_score !== null && m.away_score !== undefined) ||
    Boolean(m.winner_faculty_id) ||
    Boolean(m.is_frozen)
  );
}

export async function renderSchedule(container, ctx, params = {}) {
  const { user, bootstrap, reload, setParams } = ctx;
  const filterCat = params.category_id || '';
  const canEdit = ['sports_lead', 'director'].includes(user.role);

  const [matchData, venueData] = await Promise.all([
    apiGet(`/api/matches${filterCat ? `?category_id=${encodeURIComponent(filterCat)}` : ''}`),
    user.role !== 'public' && user.role !== 'club' && user.role !== 'judge' ? apiGet('/api/venues') : Promise.resolve({ venues: [] }),
  ]);

  const matches = matchData.matches;
  const venues = venueData.venues || [];
  const conflictCount = matches.filter((m) => m.conflicts && m.conflicts.length > 0).length;

  container.innerHTML = `
    <div class="callout callout-info">
      <strong>เงื่อนไขจัดตารางแข่งขัน:</strong>
      วันจันทร์–ศุกร์เริ่มตั้งแต่ 17:00 น. · ฟุตบอลชายรอบชิงจัดในวันสุดท้าย (${fmtDateThai(bootstrap.edition.final_day)}) ·
      <strong>กฎพื้นที่ร่วมโรงยิม:</strong> จัดได้ครั้งละ 1 ชนิดกีฬาระหว่างวอลเลย์บอล แบดมินตัน และเทเบิลเทนนิส (แบดมินตันและเทเบิลเทนนิสพร้อมกันได้สูงสุด 4 คอร์ต) ·
      ระบบตรวจนักกีฬาลงแข่งชนเวลาข้ามกีฬาให้อัตโนมัติ
    </div>

    ${conflictCount ? `
      <div class="callout callout-danger">
        <strong>ตรวจพบคู่แข่งขันที่มีเวลาชนกัน (${conflictCount} คู่):</strong> กรุณาปรับเวลาหรือใช้ระบบเสนอช่วงเวลาว่างก่อนประกาศ
      </div>
    ` : ''}

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">${icon('calendar')} ตารางแข่งขัน สายการแข่งขัน และตรวจเวลาชน</h2>
          <div class="panel-sub">แยกฉบับร่างออกจากฉบับประกาศ · รองรับการจัดสายแพ้คัดออก 4–8 คณะ (มาตรฐาน 7 คณะได้ผ่านรอบแรก 1 คณะ รวม 7 คู่)</div>
        </div>
        ${canEdit ? `
          <div class="btn-row">
            <button class="btn btn-primary btn-sm" id="btn-manual-draw">บันทึกผลจับสลากสร้างสาย</button>
            <button class="btn btn-sm" id="btn-add-match">+ เพิ่มคู่แข่งขัน</button>
          </div>
        ` : ''}
      </div>

      <div class="filter-bar">
        <select class="input" id="sch-cat">
          <option value="">ทุกประเภทกีฬา (21 ประเภท)</option>
          ${bootstrap.categories.map((c) => `<option value="${esc(c.id)}" ${filterCat === c.id ? 'selected' : ''}>${esc(c.full_name)} ${c.draw_confirmed ? '(จัดสายแล้ว)' : ''}</option>`).join('')}
        </select>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>รหัสคู่และรอบ</th>
              <th>ประเภทกีฬา</th>
              <th>คู่แข่งขัน (คณะและสี)</th>
              <th>วัน เวลา และสนาม</th>
              <th>สถานะและผลตรวจเวลาชน</th>
              ${canEdit ? '<th>ปรับตาราง</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${matches.length ? matches.map((m) => `
              <tr>
                <td><strong>${esc(m.match_code)}</strong><div style="font-size:11.5px;color:var(--ink-soft);">${esc(m.round_name)}</div></td>
                <td>${esc(m.category_name)}</td>
                <td>
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    ${facPill(m.home_short, m.home_color_name, m.home_color_hex)}
                    <span style="font-size:11.5px;color:var(--ink-soft);">พบ</span>
                    ${facPill(m.away_short, m.away_color_name, m.away_color_hex)}
                  </div>
                  ${m.reschedule_note ? `<div style="font-size:11px;color:var(--warn);margin-top:3px;">ประวัติเลื่อน: ${esc(m.reschedule_note)}</div>` : ''}
                </td>
                <td>
                  <strong>${fmtDateThai(m.match_date)}</strong> · ${esc(m.start_time || '-')}–${esc(m.end_time || '-')} น.
                  <div style="font-size:11.5px;color:var(--ink-muted);">${esc(m.venue_name || '-')} (คอร์ต/สนามย่อย ${m.court_no || 1})</div>
                </td>
                <td>
                  ${statusBadge(m.schedule_status)}
                  ${m.checkin_window?.needs_recheck ? '<div style="color:var(--warn);font-size:11.5px;margin-top:3px;">• ช่วงเช็กอินเฉพาะแมตช์รอตรวจซ้ำหลังเลื่อนแข่ง</div>' : ''}
                  ${m.conflicts && m.conflicts.length ? m.conflicts.map((cf) => `<div style="color:var(--danger);font-size:11.5px;margin-top:3px;">• ${esc(cf.message)}</div>`).join('') : '<div style="color:var(--brand);font-size:11.5px;margin-top:3px;">ไม่พบเวลาชน</div>'}
                  ${m.warnings && m.warnings.length ? m.warnings.map((w) => `<div style="color:var(--warn);font-size:11.5px;margin-top:2px;">• ${esc(w.message)}</div>`).join('') : ''}
                </td>
                ${canEdit ? `
                  <td>
                    <button class="btn btn-sm" data-edit-sch="${esc(m.id)}">จัดเวลาและประกาศ</button>
                  </td>
                ` : ''}
              </tr>
            `).join('') : '<tr><td colspan="6">ยังไม่มีคู่แข่งในประเภทนี้ — กด "บันทึกผลจับสลากสร้างสาย" เพื่อสร้างสายแข่งจากผลจับสลากจริง</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#sch-cat').addEventListener('change', (e) => {
    setParams({ ...params, category_id: e.target.value }, { replace: true });
  });

  // Manual Draw Modal (Physical lot order + bye selection + overwrite guard)
  const drawBtn = container.querySelector('#btn-manual-draw');
  if (drawBtn) {
    drawBtn.addEventListener('click', async () => {
      let allMatches = matches;
      if (filterCat) {
        try {
          const allData = await apiGet('/api/matches');
          allMatches = allData.matches || [];
        } catch {
          allMatches = matches;
        }
      }

      const defaultCatId = filterCat || 'cat-bb-m';
      const faculties = bootstrap.faculties || [];
      const facById = new Map(faculties.map((f) => [f.id, f]));
      const slotCount = faculties.length;

      openModal('บันทึกผลจับสลากจริงและสร้างสายแข่งขัน', `
        <form id="form-draw" class="form-grid">
          <div class="form-field full">
            <div class="callout callout-info" style="margin-bottom:0;font-size:12.5px;">
              <strong>เงื่อนไขการจัดสาย:</strong>
              รองรับ 4–8 คณะ (จากคณะทั้งหมด ${slotCount} คณะ) โดยจัดคู่รอบแรกตามลำดับสลากที่จับได้จริง
              · 4 คณะเริ่มรอบรองชนะเลิศทันที (4 คู่ ไม่มีทีมผ่านรอบแรก)
              · 5 คณะผ่านรอบแรก 3 ทีม (5 คู่) · 6 คณะผ่านรอบแรก 2 ทีม (6 คู่) · 7 คณะผ่านรอบแรก 1 ทีม (7 คู่)
              · ห้ามเขียนทับประเภทที่มีคู่แข่งกำลังแข่ง จบแล้ว หรือรับรองผลแล้ว
            </div>
          </div>

          <div class="form-field full">
            <label class="form-label">เลือกประเภทกีฬา</label>
            <select class="input" name="category_id" id="draw-cat">
              ${bootstrap.categories.map((c) => `<option value="${esc(c.id)}" ${c.id === defaultCatId ? 'selected' : ''}>${esc(c.full_name)} ${c.draw_confirmed ? '(มีสายเดิมแล้ว)' : ''}</option>`).join('')}
            </select>
          </div>

          <div id="draw-overwrite-box" class="form-field full"></div>

          <div class="form-field full">
            <label class="form-label">ลำดับสลากที่จับได้จริง (ค่าเริ่มต้นครบทั้ง 7 คณะ สามารถเว้นว่างได้หากไม่เข้าร่วม ต้องเลือกไม่ซ้ำอย่างน้อย 4 คณะ)</label>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--surface-subtle);">
              ${Array.from({ length: slotCount }, (_, idx) => {
                const defFac = faculties[idx];
                return `
                  <div class="form-field">
                    <label class="form-label" style="font-size:12px;">สลากลำดับที่ ${idx + 1}</label>
                    <select class="input" name="draw_slot_${idx + 1}" data-draw-slot="${idx + 1}">
                      <option value="">— ไม่เข้าร่วม / เว้นว่าง —</option>
                      ${faculties.map((f) => `<option value="${esc(f.id)}" ${defFac && defFac.id === f.id ? 'selected' : ''}>${esc(f.short_name)} (สี${esc(f.color_name)})</option>`).join('')}
                    </select>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="form-field">
            <label class="form-label">คณะที่จับได้ผ่านรอบแรก (เลือกจากคณะที่เข้าร่วม)</label>
            <select class="input" name="bye_faculty_id" id="draw-bye"></select>
          </div>

          <div class="form-field">
            <label class="form-label">วันเริ่มรอบแรก</label>
            <input class="input" type="date" name="base_date" value="2027-01-21" required />
          </div>

          <div id="draw-preview-box" class="form-field full"></div>

          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" id="btn-draw-submit">ยืนยันผลจับสลากและสร้างสาย</button>
          </div>
        </form>
      `, (body, close) => {
        const form = body.querySelector('#form-draw');
        const catSel = body.querySelector('#draw-cat');
        const byeSel = body.querySelector('#draw-bye');
        const slotSels = Array.from(body.querySelectorAll('[data-draw-slot]'));
        const overwriteBox = body.querySelector('#draw-overwrite-box');
        const previewBox = body.querySelector('#draw-preview-box');
        const submitBtn = body.querySelector('#btn-draw-submit');

        let currentOverwriteState = { hasExisting: false, hasProtected: false, count: 0 };

        const facName = (id) => {
          const f = facById.get(id);
          return f ? `${f.short_name} (สี${f.color_name})` : id;
        };

        const getOrderedSelection = () => {
          const ordered = slotSels.map((s) => s.value.trim()).filter(Boolean);
          const seen = new Set();
          const duplicates = [];
          for (const id of ordered) {
            if (seen.has(id) && !duplicates.includes(id)) duplicates.push(id);
            seen.add(id);
          }
          return { ordered, unique: Array.from(seen), duplicates };
        };

        const updateOverwriteGuard = () => {
          const catId = catSel.value;
          const existing = allMatches.filter((m) => m.category_id === catId);
          const hasProtected = existing.some(isProtectedMatch);
          currentOverwriteState = { hasExisting: existing.length > 0, hasProtected, count: existing.length };

          if (hasProtected) {
            overwriteBox.innerHTML = `
              <div class="callout callout-danger" style="margin-bottom:0;">
                <strong>ไม่สามารถจัดสายใหม่ทับได้:</strong>
                ประเภทนี้มีคู่แข่งที่กำลังแข่ง แข่งจบ พักผล หรือรับรองผลแล้ว กรุณาเลือกประเภทกีฬาอื่น
              </div>
            `;
          } else if (existing.length > 0) {
            overwriteBox.innerHTML = `
              <div class="callout callout-warn" style="margin-bottom:0;">
                <strong>พบสายแข่งขันเดิมอยู่แล้ว (${existing.length} คู่):</strong>
                การยืนยันผลจับสลากใหม่จะลบสายเดิมของประเภทนี้ทั้งหมด
                <label style="display:flex;align-items:center;gap:8px;margin-top:8px;font-weight:600;cursor:pointer;">
                  <input type="checkbox" id="draw-confirm-overwrite" name="confirm_overwrite" />
                  <span>ยืนยันการเขียนทับสายแข่งขันเดิมของประเภทนี้</span>
                </label>
              </div>
            `;
          } else {
            overwriteBox.innerHTML = '';
          }
        };

        const updateByeAndPreview = () => {
          const { ordered, unique, duplicates } = getOrderedSelection();
          const prevBye = byeSel.value;

          if (duplicates.length > 0) {
            byeSel.innerHTML = '<option value="">— กรุณาแก้ไขคณะที่ซ้ำก่อน —</option>';
            byeSel.disabled = true;
            previewBox.innerHTML = `
              <div class="callout callout-danger" style="margin-bottom:0;">
                <strong>พบคณะซ้ำในลำดับสลาก:</strong> ${duplicates.map((id) => esc(facName(id))).join(', ')} — กรุณาเลือกแต่ละคณะเพียง 1 ลำดับ
              </div>
            `;
            submitBtn.disabled = currentOverwriteState.hasProtected;
            return;
          }

          if (ordered.length < 4) {
            byeSel.innerHTML = '<option value="">— เลือกอย่างน้อย 4 คณะก่อน —</option>';
            byeSel.disabled = true;
            previewBox.innerHTML = `
              <div class="callout callout-warn" style="margin-bottom:0;">
                เลือกเข้าร่วมแล้ว <strong>${ordered.length} คณะ</strong> — ระบบรองรับการจัดสายตั้งแต่ 4 ถึง 8 คณะ กรุณาเลือกเพิ่มให้ครบอย่างน้อย 4 คณะ
              </div>
            `;
            submitBtn.disabled = currentOverwriteState.hasProtected;
            return;
          }

          if (ordered.length === 4) {
            byeSel.innerHTML = '<option value="">— 4 คณะเริ่มรอบรองชนะเลิศทันที (ไม่มีทีมผ่านรอบแรก) —</option>';
            byeSel.disabled = true;
          } else {
            const targetBye = unique.includes(prevBye) ? prevBye : ordered[ordered.length - 1];
            byeSel.innerHTML = ordered.map((fid) => `
              <option value="${esc(fid)}" ${fid === targetBye ? 'selected' : ''}>${esc(facName(fid))}</option>
            `).join('');
            byeSel.disabled = false;
          }

          const n = ordered.length;
          const primaryBye = n >= 5 ? byeSel.value : null;
          const playing = primaryBye ? ordered.filter((id) => id !== primaryBye) : ordered;
          let summary = '';
          if (n === 4) {
            summary = `รอบรองฯ 1: ${esc(facName(ordered[0]))} พบ ${esc(facName(ordered[1]))} · รอบรองฯ 2: ${esc(facName(ordered[2]))} พบ ${esc(facName(ordered[3]))} · ชิงที่ 3 และชิงชนะเลิศ (รวม 4 คู่)`;
          } else if (n === 5) {
            summary = `รอบแรก: ${esc(facName(playing[0]))} พบ ${esc(facName(playing[1]))} · ผ่านรอบแรก: ${esc(facName(primaryBye))}, ${esc(facName(playing[2]))}, ${esc(facName(playing[3]))} (รวม 5 คู่)`;
          } else if (n === 6) {
            summary = `รอบแรก 1: ${esc(facName(playing[0]))} พบ ${esc(facName(playing[1]))} · รอบแรก 2: ${esc(facName(playing[2]))} พบ ${esc(facName(playing[3]))} · ผ่านรอบแรก: ${esc(facName(primaryBye))}, ${esc(facName(playing[4]))} (รวม 6 คู่)`;
          } else {
            summary = `รอบแรก 1: ${esc(facName(playing[0]))} พบ ${esc(facName(playing[1]))} · รอบแรก 2: ${esc(facName(playing[2]))} พบ ${esc(facName(playing[3]))} · รอบแรก 3: ${esc(facName(playing[4]))} พบ ${esc(facName(playing[5]))} · ผ่านรอบแรก: ${esc(facName(primaryBye))} (รวม 7 คู่)`;
          }

          previewBox.innerHTML = `
            <div class="callout callout-green" style="margin-bottom:0;font-size:12.5px;">
              <strong>ตัวอย่างสายจากลำดับสลาก (${n} คณะ):</strong> ${summary}
            </div>
          `;
          submitBtn.disabled = currentOverwriteState.hasProtected;
        };

        catSel.addEventListener('change', () => {
          updateOverwriteGuard();
          updateByeAndPreview();
        });
        slotSels.forEach((s) => s.addEventListener('change', updateByeAndPreview));
        byeSel.addEventListener('change', updateByeAndPreview);

        updateOverwriteGuard();
        updateByeAndPreview();

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (currentOverwriteState.hasProtected) {
            toast('ประเภทนี้มีคู่แข่งที่กำลังแข่งหรือรับรองผลแล้ว ไม่สามารถเขียนทับได้', 'error');
            return;
          }
          if (currentOverwriteState.hasExisting) {
            const confirmBox = body.querySelector('#draw-confirm-overwrite');
            if (!confirmBox || !confirmBox.checked) {
              toast('กรุณาติ๊กยืนยันการเขียนทับสายแข่งขันเดิมก่อนบันทึก', 'error');
              if (confirmBox) confirmBox.focus();
              return;
            }
          }

          const { ordered, duplicates } = getOrderedSelection();
          if (duplicates.length > 0) {
            toast('พบคณะซ้ำในลำดับสลาก กรุณาตรวจสอบให้แต่ละคณะมีเพียง 1 ลำดับ', 'error');
            return;
          }
          if (ordered.length < 4 || ordered.length > 8) {
            toast('รองรับการจัดสายตั้งแต่ 4 ถึง 8 คณะ กรุณาเลือกคณะที่เข้าร่วมให้ครบ', 'error');
            return;
          }

          const category_id = catSel.value;
          const bye_faculty_id = ordered.length >= 5 ? byeSel.value : null;
          const base_date = body.querySelector('[name=base_date]').value;

          try {
            const res = await apiPost(`/api/categories/${category_id}/draw`, {
              faculty_ids: ordered,
              bye_faculty_id,
              base_date,
            });
            toast(`บันทึกผลจับสลากและสร้างสายเรียบร้อย รวม ${res.match_count} คู่แข่งขัน`, 'success');
            close();
            await setParams({ category_id }, { replace: true, rerender: false });
            await reload();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    });
  }

  // Add Ad-hoc Match & Conflict Check
  const addMatchBtn = container.querySelector('#btn-add-match');
  if (addMatchBtn) {
    addMatchBtn.addEventListener('click', () => {
      openModal('เพิ่มคู่แข่งขันและตรวจเวลาชน', `
        <form id="form-add-match" class="form-grid">
          <div class="form-field full">
            <label class="form-label">ประเภทกีฬา</label>
            <select class="input" name="category_id">
              ${bootstrap.categories.map((c) => `<option value="${esc(c.id)}" ${c.id === (filterCat || 'cat-vb-w') ? 'selected' : ''}>${esc(c.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ทีมเหย้า</label>
            <select class="input" name="home_faculty_id">
              ${bootstrap.faculties.map((f) => `<option value="${esc(f.id)}">${esc(f.short_name)} (${esc(f.color_name)})</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">ทีมเยือน</label>
            <select class="input" name="away_faculty_id">
              ${bootstrap.faculties.map((f, i) => `<option value="${esc(f.id)}" ${i === 1 ? 'selected' : ''}>${esc(f.short_name)} (${esc(f.color_name)})</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">สนาม</label>
            <select class="input" name="venue_id">
              ${venues.map((v) => `<option value="${esc(v.id)}" ${v.id === 'ven-indoor' ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">คอร์ต/สนามย่อย</label>
            <input class="input" type="number" name="court_no" value="1" min="1" max="8" />
          </div>
          <div class="form-field">
            <label class="form-label">วันที่แข่ง</label>
            <input class="input" type="date" name="match_date" value="2027-01-21" />
          </div>
          <div class="form-field">
            <label class="form-label">เวลาเริ่ม (24 ชม.)</label>
            <input class="input" type="time" name="start_time" value="17:00" />
          </div>
          <div class="form-field">
            <label class="form-label">เวลาจบ</label>
            <input class="input" type="time" name="end_time" value="17:45" />
          </div>
          <div class="form-field" style="justify-content:flex-end;">
            <label style="display:flex;align-items:center;gap:6px;margin-top:20px;">
              <input type="checkbox" name="publish" checked /> ประกาศขึ้นตารางทันที
            </label>
          </div>
          <div id="conflict-box" class="form-field full"></div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn" id="btn-probe-conflict">ตรวจเวลาชนและหาเวลาว่าง</button>
            <button type="submit" class="btn btn-primary">บันทึกคู่แข่งขัน</button>
          </div>
        </form>
      `, (body, close) => {
        const form = body.querySelector('#form-add-match');
        const box = body.querySelector('#conflict-box');
        const getPayload = () => {
          const fd = Object.fromEntries(new FormData(form).entries());
          fd.court_no = Number(fd.court_no || 1);
          fd.publish = form.querySelector('[name=publish]').checked;
          return fd;
        };
        const renderCheck = (res) => {
          let html = '';
          if (res.conflicts && res.conflicts.length) {
            html += `<div class="callout callout-danger"><strong>พบเวลาชน (${res.conflicts.length} ข้อ) — ห้ามประกาศ:</strong>${res.conflicts.map((c) => `<div>• ${esc(c.message)}</div>`).join('')}</div>`;
          } else {
            html += `<div class="callout callout-green"><strong>ไม่พบเวลาชน</strong> พร้อมประกาศลงตาราง</div>`;
          }
          if (res.proposed_slot) {
            html += `<div class="callout callout-info" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <span><strong>ช่วงเวลาว่างที่ระบบเสนอ:</strong> ${fmtDateThai(res.proposed_slot.match_date)} เวลา ${res.proposed_slot.start_time}–${res.proposed_slot.end_time} น. (คอร์ต ${res.proposed_slot.court_no})</span>
              <button type="button" class="btn btn-primary btn-sm" id="btn-apply-proposal">ใช้เวลานี้</button>
            </div>`;
          }
          box.innerHTML = html;
          const applyBtn = box.querySelector('#btn-apply-proposal');
          if (applyBtn && res.proposed_slot) {
            applyBtn.addEventListener('click', () => {
              form.querySelector('[name=match_date]').value = res.proposed_slot.match_date;
              form.querySelector('[name=start_time]').value = res.proposed_slot.start_time;
              form.querySelector('[name=end_time]').value = res.proposed_slot.end_time;
              form.querySelector('[name=court_no]').value = res.proposed_slot.court_no;
              box.innerHTML = '<div class="callout callout-green">นำช่วงเวลาที่เสนอมาใส่ในฟอร์มแล้ว กดบันทึกคู่แข่งขันได้เลย</div>';
            });
          }
        };

        body.querySelector('#btn-probe-conflict').addEventListener('click', async () => {
          try {
            const res = await apiPost('/api/matches/check-conflicts', getPayload());
            renderCheck(res);
          } catch (err) { toast(err.message, 'error'); }
        });

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost('/api/matches', getPayload());
            toast('บันทึกคู่แข่งขันเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) {
            toast(err.message, 'error');
            if (err.details) renderCheck(err.details);
          }
        });
      });
    });
  }

  // Edit / Reschedule Existing Match Modal
  container.querySelectorAll('[data-edit-sch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = matches.find((x) => x.id === btn.dataset.editSch);
      if (!m) return;
      openModal(`จัดเวลาหรือเลื่อนคู่แข่ง: ${m.match_code} (${m.category_name})`, `
        <form id="form-edit-sch" class="form-grid">
          <div class="form-field">
            <label class="form-label">วันที่แข่ง</label>
            <input class="input" type="date" name="match_date" value="${esc(m.match_date || '2027-01-21')}" />
          </div>
          <div class="form-field">
            <label class="form-label">สนาม</label>
            <select class="input" name="venue_id">
              ${venues.map((v) => `<option value="${esc(v.id)}" ${v.id === m.venue_id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">เวลาเริ่ม</label>
            <input class="input" type="time" name="start_time" value="${esc(m.start_time || '17:00')}" />
          </div>
          <div class="form-field">
            <label class="form-label">เวลาจบ</label>
            <input class="input" type="time" name="end_time" value="${esc(m.end_time || '18:00')}" />
          </div>
          <div class="form-field">
            <label class="form-label">คอร์ต/สนามย่อย</label>
            <input class="input" type="number" name="court_no" value="${m.court_no || 1}" min="1" max="8" />
          </div>
          <div class="form-field">
            <label class="form-label">สถานะตาราง</label>
            <select class="input" name="schedule_status">
              <option value="draft" ${m.schedule_status === 'draft' ? 'selected' : ''}>ฉบับร่าง (ไม่แสดงหน้าผู้ชม)</option>
              <option value="published" ${m.schedule_status === 'published' ? 'selected' : ''}>ฉบับประกาศ (แสดงหน้าผู้ชม)</option>
            </select>
          </div>
          <div class="form-field full">
            <label class="form-label">เหตุผลการปรับเวลา (เก็บประวัติและแจ้งฝ่ายประชาสัมพันธ์)</label>
            <input class="input" name="reason" placeholder="เช่น หลีกเลี่ยงเวลาชนกับนักกีฬาที่ลงแข่ง 2 กีฬา" />
          </div>
          <div id="edit-conflict-box" class="form-field full"></div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกและตรวจเวลาชน</button>
          </div>
        </form>
      `, (body, close) => {
        const form = body.querySelector('#form-edit-sch');
        const box = body.querySelector('#edit-conflict-box');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(form).entries());
          try {
            await apiPost(`/api/matches/${m.id}/schedule`, fd);
            toast('อัปเดตตารางแข่งขันเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) {
            toast(err.message, 'error');
            if (err.details) {
              const prop = err.details.proposed_slot;
              box.innerHTML = `
                <div class="callout callout-danger"><strong>ห้ามประกาศเนื่องจากพบเวลาชน:</strong>${(err.details.conflicts || []).map((c) => `<div>• ${esc(c.message)}</div>`).join('')}</div>
                ${prop ? `<div class="callout callout-info" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span><strong>เวลาว่างที่เสนอ:</strong> ${fmtDateThai(prop.match_date)} ${prop.start_time}–${prop.end_time} น. (คอร์ต ${prop.court_no})</span>
                  <button type="button" class="btn btn-primary btn-sm" id="btn-use-prop2">ใช้เวลานี้</button>
                </div>` : ''}
              `;
              const useBtn = box.querySelector('#btn-use-prop2');
              if (useBtn && prop) {
                useBtn.addEventListener('click', () => {
                  form.querySelector('[name=match_date]').value = prop.match_date;
                  form.querySelector('[name=start_time]').value = prop.start_time;
                  form.querySelector('[name=end_time]').value = prop.end_time;
                  form.querySelector('[name=court_no]').value = prop.court_no;
                });
              }
            }
          }
        });
      });
    });
  });
}
