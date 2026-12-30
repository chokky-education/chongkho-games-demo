import { apiGet, apiPost } from '../api.js?v=1.1.0';
import { esc, fmtDateThai, facPill, statusBadge, openModal, toast } from '../ui.js?v=1.1.0';
import { icon } from '../icons.js?v=1.1.0';
import { renderCheckinStation } from './checkin_station.js?v=1.1.0';

export async function renderMatches(container, ctx, params = {}) {
  const { user, bootstrap, reload, setParams } = ctx;
  const canSeeProtests = ['president', 'director', 'sports_lead', 'field_staff', 'club', 'admin_year'].includes(user.role);
  const canSeeCheckin = ['field_staff', 'sports_lead', 'club', 'director', 'president', 'admin_year'].includes(user.role);
  const canOpenStation = m => canSeeCheckin && m.status !== 'finished'
    && (user.role !== 'club' || [m.home_faculty_id, m.away_faculty_id].includes(user.faculty_id))
    && (user.role !== 'field_staff' || !user.venue_scope || user.venue_scope === m.venue_id);
  const requestedTab = params.tab || (user.role === 'judge' ? 'contests' : 'matches');
  const activeTab = requestedTab === 'protests' && !canSeeProtests
    ? (user.role === 'judge' ? 'contests' : 'matches')
    : requestedTab === 'checkin' && !canSeeCheckin
      ? (user.role === 'judge' ? 'contests' : 'matches')
      : requestedTab;

  const [matchData, standData, contestData, protestData] = await Promise.all([
    apiGet('/api/matches'),
    apiGet('/api/standings'),
    apiGet('/api/contests'),
    canSeeProtests ? apiGet('/api/protests') : Promise.resolve({ protests: [] }),
  ]);

  const matches = matchData.matches;
  const protests = protestData.protests || [];
  const contests = contestData.contests || [];

  const isFieldOrSports = ['field_staff', 'sports_lead'].includes(user.role);
  const isSportsLead = user.role === 'sports_lead';
  const isPresident = user.role === 'president';
  const canKeyContest = ['judge', 'ceremony_lead', 'sports_lead', 'director'].includes(user.role);
  const canApproveContest = ['ceremony_lead', 'director', 'president'].includes(user.role);

  container.innerHTML = `
    <div class="tabs">
      <button class="tab-btn ${activeTab === 'matches' ? 'active' : ''}" data-tab="matches">ผลแข่ง สกอร์สด และรับรองผล (${matches.length})</button>
      ${canSeeCheckin ? `<button class="tab-btn ${activeTab === 'checkin' ? 'active' : ''}" data-tab="checkin">${user.role === 'club' ? 'ติดตามเช็กอิน & จัดตัวจริง/สำรอง' : 'จุดรายงานตัว QR & เวลาเช็กอิน'}</button>` : ''}
      ${canSeeProtests ? `<button class="tab-btn ${activeTab === 'protests' ? 'active' : ''}" data-tab="protests">ข้อประท้วงและพักผล (${protests.length})</button>` : ''}
      <button class="tab-btn ${activeTab === 'medals' ? 'active' : ''}" data-tab="medals">เหรียญรางวัลและถ้วยรวม</button>
      <button class="tab-btn ${activeTab === 'contests' ? 'active' : ''}" data-tab="contests">ประกวดเชียร์และพาเหรด</button>
    </div>

    ${activeTab === 'checkin' && canSeeCheckin ? `<div id="matches-checkin-host"></div>` : activeTab === 'matches' ? `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('trophy')} เช็กอินสนาม คะแนนสด และรับรองผลทางการ</h2>
            <div class="panel-sub">คะแนนระหว่างแข่งจะติดป้าย "ยังไม่รับรอง" · เฉพาะหัวหน้าฝ่ายกีฬาที่รับรองผลและเลื่อนสายได้ · หากติดประท้วงพักผลระบบจะล็อกไว้</div>
          </div>
          ${canSeeProtests ? '<button class="btn btn-warn btn-sm" id="btn-file-protest">+ รับเรื่องประท้วง</button>' : ''}
        </div>

        ${matches.map((m) => `
          <div class="item-card ${m.is_frozen ? 'highlight-urgent' : m.status === 'live' ? 'highlight-live' : ''}">
            <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;">
              <div>
                <strong>${esc(m.match_code)}</strong> · ${esc(m.category_name)} (${esc(m.round_name)})
                ${m.result_version ? `<span class="badge">รุ่น ${m.result_version}</span>` : ''}
                ${m.is_frozen ? '<span class="badge badge-red">พักการรับรองผล (ติดประท้วง)</span>' : ''}
              </div>
              <div class="btn-row">
                ${statusBadge(m.status)}
                ${statusBadge(m.result_status)}
              </div>
            </div>

            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0;">
              ${facPill(m.home_short, m.home_color_name, m.home_color_hex)}
              <strong style="font-size:18px;padding:0 6px;">${m.home_score ?? '-'} : ${m.away_score ?? '-'}</strong>
              ${facPill(m.away_short, m.away_color_name, m.away_color_hex)}
              <span style="font-size:12px;color:var(--ink-muted);">(${esc(m.score_unit)})</span>
            </div>

            ${m.freeze_reason ? `<div class="callout callout-danger" style="padding:7px 10px;margin:6px 0;font-size:12.5px;">${esc(m.freeze_reason)}</div>` : ''}
            ${m.live_events && m.live_events.length ? `<div style="font-size:12px;color:var(--ink-muted);margin-bottom:6px;">เหตุการณ์ล่าสุด: ${m.live_events.slice(-2).map((ev) => `${ev.minute ? `น.${esc(ev.minute)} ` : ''}${esc(ev.text)}`).join(' · ')}</div>` : ''}

            <div class="meta-row" style="justify-content:space-between;align-items:center;">
              <div style="display:flex;gap:12px;flex-wrap:wrap;">
                <span>${fmtDateThai(m.match_date)} ${esc(m.start_time || '')} น.</span>
                <span>${esc(m.venue_name || '-')}</span>
                <span>เช็กอิน: ${m.individual_checkin_count > 0 ? `<strong style="color:var(--brand);">รายงานตัวแล้ว ${m.individual_checkin_count} คน</strong>` : m.checkin?.checked_in ? `<strong style="color:var(--brand);">เรียบร้อย (รายชื่อรุ่น ${m.checkin.home_roster_version || 1}/${m.checkin.away_roster_version || 1})</strong>` : 'ยังไม่เช็กอิน'}</span>
                ${m.checkin_window ? `<span>ช่วงเช็กอิน: ${m.checkin_window.is_open ? '<strong style="color:var(--brand);">เปิดอยู่</strong>' : esc(m.checkin_window.status_label || '-')}</span>` : ''}
                ${m.home_roster_version ? `<span>รุ่นรายชื่อล่าสุด: ${m.home_roster_version} / ${m.away_roster_version || '-'}</span>` : ''}
              </div>
              <div class="btn-row">
                ${canOpenStation(m) && m.home_faculty_id && m.away_faculty_id && m.result_status !== 'approved' ? `
                  <button class="btn btn-sm" data-open-checkin="${esc(m.id)}">${user.role === 'club' ? 'จัดตัวจริง/ติดตามเช็กอิน' : 'จุดรายงานตัว QR'}</button>
                ` : ''}
                ${isFieldOrSports && m.home_faculty_id && m.away_faculty_id && m.result_status !== 'approved' ? `
                  <button class="btn btn-sm" data-score="${esc(m.id)}" data-mode="live">อัปเดตสกอร์สด</button>
                  <button class="btn btn-primary btn-sm" data-score="${esc(m.id)}" data-mode="submit_final">ส่งผลจบเกม</button>
                ` : ''}
                ${isSportsLead && (m.result_status === 'submitted' || m.result_status === 'approved') ? `
                  <button class="btn btn-primary btn-sm" data-approve="${esc(m.id)}" ${m.is_frozen ? 'disabled title="พักผลตามข้อประท้วง"' : ''}>${m.result_status === 'approved' ? 'แก้ไขผลทางการ' : 'รับรองผลทางการ'}</button>
                  ${m.result_status === 'submitted' ? `<button class="btn btn-danger btn-sm" data-return-res="${esc(m.id)}">ส่งคืนผล</button>` : ''}
                ` : ''}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    ` : activeTab === 'protests' ? `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('shield')} การรับเรื่องประท้วงและพิจารณาชี้ขาด</h2>
            <div class="panel-sub">เรื่องทั่วไปพิจารณาโดยฝ่ายกีฬา · เรื่องร้ายแรงส่งให้นายกองค์การนักศึกษาชี้ขาดโดยจำกัดสิทธิ์ผู้ดูและผู้ตัดสิน</div>
          </div>
          <button class="btn btn-danger btn-sm" id="btn-file-protest-2">+ ยื่นหรือรับเรื่องประท้วง</button>
        </div>

        ${protests.length ? protests.map((p) => `
          <div class="item-card ${p.severity === 'severe' ? 'highlight-urgent' : 'highlight-warn'}">
            <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;">
              <div>
                <strong>${esc(p.category_label)}</strong>
                ${p.severity === 'severe' ? '<span class="badge badge-red">ร้ายแรง · นายกองค์การนักศึกษาชี้ขาด</span>' : '<span class="badge badge-warn">เรื่องทั่วไป · ฝ่ายกีฬา</span>'}
                ${p.is_holding_result ? '<span class="badge badge-red">กำลังพักการรับรองผล</span>' : ''}
              </div>
              ${statusBadge(p.status)}
            </div>
            <p style="margin:6px 0;font-size:13px;">${esc(p.description)}</p>
            <div class="meta-row">
              <span>ผู้ยื่น: ${esc(p.filed_by_name)}</span>
              <span>ผู้รับเรื่อง: ${esc(p.received_by_name)}</span>
              <span>หลักฐาน: ${esc(p.evidence_note || '-')}</span>
            </div>
            ${p.ruling_note ? `<div class="callout callout-green" style="margin:8px 0 0;padding:8px 10px;font-size:12.5px;"><strong>คำตัดสิน (${esc(p.decided_by_name || '')}):</strong> ${esc(p.ruling_note)}</div>` : ''}
            ${p.status === 'under_review' && ((p.severity === 'severe' && isPresident) || (p.severity === 'normal' && (isSportsLead || isPresident))) ? `
              <div class="btn-row" style="margin-top:10px;">
                <button class="btn btn-primary btn-sm" data-rule-protest="${esc(p.id)}">พิจารณาชี้ขาดคำร้องนี้</button>
              </div>
            ` : p.status === 'under_review' && p.severity === 'severe' ? `<div style="margin-top:6px;font-size:12px;color:var(--danger);">คำร้องระดับร้ายแรงรอการพิจารณาชี้ขาดจากนายกองค์การนักศึกษา</div>` : ''}
          </div>
        `).join('') : '<div class="empty-box">ยังไม่มีคำร้องประท้วงในสิทธิ์ที่คุณมองเห็น</div>'}
      </div>
    ` : activeTab === 'medals' ? `
      <div class="callout callout-warn">
        <strong>ข้อจำกัดข้อมูลตัวอย่างด้านคะแนน:</strong>
        ตัวเลขคะแนนสะสมถ้วยรวมที่แสดงใช้สูตรตัวอย่าง (ทอง ${standData.gold_points} / เงิน ${standData.silver_points} / ทองแดง ${standData.bronze_points}) เพื่อสาธิตการคำนวณเท่านั้น ยังไม่ใช่หลักเกณฑ์ทางการของปีการแข่งขัน
      </div>
      ${standData.tie_detected ? `<div class="callout callout-warn"><strong>แจ้งเตือนคะแนนเท่ากัน:</strong> ${esc(standData.tie_note)}</div>` : ''}

      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${icon('trophy')} ตารางเหรียญรางวัลและคะแนนถ้วยกีฬารวม</h2>
            <div class="panel-sub">${standData.formula_enabled ? `สูตรคะแนนปัจจุบัน: ทอง ${standData.gold_points} / เงิน ${standData.silver_points} / ทองแดง ${standData.bronze_points} (นับเฉพาะผลกีฬาที่รับรองแล้ว)` : 'รอหลักเกณฑ์คะแนนจากระเบียบ — แสดงเฉพาะตารางเหรียญและงดประกาศแชมป์ถ้วยรวม'}</div>
          </div>
          ${['sports_lead', 'director'].includes(user.role) ? '<button class="btn btn-sm" id="btn-formula">ตั้งค่าสูตรคะแนนถ้วยรวม</button>' : ''}
        </div>

        <div class="grid grid-2">
          <div>
            <h3 style="margin:0 0 8px;font-size:14px;">ตารางเหรียญรางวัล (เรียงตามจำนวนเหรียญทอง)</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>คณะ</th><th>ทอง</th><th>เงิน</th><th>ทองแดง</th><th>รวม</th></tr></thead>
                <tbody>
                  ${standData.medal_table.map((r) => `
                    <tr>
                      <td>${facPill(r.short_name, r.color_name, r.color_hex)}</td>
                      <td><strong>${r.gold}</strong></td>
                      <td>${r.silver}</td>
                      <td>${r.bronze}</td>
                      <td>${r.total_medals}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 style="margin:0 0 8px;font-size:14px;">ตารางคะแนนสะสมถ้วยกีฬารวม</h3>
            ${standData.formula_enabled ? `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>อันดับ</th><th>คณะ</th><th>คะแนนรวม</th><th>ที่มา</th></tr></thead>
                  <tbody>
                    ${standData.points_table.map((r) => `
                      <tr>
                        <td><strong>#${r.points_rank}</strong></td>
                        <td>${facPill(r.short_name, r.color_name, r.color_hex)}</td>
                        <td><strong style="font-size:15px;color:var(--brand);">${r.points}</strong></td>
                        <td><button class="btn btn-sm" data-breakdown="${esc(r.faculty_id)}">ดูรายละเอียด (${r.breakdown.length})</button></td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : '<div class="callout callout-warn">ยังไม่มีสูตรคะแนนทางการในระเบียบปีนี้ — แสดงเฉพาะตารางเหรียญและงดประกาศแชมป์ถ้วยรวม</div>'}
          </div>
        </div>
      </div>
    ` : `
      <div class="callout callout-green">
        <strong>รางวัลประกวดแยกจากคะแนนถ้วยกีฬาโดยเด็ดขาด:</strong>
        กรรมการสามารถให้คะแนนผ่านมือถือหรือใบคะแนนกระดาษได้รายบุคคล · ช่องที่เว้นว่างไม่ถูกนับเป็น 0 · หากมีใบคะแนนซ้ำต่างช่องทางระบบจะแยกไว้ให้ตรวจทานและนับเพียงครั้งเดียว
      </div>

      ${contests.map((c) => `
        <div class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">${icon('trophy')} ${esc(c.contest.name)} — ${esc(c.contest.round_name)}</h2>
              <div class="panel-sub">สถานะ: ${statusBadge(c.contest.status)} ${c.pending_duplicates.length ? `<span class="badge badge-red">พบใบคะแนนซ้ำต่างช่องทางรอตรวจทาน ${c.pending_duplicates.length} รายการ</span>` : ''}</div>
            </div>
            <div class="btn-row">
              ${canKeyContest ? `<button class="btn btn-primary btn-sm" data-add-cscore="${esc(c.contest.id)}">+ บันทึกคะแนน (${user.role === 'judge' ? 'มือถือกรรมการ' : 'บันทึกจากใบกระดาษ'})</button>` : ''}
              ${canApproveContest && c.contest.status !== 'approved' ? `<button class="btn btn-sm" data-approve-contest="${esc(c.contest.id)}">ล็อกและรับรองผลประกวด</button>` : ''}
            </div>
          </div>

          ${c.pending_duplicates.length ? `
            <div class="callout callout-danger">
              <strong>พบใบคะแนนซ้ำต่างช่องทาง:</strong> ระบบยังคงนับเพียงครั้งเดียว กรุณาเลือกใบคะแนนที่เป็นฉบับจริง
              ${c.scores.filter((s) => s.reconcile_status === 'duplicate_pending').map((s) => `
                <div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span>${esc(s.judge_name)} → ${esc(s.faculty_short)} · ช่องทาง <strong>${s.channel === 'paper' ? 'กระดาษ' : 'ดิจิทัล'}</strong> = <strong>${s.total_score}</strong> คะแนน${s.evidence_ref ? ` (${esc(s.evidence_ref)})` : ''}</span>
                  ${canApproveContest ? `<button class="btn btn-primary btn-sm" data-reconcile="${esc(c.contest.id)}" data-score-id="${esc(s.id)}">เลือกฉบับนี้เป็นฉบับจริง</button>` : ''}
                </div>
              `).join('')}
            </div>
          ` : ''}

          <div class="grid grid-2">
            <div>
              <h3 style="margin:0 0 8px;font-size:13.5px;">สรุปคะแนนรวม (${c.published ? 'รับรองแล้ว' : 'ยังไม่เผยแพร่สาธารณะ'})</h3>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>คณะ</th><th>คะแนนรวม</th><th>จำนวนกรรมการ</th><th>ช่องทาง</th></tr></thead>
                  <tbody>
                    ${c.standings.length ? c.standings.map((st) => `
                      <tr>
                        <td>${facPill(st.short_name, st.color_name, st.color_hex)}</td>
                        <td><strong>${st.total_score}</strong> (เฉลี่ย ${st.avg_score})</td>
                        <td>${st.judge_count} ท่าน</td>
                        <td>${(st.channels || []).map((ch) => ch === 'paper' ? '<span class="badge">กระดาษ</span>' : '<span class="badge badge-blue">ดิจิทัล</span>').join(' ')}</td>
                      </tr>
                    `).join('') : '<tr><td colspan="4">ยังไม่มีคะแนนที่เปิดดูได้ในบทบาทนี้</td></tr>'}
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <h3 style="margin:0 0 8px;font-size:13.5px;">ใบคะแนนรายกรรมการ ${user.role === 'judge' ? '(แสดงเฉพาะใบคะแนนของคุณ)' : '(ผู้ดูแลและผู้บันทึก)'}</h3>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>กรรมการ</th><th>คณะ</th><th>ช่องทาง</th><th>คะแนน</th><th>สถานะ</th></tr></thead>
                  <tbody>
                    ${c.scores.length ? c.scores.map((s) => `
                      <tr>
                        <td>${esc(s.judge_name)}<div style="font-size:11px;color:var(--ink-soft);">ผู้บันทึก: ${esc(s.entered_by_name)}</div></td>
                        <td>${facPill(s.faculty_short, '', s.color_hex)}</td>
                        <td>${s.channel === 'paper' ? 'กระดาษ' : 'ดิจิทัล'}</td>
                        <td><strong>${s.total_score ?? 'ยังไม่ครบ'}</strong></td>
                        <td>${s.is_canonical ? '<span class="badge badge-green">นับผล</span>' : '<span class="badge badge-warn">ซ้ำ/ไม่นับ</span>'}</td>
                      </tr>
                    `).join('') : '<tr><td colspan="5">ยังไม่มีใบคะแนน</td></tr>'}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `).join('')}
    `}
  `;

  container.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => setParams({ ...params, tab: b.dataset.tab }));
  });

  if (activeTab === 'checkin' && canSeeCheckin) {
    const host = container.querySelector('#matches-checkin-host');
    if (host) {
      await renderCheckinStation(host, ctx, params);
    }
    return;
  }

  // Open individual QR check-in / club lineup station for this match
  container.querySelectorAll('[data-open-checkin]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setParams({ ...params, tab: 'checkin', match_id: btn.dataset.openCheckin });
    });
  });

  // Live Score / Submit Final Modal
  container.querySelectorAll('[data-score]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = matches.find((x) => x.id === btn.dataset.score);
      const mode = btn.dataset.mode;
      if (!m) return;
      openModal(mode === 'submit_final' ? `ส่งผลจบเกมรอรับรอง: ${m.match_code}` : `รายงานคะแนนสด (ยังไม่รับรอง): ${m.match_code}`, `
        <form id="form-score" class="form-grid">
          <div class="form-field">
            <label class="form-label">คะแนน ${esc(m.home_short || 'ทีมเหย้า')}</label>
            <input class="input" type="number" name="home_score" min="0" value="${m.home_score ?? 0}" required />
          </div>
          <div class="form-field">
            <label class="form-label">คะแนน ${esc(m.away_short || 'ทีมเยือน')}</label>
            <input class="input" type="number" name="away_score" min="0" value="${m.away_score ?? 0}" required />
          </div>
          ${mode === 'live' ? `
            <div class="form-field">
              <label class="form-label">นาทีหรือเซต (ถ้ามี)</label>
              <input class="input" name="event_minute" placeholder="เช่น 62" />
            </div>
            <div class="form-field">
              <label class="form-label">เหตุการณ์สำคัญ</label>
              <input class="input" name="event_text" placeholder="เช่น ทำประตูขึ้นนำ 2-1" />
            </div>
          ` : `
            <div class="form-field full">
              <label class="form-label">อ้างอิงใบผลสนามและหมายเหตุผู้ตัดสิน</label>
              <input class="input" name="result_sheet_note" value="${esc(m.result_sheet_note || 'ตรวจลายเซ็นผู้ตัดสินและกัปตันทั้งสองทีมแล้ว')}" />
            </div>
          `}
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">${mode === 'submit_final' ? 'ส่งผลให้ฝ่ายกีฬารับรอง' : 'บันทึกคะแนนสด'}</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-score').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.mode = mode;
          try {
            await apiPost(`/api/matches/${m.id}/score`, fd);
            toast(mode === 'submit_final' ? 'ส่งผลเข้าคิวรอฝ่ายกีฬารับรองแล้ว' : 'อัปเดตคะแนนสดแล้ว (แสดงป้ายยังไม่รับรอง)', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Approve or Revise Official Result (Sports Lead)
  container.querySelectorAll('[data-approve]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = matches.find((x) => x.id === btn.dataset.approve);
      if (!m) return;
      openModal(`${m.result_status === 'approved' ? 'แก้ไขผลทางการ (เก็บรุ่นเดิมและแจ้งสื่อเก่า)' : 'รับรองผลทางการและเลื่อนสาย'}: ${m.match_code}`, `
        <form id="form-approve" class="form-grid">
          <div class="form-field">
            <label class="form-label">คะแนนทางการ ${esc(m.home_short)}</label>
            <input class="input" type="number" name="home_score" min="0" value="${m.home_score ?? 0}" required />
          </div>
          <div class="form-field">
            <label class="form-label">คะแนนทางการ ${esc(m.away_short)}</label>
            <input class="input" type="number" name="away_score" min="0" value="${m.away_score ?? 0}" required />
          </div>
          <div class="form-field full">
            <label class="form-label">หมายเหตุการรับรองหรือเหตุผลแก้ไข</label>
            <input class="input" name="reason" value="${m.result_status === 'approved' ? '' : 'ตรวจสอบใบผลและรายชื่อแล้ว รับรองผลทางการ'}" required />
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">ยืนยันรับรองผลทางการ</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-approve').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          try {
            await apiPost(`/api/matches/${m.id}/approve`, { ...fd, action: 'approve' });
            toast('รับรองผลทางการ อัปเดตสายแข่ง และคำนวณเหรียญใหม่เรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Return submitted result
  container.querySelectorAll('[data-return-res]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openModal('ส่งคืนใบผลให้เจ้าหน้าที่สนามตรวจซ้ำ', `
        <form id="form-ret-res" class="form-grid">
          <div class="form-field full">
            <label class="form-label">เหตุผลที่ส่งคืน *</label>
            <textarea class="input" name="reason" required placeholder="เช่น คะแนนไม่ตรงกับใบผู้ตัดสิน"></textarea>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-danger">ส่งคืนผล</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-ret-res').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiPost(`/api/matches/${btn.dataset.returnRes}/approve`, { action: 'return', reason: new FormData(e.target).get('reason') });
            toast('ส่งคืนผลให้สนามตรวจสอบแล้ว', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // File Protest Modal
  const openProtestModal = () => {
    openModal('ยื่นหรือรับเรื่องประท้วง', `
      <form id="form-protest" class="form-grid">
        <div class="form-field full">
          <label class="form-label">คู่แข่งขันที่เกี่ยวข้อง</label>
          <select class="input" name="match_id">
            ${matches.map((m) => `<option value="${esc(m.id)}">${esc(m.match_code)} · ${esc(m.category_name)} (${esc(m.home_short || 'รอผลรอบก่อนหน้า')} พบ ${esc(m.away_short || 'รอผลรอบก่อนหน้า')})</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label">ประเภทข้อประท้วง</label>
          <select class="input" name="protest_type">
            <option value="quota">คุณสมบัติและโควตาตัวแทนมหาวิทยาลัย</option>
            <option value="officiating">คำตัดสินและกติกาในสนาม</option>
            <option value="score">คะแนนแข่งขัน</option>
            <option value="discipline">วินัยนักกีฬา</option>
          </select>
        </div>
        <div class="form-field">
          <label class="form-label">ระดับความรุนแรง</label>
          <select class="input" name="severity">
            <option value="normal">เรื่องทั่วไป (ฝ่ายกีฬาพิจารณา)</option>
            <option value="severe">เรื่องร้ายแรง (นายกองค์การนักศึกษาชี้ขาด)</option>
          </select>
        </div>
        <div class="form-field full">
          <label style="display:flex;align-items:center;gap:6px;">
            <input type="checkbox" name="hold_result" checked /> สั่งพักการรับรองผลและห้ามเลื่อนสายเฉพาะคู่นี้ระหว่างพิจารณา
          </label>
        </div>
        <div class="form-field full">
          <label class="form-label">รายละเอียดข้อประท้วง *</label>
          <textarea class="input" name="description" required placeholder="ระบุข้อเท็จจริงและกติกาที่อ้างอิง"></textarea>
        </div>
        <div class="form-field full">
          <label class="form-label">หลักฐานประกอบ (จำกัดสิทธิ์เฉพาะผู้พิจารณา)</label>
          <input class="input" name="evidence_note" placeholder="เช่น อ้างอิงเอกสารภายในหรือภาพถ่ายใบลงชื่อ" />
        </div>
        <div class="form-field full btn-row" style="justify-content:flex-end;">
          <button type="submit" class="btn btn-danger">บันทึกรับเรื่องประท้วง</button>
        </div>
      </form>
    `, (body, close) => {
      body.querySelector('#form-protest').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        fd.hold_result = body.querySelector('[name=hold_result]').checked;
        try {
          await apiPost('/api/protests', fd);
          toast('บันทึกรับเรื่องประท้วงเรียบร้อย', 'success');
          close();
          await reload();
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  };
  const fp1 = container.querySelector('#btn-file-protest');
  const fp2 = container.querySelector('#btn-file-protest-2');
  if (fp1) fp1.addEventListener('click', openProtestModal);
  if (fp2) fp2.addEventListener('click', openProtestModal);

  // Rule on Protest
  container.querySelectorAll('[data-rule-protest]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = protests.find((x) => x.id === btn.dataset.ruleProtest);
      const m = p && p.match_id ? matches.find((x) => x.id === p.match_id) : null;
      openModal(`พิจารณาชี้ขาดคำร้องประท้วง: ${p?.category_label || ''}`, `
        <form id="form-rule" class="form-grid">
          <div class="form-field full">
            <label class="form-label">แนวทางคำตัดสิน</label>
            <select class="input" name="decision">
              <option value="dismissed">ยกคำร้อง (ปลดล็อกให้ฝ่ายกีฬารับรองผลตามเดิม)</option>
              <option value="resolved">รับคำร้องและปรับผลตามคำตัดสิน</option>
            </select>
          </div>
          ${m && m.home_faculty_id && m.away_faculty_id ? `
            <div class="form-field full">
              <label class="form-label">หากสั่งปรับผล: เลือกคณะผู้ชนะใหม่ (ปล่อยว่างหากไม่เปลี่ยนผล)</label>
              <select class="input" name="revise_winner_faculty_id">
                <option value="">— ไม่เปลี่ยนผล (ปลดล็อกเท่านั้น) —</option>
                <option value="${esc(m.home_faculty_id)}">${esc(m.home_short)}</option>
                <option value="${esc(m.away_faculty_id)}">${esc(m.away_short)}</option>
              </select>
            </div>
          ` : ''}
          <div class="form-field full">
            <label class="form-label">คำตัดสินและเหตุผลอย่างเป็นทางการ *</label>
            <textarea class="input" name="ruling_note" required placeholder="ระบุคำตัดสินโดยอ้างอิงระเบียบและผลการตรวจสอบ"></textarea>
          </div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกคำตัดสิน</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-rule').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          try {
            await apiPost(`/api/protests/${p.id}/rule`, fd);
            toast('บันทึกคำตัดสินและปลดล็อกรายการเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Medal Breakdown Modal
  container.querySelectorAll('[data-breakdown]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = standData.points_table.find((r) => r.faculty_id === btn.dataset.breakdown);
      if (!row) return;
      openModal(`ที่มาคะแนนสะสม: ${row.name} (${row.points} คะแนน)`, `
        <div class="callout callout-info">นับเฉพาะผลกีฬาที่รับรองแล้ว (ทอง ${standData.gold_points} / เงิน ${standData.silver_points} / ทองแดง ${standData.bronze_points} — สูตรตัวอย่าง)</div>
        ${row.breakdown.length ? `
          <table>
            <thead><tr><th>ประเภทกีฬา</th><th>รหัสคู่</th><th>เหรียญ</th><th>คะแนน</th></tr></thead>
            <tbody>
              ${row.breakdown.map((b) => `<tr><td>${esc(b.category)}</td><td>${esc(b.match_code)} (รุ่น ${b.result_version})</td><td>${esc(b.medal)}</td><td><strong>+${b.points}</strong></td></tr>`).join('')}
            </tbody>
          </table>
        ` : '<div class="empty-box">ยังไม่มีเหรียญรางวัลทางการ</div>'}
      `);
    });
  });

  // Formula Config Modal
  const fBtn = container.querySelector('#btn-formula');
  if (fBtn) {
    fBtn.addEventListener('click', () => {
      openModal('กำหนดสูตรคะแนนถ้วยกีฬารวม', `
        <form id="form-formula" class="form-grid">
          <div class="form-field full">
            <label style="display:flex;align-items:center;gap:8px;">
              <input type="checkbox" name="points_formula_enabled" ${standData.formula_enabled ? 'checked' : ''} />
              เปิดใช้งานสูตรคะแนนถ้วยรวม (หากปิด ระบบจะแสดงเฉพาะเหรียญและงดประกาศแชมป์รวม)
            </label>
          </div>
          <div class="form-field"><label class="form-label">เหรียญทอง</label><input class="input" type="number" name="gold_points" value="${standData.gold_points}" /></div>
          <div class="form-field"><label class="form-label">เหรียญเงิน</label><input class="input" type="number" name="silver_points" value="${standData.silver_points}" /></div>
          <div class="form-field"><label class="form-label">เหรียญทองแดง</label><input class="input" type="number" name="bronze_points" value="${standData.bronze_points}" /></div>
          <div class="form-field"><label class="form-label">คำอธิบายสูตรคะแนน</label><input class="input" name="formula_version" value="${esc(standData.formula_version)}" /></div>
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">บันทึกสูตรคะแนน</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-formula').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.points_formula_enabled = body.querySelector('[name=points_formula_enabled]').checked;
          try {
            await apiPost('/api/edition/points-formula', fd);
            toast('อัปเดตสูตรคะแนนถ้วยรวมเรียบร้อย', 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  }

  // Add Contest Score (Digital / Paper)
  container.querySelectorAll('[data-add-cscore]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = contests.find((x) => x.contest.id === btn.dataset.addCscore);
      if (!c) return;
      const judges = bootstrap.demo_users.filter((u) => u.role === 'judge');
      openModal(`บันทึกคะแนนประกวด: ${c.contest.name}`, `
        <form id="form-cscore" class="form-grid">
          <div class="form-field">
            <label class="form-label">กรรมการผู้ประเมิน</label>
            <select class="input" name="judge_user_id" ${user.role === 'judge' ? 'disabled' : ''}>
              ${judges.map((j) => `<option value="${esc(j.id)}" ${j.id === user.id ? 'selected' : ''}>${esc(j.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">คณะที่ถูกประเมิน</label>
            <select class="input" name="faculty_id">
              ${bootstrap.faculties.map((f) => `<option value="${esc(f.id)}">${esc(f.short_name)} (${esc(f.color_name)})</option>`).join('')}
            </select>
          </div>
          ${user.role !== 'judge' ? `
            <div class="form-field">
              <label class="form-label">ช่องทางใบคะแนน</label>
              <select class="input" name="channel">
                <option value="paper">บันทึกจากใบคะแนนกระดาษจริง</option>
                <option value="digital">บันทึกแบบดิจิทัล</option>
              </select>
            </div>
            <div class="form-field">
              <label class="form-label">อ้างอิงภาพถ่ายใบคะแนน</label>
              <input class="input" name="evidence_ref" placeholder="ระบุชื่อไฟล์หรือรหัสอ้างอิงใบคะแนน" />
            </div>
          ` : ''}
          ${c.contest.criteria.map((cr) => `
            <div class="form-field">
              <label class="form-label">${esc(cr.label)} (เต็ม ${cr.max})</label>
              <input class="input" type="number" name="cr_${esc(cr.key)}" min="0" max="${cr.max}" required placeholder="0–${cr.max}" />
            </div>
          `).join('')}
          <div class="form-field full btn-row" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">ยืนยันส่งใบคะแนน</button>
          </div>
        </form>
      `, (body, close) => {
        body.querySelector('#form-cscore').addEventListener('submit', async (e) => {
          e.preventDefault();
          const raw = Object.fromEntries(new FormData(e.target).entries());
          const scores = {};
          for (const cr of c.contest.criteria) scores[cr.key] = raw[`cr_${cr.key}`];
          try {
            const res = await apiPost(`/api/contests/${c.contest.id}/scores`, {
              judge_user_id: user.role === 'judge' ? user.id : raw.judge_user_id,
              faculty_id: raw.faculty_id,
              channel: user.role === 'judge' ? 'digital' : raw.channel,
              evidence_ref: raw.evidence_ref,
              scores,
              submit: true,
            });
            toast(res.duplicate_detected ? 'ตรวจพบใบคะแนนซ้ำต่างช่องทาง ระบบแยกไว้รอตรวจทานโดยนับเพียงครั้งเดียว' : 'บันทึกคะแนนประกวดเรียบร้อย', res.duplicate_detected ? 'info' : 'success');
            close();
            await reload();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });
  });

  // Reconcile Duplicate Score
  container.querySelectorAll('[data-reconcile]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost(`/api/contests/${btn.dataset.reconcile}/reconcile`, { canonical_score_id: btn.dataset.scoreId });
        toast('ยืนยันใบคะแนนฉบับจริงเรียบร้อย (นับเพียงครั้งเดียว)', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Approve Contest
  container.querySelectorAll('[data-approve-contest]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiPost(`/api/contests/${btn.dataset.approveContest}/approve`, {});
        toast('รับรองและเผยแพร่ผลประกวดขึ้นหน้าสาธารณะแล้ว (แยกจากถ้วยกีฬา)', 'success');
        await reload();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}
