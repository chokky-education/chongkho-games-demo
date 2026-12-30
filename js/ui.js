export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtTime24(isoOrHhmm) {
  if (!isoOrHhmm) return '-';
  if (/^\d{2}:\d{2}$/.test(isoOrHhmm)) return `${isoOrHhmm} น.`;
  const d = new Date(isoOrHhmm);
  if (Number.isNaN(d.getTime())) return esc(isoOrHhmm);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} น.`;
}

export function fmtDateThai(isoDate) {
  if (!isoDate) return 'รอกำหนด';
  const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return esc(isoDate);
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const yearBE = Number(m[1]) + 543;
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${yearBE}`;
}

export function facPill(shortName, colorName, colorHex) {
  if (!shortName) return '<span class="badge">รอผลรอบก่อนหน้า</span>';
  return `<span class="fac-pill"><span class="fac-dot" style="background:${esc(colorHex || '#666')}"></span>${esc(shortName)}${colorName ? ` (${esc(colorName)})` : ''}</span>`;
}

export function statusBadge(status) {
  const map = {
    todo: ['รอดำเนินการ', 'badge'],
    in_progress: ['กำลังทำ', 'badge badge-blue'],
    submitted: ['ส่งรอตรวจรับ', 'badge badge-warn'],
    returned: ['ส่งคืนแก้ไข', 'badge badge-red'],
    done: ['ผ่านตรวจรับ', 'badge badge-green'],
    open: ['เปิดอยู่', 'badge badge-red'],
    resolved: ['แก้ไขแล้ว', 'badge badge-green'],
    draft: ['ฉบับร่าง', 'badge'],
    sent: ['ส่งแล้ว', 'badge badge-blue'],
    pending_approval: ['รออนุมัติ', 'badge badge-warn'],
    approved: ['อนุมัติแล้ว', 'badge badge-green'],
    rejected: ['ไม่อนุมัติ', 'badge badge-red'],
    not_required: ['ออนไลน์ (ไม่ต้องจอง)', 'badge badge-blue'],
    unasked: ['ยังไม่สอบถาม', 'badge'],
    tentative_free: ['ว่างเบื้องต้น', 'badge badge-blue'],
    letter_drafting: ['กำลังทำหนังสือ', 'badge badge-warn'],
    not_started: ['ยังไม่เริ่มเตรียม', 'badge'],
    preparing: ['กำลังเตรียม', 'badge badge-blue'],
    awaiting_acceptance: ['รอฝ่ายกีฬาตรวจรับ', 'badge badge-warn'],
    accepted: ['ผ่านพร้อมใช้', 'badge badge-green'],
    published: ['ประกาศแล้ว', 'badge badge-green'],
    scheduled: ['รอแข่ง', 'badge'],
    live: ['กำลังแข่ง', 'badge badge-green'],
    finished: ['จบเกม', 'badge badge-blue'],
    live_unverified: ['คะแนนสด (ยังไม่รับรอง)', 'badge badge-warn'],
    none: ['ยังไม่ส่งผล', 'badge'],
    pending: ['รอดำเนินการ', 'badge badge-warn'],
    passed: ['ผ่านเกณฑ์', 'badge badge-green'],
    failed: ['ไม่ผ่านเกณฑ์', 'badge badge-red'],
    pending_manual_review: ['รอตรวจสอบด้วยคน', 'badge badge-warn'],
    received: ['รับครบแล้ว', 'badge badge-green'],
    partial: ['รับบางส่วน (มีส่วนต่าง)', 'badge badge-warn'],
    ready: ['พร้อมแล้ว', 'badge badge-green'],
    issue: ['ติดปัญหา', 'badge badge-red'],
    upcoming: ['คิวถัดไป', 'badge badge-blue'],
    under_review: ['รอพิจารณา', 'badge badge-warn'],
    dismissed: ['ยกคำร้อง', 'badge'],
    needs_support: ['ต้องการกำลังเสริม', 'badge badge-red'],
    busy: ['กำลังดูแลเหตุ', 'badge badge-warn'],
    on_site: ['ถึงจุดเกิดเหตุแล้ว', 'badge badge-blue'],
    transferred: ['ส่งต่อโรงพยาบาล/จุดหลัก', 'badge badge-warn'],
    closed: ['ปิดรายการแล้ว', 'badge badge-green'],
    arrived: ['มาถึงจุดรวมตัวแล้ว', 'badge badge-green'],
    waiting: ['รอมาถึงจุดรวมตัว', 'badge badge-warn'],
    accessible: ['เข้าถึงได้ตามสิทธิ์', 'badge badge-green'],
    moved: ['ไฟล์ถูกย้าย (รอเชื่อมใหม่)', 'badge badge-red'],
    revoked: ['ยกเลิกแล้ว', 'badge badge-red'],
    active: ['ใช้งานได้', 'badge badge-green'],
    suspended: ['ระงับสิทธิ์ชั่วคราว', 'badge badge-warn'],
    expired: ['หมดอายุแล้ว', 'badge badge-red'],
    locked: ['ล็อกรายชื่อแล้ว', 'badge badge-green'],
    not_prepared: ['ใช้รายชื่ออนุมัติ (ยังไม่จัดตัวจริง)', 'badge'],
    not_open_yet: ['ยังไม่เปิดเช็กอิน', 'badge badge-blue'],
    closed_manual: ['ปิดรับเช็กอินแล้ว', 'badge badge-red'],
    closed_expired: ['หมดเวลาเช็กอินแล้ว', 'badge badge-red'],
    unscheduled: ['ยังไม่กำหนดเวลา', 'badge'],
    starter: ['ตัวจริง', 'badge badge-green'],
    substitute: ['สำรอง', 'badge badge-blue'],
  };
  const [label, cls] = map[status] || [status || '-', 'badge'];
  return `<span class="${cls}">${esc(label)}</span>`;
}

export function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s';
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

export function openModal(title, bodyHtml, onMount) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-box" role="document">
      <div class="modal-head">
        <h2 class="modal-title">${esc(title)}</h2>
        <button type="button" class="icon-btn" id="modal-close-x" aria-label="ปิดหน้าต่าง">&times;</button>
      </div>
      <div id="modal-body">${bodyHtml}</div>
    </div>
  `;
  root.classList.remove('hidden');
  const close = () => closeModal();
  root.querySelector('#modal-close-x').addEventListener('click', close);
  root.onclick = (e) => { if (e.target === root) close(); };
  if (onMount) onMount(root.querySelector('#modal-body'), close);
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.classList.add('hidden');
  root.innerHTML = '';
}
