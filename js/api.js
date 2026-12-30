const STORAGE_KEY = 'chongkho_demo_user_id';
let activeUserId = localStorage.getItem(STORAGE_KEY) || 'u-director';

export function getActiveUserId() {
  return activeUserId;
}

export function setActiveUserId(userId) {
  activeUserId = userId;
  localStorage.setItem(STORAGE_KEY, userId);
}

// Initialize cookie on first load
setActiveUserId(activeUserId);

const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('chongkho-games-sync') : null;

export function notifyOtherTabs(scope = 'all') {
  const payload = { scope, ts: Date.now() };
  if (bc) bc.postMessage(payload);
  try {
    localStorage.setItem('chongkho_sync_ping', JSON.stringify(payload));
  } catch {}
}

export function subscribeLiveUpdates(onChange) {
  // 1. Cross-tab BroadcastChannel
  if (bc) {
    bc.onmessage = (ev) => onChange(ev.data || { scope: 'tab' });
  }
  window.addEventListener('storage', (ev) => {
    if (ev.key === 'chongkho_sync_ping' && ev.newValue) {
      onChange({ scope: 'storage' });
    }
  });

}
// Injected into the Pages-only ES module by build.py. No server credentials or data.
export function updateNetworkBadge() {}
const modules = {'node:fs':{}, 'node:path':{}, 'node:sqlite':{}};
function require(name) {
  return modules[name.replace(/^\.\.\//,'')];
}
const hex = bytes => Array.from(bytes,b => b.toString(16).padStart(2,'0')).join('');
const Buffer = {from(value,format) {
  if (format !== 'hex') throw new Error('Expected hex');
  return Uint8Array.from(value.match(/../g) || [], pair => parseInt(pair,16));
}};
modules['node:crypto'] = {
  randomBytes(size) {
    const bytes=crypto.getRandomValues(new Uint8Array(size));
    return {toString(format){
      if(format==='hex')return hex(bytes);
      if(format==='base64url')return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
      throw new Error('Unsupported encoding');
    }};
  },
  randomInt(min,max) {
    const span=max-min,limit=2**32-(2**32%span);
    let n;
    do{ n=crypto.getRandomValues(new Uint32Array(1))[0]; }while(n>=limit);
    return min+n%span;
  },
  createHash(alg) {
    if(alg!=='sha256')throw Error('Unsupported hash');
    return {update:value=>({digest:()=>window.sha256(value)})};
  },
  createHmac(alg,key) {
    if(alg!=='sha256')throw Error('Unsupported hash');
    return {update:value=>({digest:()=>window.sha256.hmac(key,value)})};
  },
  timingSafeEqual(a,b) {
    if(a.length!==b.length)return false;
    let diff=0;
    for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
    return diff===0;
  },
};

{const module={};(function(){
'use strict';

const ROLE_LABELS = {
  admin_year: 'ผู้ดูแลปีงาน',
  president: 'นายกองค์การนักศึกษา',
  director: 'ฝ่ายอำนวยการ',
  secretary: 'ฝ่ายเลขานุการ',
  sports_lead: 'หัวหน้าฝ่ายจัดการแข่งขันกีฬา',
  field_staff: 'เจ้าหน้าที่ประจำสนาม (ฝ่ายกีฬา)',
  venue_lead: 'หัวหน้าฝ่ายสถานที่',
  ceremony_lead: 'หัวหน้าฝ่ายพิธีการ',
  pr_lead: 'หัวหน้าฝ่ายประชาสัมพันธ์',
  medical_lead: 'หัวหน้าฝ่ายพยาบาล',
  welfare_lead: 'หัวหน้าฝ่ายสวัสดิการ',
  av_lead: 'หัวหน้าฝ่ายโสตทัศนูปกรณ์',
  member: 'สมาชิกฝ่ายปฏิบัติงาน',
  club: 'ผู้ประสานงานสโมสรคณะ',
  judge: 'กรรมการประกวด',
  public: 'ผู้ชมทั่วไป (สาธารณะ)',
};

const PUBLIC_USER = {
  id: 'u-public',
  full_name: 'ผู้ชมทั่วไป (ไม่ต้องเข้าสู่ระบบ)',
  title: 'โหมดสาธารณะ — ดูเฉพาะข้อมูลที่ประกาศแล้ว',
  role: 'public',
  department_id: null,
  faculty_id: null,
  venue_scope: null,
  phone: null,
  radio_channel: null,
  is_active: 1,
};

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
}

function resolveUser(db, req) {
  const headerId = req.headers['x-demo-user-id'];
  const cookies = parseCookies(req.headers.cookie);
  const userId = (headerId || cookies.ck_demo_user || 'u-director').trim();
  if (userId === 'u-public' || userId === 'public') {
    return PUBLIC_USER;
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ? AND is_active = 1').get(userId);
  return user ? { ...user } : PUBLIC_USER;
}

function isStaff(user) {
  return user && user.role !== 'public' && user.role !== 'club' && user.role !== 'judge';
}

function isLead(user) {
  return [
    'admin_year',
    'president',
    'director',
    'secretary',
    'sports_lead',
    'venue_lead',
    'ceremony_lead',
    'pr_lead',
    'medical_lead',
    'welfare_lead',
    'av_lead',
  ].includes(user.role);
}

function requireRoles(user, allowedRoles, message) {
  if (!user || !allowedRoles.includes(user.role)) {
    const err = new Error(message || 'บทบาทปัจจุบันไม่มีสิทธิ์ดำเนินการรายการนี้');
    err.statusCode = 403;
    throw err;
  }
}

function logAudit(db, user, action, entityType, entityId, beforeObj, afterObj, reason = '') {
  db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, before_json, after_json, reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    user.id,
    user.full_name,
    user.role,
    action,
    entityType,
    String(entityId),
    beforeObj !== undefined ? JSON.stringify(beforeObj) : null,
    afterObj !== undefined ? JSON.stringify(afterObj) : null,
    reason || '',
    new Date().toISOString()
  );
}

function createNotification(db, payload) {
  const id = `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  db.prepare(
    `INSERT INTO notifications (id, target_user_id, target_role, target_department_id, target_faculty_id, severity, title, message, link_module, link_entity_id, is_read, is_resolved, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`
  ).run(
    id,
    payload.target_user_id || null,
    payload.target_role || null,
    payload.target_department_id || null,
    payload.target_faculty_id || null,
    payload.severity || 'info',
    payload.title,
    payload.message,
    payload.link_module || 'dashboard',
    payload.link_entity_id || null,
    new Date().toISOString()
  );
  return id;
}

module.exports = {
  ROLE_LABELS,
  PUBLIC_USER,
  resolveUser,
  isStaff,
  isLead,
  requireRoles,
  logAudit,
  createNotification,
};

})();modules["auth"]=module.exports;}

{const module={};(function(){
'use strict';

function isValidDateStr(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const d = new Date(`${dateStr}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dateStr;
}

function addDaysToDate(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function diffDays(startDateStr, endDateStr) {
  const a = new Date(`${startDateStr}T12:00:00Z`).getTime();
  const b = new Date(`${endDateStr}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

function timeToMin(hhmm) {
  if (typeof hhmm !== 'string' || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function minToTime(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function intervalsOverlap(s1, e1, s2, e2) {
  return s1 < e2 && s2 < e1;
}

function isWeekend(dateStr) {
  if (!dateStr) return false;
  const d = new Date(`${dateStr}T12:00:00Z`);
  const day = d.getUTCDay();
  return day === 0 || day === 6;
}

function addMinutesToTime(hhmm, deltaMin) {
  const base = timeToMin(hhmm);
  if (base === null) return hhmm;
  const next = Math.max(0, Math.min(23 * 60 + 59, base + deltaMin));
  return minToTime(next);
}

/**
 * Resolve possible faculties participating in a match (including TBD upstream matches!).
 */
function getPossibleFaculties(match, matchMap, depth = 0) {
  const set = new Set();
  if (!match || depth > 4) return set;
  if (match.home_faculty_id) set.add(match.home_faculty_id);
  else if (match.home_source_match_id && matchMap.has(match.home_source_match_id)) {
    for (const f of getPossibleFaculties(matchMap.get(match.home_source_match_id), matchMap, depth + 1)) {
      set.add(f);
    }
  }
  if (match.away_faculty_id) set.add(match.away_faculty_id);
  else if (match.away_source_match_id && matchMap.has(match.away_source_match_id)) {
    for (const f of getPossibleFaculties(matchMap.get(match.away_source_match_id), matchMap, depth + 1)) {
      set.add(f);
    }
  }
  return set;
}

/**
 * Check all PRD TIME-01 / T06 / T07 conflicts for a candidate match schedule.
 */
function checkScheduleConflicts(db, candidate) {
  const conflicts = [];
  const warnings = [];

  const edition = db.prepare('SELECT * FROM editions LIMIT 1').get();
  const category = db.prepare('SELECT c.*, s.name AS sport_name, s.venue_group, s.max_concurrent, s.match_duration_min, s.rest_min, s.is_online FROM categories c JOIN sports s ON s.id = c.sport_id WHERE c.id = ?').get(candidate.category_id);
  if (!category) {
    return { conflicts: [{ code: 'INVALID_CATEGORY', message: 'ไม่พบประเภทกีฬา' }], warnings };
  }

  const startMin = timeToMin(candidate.start_time);
  const hasEndTime = candidate.end_time !== undefined && candidate.end_time !== null && candidate.end_time !== '';
  const endMin = hasEndTime
    ? timeToMin(candidate.end_time)
    : (startMin !== null ? startMin + category.match_duration_min : null);
  if (!isValidDateStr(candidate.match_date) || startMin === null || endMin === null || endMin <= startMin || endMin > 23 * 60 + 59) {
    return { conflicts: [{ code: 'INVALID_TIME', message: 'กรุณาระบุวันที่ (YYYY-MM-DD) เวลาเริ่ม และเวลาจบ (HH:mm) ให้ถูกต้อง' }], warnings };
  }

  // Rule 1: Weekday must start >= 17:00
  if (!isWeekend(candidate.match_date) && startMin < 17 * 60) {
    conflicts.push({
      code: 'WEEKDAY_HOURS',
      message: `วันจันทร์–ศุกร์เปิดแข่งตั้งแต่ 17:00 น. เป็นต้นไป (ระบุ ${candidate.start_time} น.)`,
    });
  }

  // Rule 2: Football Final must be on Final Day
  if (candidate.category_id === 'cat-fb-m' && Number(candidate.round_order) === 4 && edition && candidate.match_date !== edition.final_day) {
    conflicts.push({
      code: 'FINAL_DAY_LOCK',
      message: `ฟุตบอลชายรอบชิงชนะเลิศต้องจัดในวันสุดท้าย (${edition.final_day})`,
    });
  }

  // Rule 3: Venue validation & booking check (physical sports require matching physical venue; preserve online play)
  const isOnline = Boolean(category.is_online);
  const venue = candidate.venue_id ? db.prepare('SELECT * FROM venues WHERE id = ?').get(candidate.venue_id) : null;
  const venueMatchesPhysical = !isOnline && Boolean(venue) && !venue.is_online && venue.venue_group === category.venue_group;

  if (!isOnline) {
    if (!candidate.venue_id || !venue) {
      conflicts.push({
        code: 'INVALID_VENUE',
        message: candidate.venue_id
          ? `ไม่พบสนามแข่งขันที่ระบุ (${candidate.venue_id}) สำหรับ ${category.sport_name}`
          : `กรุณาระบุสนามแข่งขันสำหรับ ${category.sport_name} (กลุ่มสนาม: ${category.venue_group})`,
      });
    } else if (venue.is_online || venue.venue_group !== category.venue_group) {
      conflicts.push({
        code: 'VENUE_GROUP_MISMATCH',
        message: `สนาม "${venue.name}" (${venue.venue_group}) ไม่ตรงกับกลุ่มสนามของ ${category.sport_name} (${category.venue_group})`,
      });
    }

    if (venue && venue.booking_status !== 'approved') {
      warnings.push({
        code: 'VENUE_UNAPPROVED',
        message: `สนาม "${venue.name}" ยังไม่อนุมัติการใช้พื้นที่ (สถานะ: ${venue.booking_status}) — ใช้ได้เฉพาะฉบับร่าง ห้ามประกาศ`,
      });
    }
  }

  // Court number bounds check (even on empty schedule!)
  const sportMaxConcurrent = Math.max(1, Number(category.max_concurrent) || 1);
  const effectiveMaxCourts = venueMatchesPhysical && Number(venue.courts_count) > 0
    ? Math.min(sportMaxConcurrent, Number(venue.courts_count))
    : sportMaxConcurrent;
  const isEmptyCourt = candidate.court_no === undefined || candidate.court_no === null || (typeof candidate.court_no === 'string' && candidate.court_no.trim() === '');
  const courtNo = isEmptyCourt ? 1 : (typeof candidate.court_no === 'boolean' ? NaN : Number(candidate.court_no));
  const courtNoValid = Number.isInteger(courtNo) && courtNo >= 1 && courtNo <= effectiveMaxCourts;
  if (!courtNoValid) {
    conflicts.push({
      code: 'INVALID_COURT',
      message: `หมายเลขคอร์ต/สนามย่อยไม่ถูกต้องสำหรับ ${category.sport_name} (ต้องเป็นจำนวนเต็ม 1–${effectiveMaxCourts} แต่ระบุ ${candidate.court_no})`,
    });
  }

  // Rule 4: Ceremony & Cheerleader reserved blocks on final day (same main outdoor field)
  if (!isOnline && venue && venue.venue_group === 'outdoor_main') {
    const cues = db.prepare('SELECT * FROM show_cues WHERE cue_date = ? AND venue_id = ?').all(candidate.match_date, venue.id);
    for (const cue of cues) {
      if (cue.linked_match_id && cue.linked_match_id === candidate.id) continue;
      const cs = timeToMin(cue.estimated_time);
      if (cs === null) continue;
      const ce = cs + (cue.duration_min || 30);
      if (intervalsOverlap(startMin, endMin, cs, ce)) {
        conflicts.push({
          code: 'CEREMONY_BLOCK',
          message: `เวลาชนกับคิวพิธีการ "${cue.title}" (${cue.estimated_time}–${minToTime(ce)} น.)`,
        });
      }
    }
  }

  // Load all existing matches on same date (plus all matches in category for parent-child order)
  const allMatches = db.prepare(`
    SELECT m.*, c.sport_id, c.full_name AS category_name, s.name AS sport_name, s.venue_group, s.max_concurrent, s.is_online
    FROM matches m
    JOIN categories c ON c.id = m.category_id
    JOIN sports s ON s.id = c.sport_id
  `).all();
  const matchMap = new Map(allMatches.map((m) => [m.id, m]));

  // Rule 5: Dependency order (next round must be after upstream matches)
  for (const srcId of [candidate.home_source_match_id, candidate.away_source_match_id]) {
    if (srcId && matchMap.has(srcId)) {
      const src = matchMap.get(srcId);
      const srcEndMin = timeToMin(src.end_time);
      if (src.match_date && srcEndMin !== null) {
        if (candidate.match_date < src.match_date || (candidate.match_date === src.match_date && startMin < srcEndMin)) {
          conflicts.push({
            code: 'ROUND_ORDER',
            message: `รอบถัดไปต้องแข่งหลังคู่ต้นทาง ${src.match_code} (${src.match_date} ${src.end_time} น.)`,
          });
        }
      }
    }
  }

  // Rule 6: Venue / Shared Indoor Hall / Peak Concurrent Court cap (T06!)
  const sameDateMatches = allMatches.filter((m) => m.id !== candidate.id && m.match_date === candidate.match_date && m.start_time && m.end_time);
  const overlappingSameVenueIntervals = [];
  for (const other of sameDateMatches) {
    const os = timeToMin(other.start_time);
    const oe = timeToMin(other.end_time);
    if (os === null || oe === null || oe <= os) continue;
    if (!intervalsOverlap(startMin, endMin, os, oe)) continue;

    if (!isOnline && other.venue_id && candidate.venue_id && other.venue_id === candidate.venue_id) {
      overlappingSameVenueIntervals.push({ start: Math.max(startMin, os), end: Math.min(endMin, oe) });
      // Shared indoor hall rule: NEVER mix Volleyball, Badminton, Table Tennis at the same time!
      if (category.venue_group === 'indoor_shared' && other.sport_id !== category.sport_id) {
        conflicts.push({
          code: 'SHARED_HALL_MIXED_SPORT',
          message: `กฎพื้นที่ร่วมโรงยิมกลาง: ห้ามจัด ${category.sport_name} พร้อมกับ ${other.sport_name} (คู่ ${other.match_code} เวลา ${other.start_time}–${other.end_time} น.)`,
        });
      }
      // Same court collision
      if (courtNoValid && courtNo === Number(other.court_no || 1)) {
        conflicts.push({
          code: 'COURT_COLLISION',
          message: `คอร์ต/สนามย่อย ${courtNo} ถูกใช้โดยคู่ ${other.match_code} (${other.category_name} เวลา ${other.start_time}–${other.end_time} น.)`,
        });
      }
    }
  }

  // Peak concurrent capacity check using sweep-line over [startMin, endMin)
  // Avoids false positives across back-to-back matches on different courts
  if (!isOnline && overlappingSameVenueIntervals.length > 0) {
    const events = [];
    for (const iv of overlappingSameVenueIntervals) {
      events.push({ t: iv.start, delta: 1 });
      events.push({ t: iv.end, delta: -1 });
    }
    events.sort((a, b) => a.t - b.t || a.delta - b.delta);
    let active = 0;
    let peakOther = 0;
    for (const ev of events) {
      active += ev.delta;
      if (active > peakOther) peakOther = active;
    }
    if (peakOther >= effectiveMaxCourts) {
      conflicts.push({
        code: 'MAX_CONCURRENT_COURTS',
        message: `${category.sport_name} แข่งพร้อมกันได้สูงสุด ${effectiveMaxCourts} คู่ (ช่วง ${candidate.start_time}–${minToTime(endMin)} น. เต็มแล้ว ${peakOther}/${effectiveMaxCourts} คอร์ต)`,
      });
    }
  }

  // Rule 7: Athlete cross-sport double-booking (T07 — including TBD possible winners!)
  const candFaculties = getPossibleFaculties(candidate, matchMap);
  const candRosterRows = candFaculties.size > 0
    ? db.prepare(`
        SELECT r.faculty_id, a.id AS athlete_id, a.student_id, a.full_name
        FROM rosters r
        JOIN roster_members rm ON rm.roster_id = r.id AND rm.is_active = 1
        JOIN athletes a ON a.id = rm.athlete_id
        WHERE r.category_id = ? AND r.faculty_id IN (${Array.from(candFaculties).map(() => '?').join(',')})
      `).all(candidate.category_id, ...Array.from(candFaculties))
    : [];

  const candAthletesById = new Map(candRosterRows.map((r) => [r.athlete_id, r]));
  const isCandidateConfirmedTeams = Boolean(candidate.home_faculty_id && candidate.away_faculty_id);

  for (const other of sameDateMatches) {
    const os = timeToMin(other.start_time);
    const oe = timeToMin(other.end_time);
    if (os === null || oe === null || oe <= os) continue;
    if (!intervalsOverlap(startMin, endMin, os, oe)) continue;

    const otherFaculties = getPossibleFaculties(other, matchMap);
    if (otherFaculties.size === 0 || candAthletesById.size === 0) continue;

    const otherAthletes = db.prepare(`
      SELECT r.faculty_id, a.id AS athlete_id, a.student_id, a.full_name
      FROM rosters r
      JOIN roster_members rm ON rm.roster_id = r.id AND rm.is_active = 1
      JOIN athletes a ON a.id = rm.athlete_id
      WHERE r.category_id = ? AND r.faculty_id IN (${Array.from(otherFaculties).map(() => '?').join(',')})
    `).all(other.category_id, ...Array.from(otherFaculties));

    for (const oa of otherAthletes) {
      if (candAthletesById.has(oa.athlete_id)) {
        const confirmedBoth = isCandidateConfirmedTeams && Boolean(other.home_faculty_id && other.away_faculty_id);
        const msg = `นักกีฬาชนเวลา: ${oa.full_name} (${oa.student_id}) ลงแข่งคู่ ${other.match_code} (${other.category_name} ${other.start_time}–${other.end_time} น.)`;
        if (confirmedBoth) {
          conflicts.push({
            code: 'ATHLETE_CONFLICT',
            athlete_id: oa.athlete_id,
            student_id: oa.student_id,
            other_match_code: other.match_code,
            message: msg,
          });
        } else {
          warnings.push({
            code: 'POTENTIAL_ATHLETE_CONFLICT',
            athlete_id: oa.athlete_id,
            student_id: oa.student_id,
            other_match_code: other.match_code,
            message: `เตือนคู่ยังไม่ทราบผู้ชนะ (TBD): ${msg}`,
          });
        }
      }
    }
  }

  return { conflicts, warnings };
}

/**
 * Propose the next available conflict-free slot for a match (PRD TIME-01 / T06).
 * Never proposes slots after edition.final_day.
 */
function proposeNextValidSlot(db, candidate) {
  const edition = db.prepare('SELECT * FROM editions LIMIT 1').get();
  const category = db.prepare('SELECT c.*, s.match_duration_min, s.max_concurrent, s.venue_group, s.is_online FROM categories c JOIN sports s ON s.id = c.sport_id WHERE c.id = ?').get(candidate.category_id);
  if (!category) return null;

  const duration = category.match_duration_min || 40;
  const finalDay = edition && isValidDateStr(edition.final_day) ? edition.final_day : null;
  const rawBaseDate = isValidDateStr(candidate.match_date) ? candidate.match_date : '2027-01-21';
  const isFootballFinal = candidate.category_id === 'cat-fb-m' && Number(candidate.round_order) === 4 && Boolean(finalDay);
  const baseDate = isFootballFinal ? finalDay : rawBaseDate;

  if (finalDay && baseDate > finalDay) return null;

  const isOnline = Boolean(category.is_online);
  let targetVenueId = candidate.venue_id || null;
  let venue = targetVenueId ? db.prepare('SELECT * FROM venues WHERE id = ?').get(targetVenueId) : null;
  let venueAdjusted = false;
  if (!isOnline && (!venue || venue.is_online || venue.venue_group !== category.venue_group)) {
    venue = db.prepare(`
      SELECT * FROM venues
      WHERE venue_group = ? AND is_online = 0
      ORDER BY CASE WHEN booking_status = 'approved' THEN 0 ELSE 1 END, id ASC
      LIMIT 1
    `).get(category.venue_group) || null;
    if (venue) {
      targetVenueId = venue.id;
      venueAdjusted = true;
    }
  }

  const maxCourts = !isOnline && venue && Number(venue.courts_count) > 0
    ? Math.min(Math.max(1, Number(category.max_concurrent) || 1), Number(venue.courts_count))
    : Math.max(1, Number(category.max_concurrent) || 1);

  const parsedStart = timeToMin(candidate.start_time);
  const baseStart = parsedStart !== null ? parsedStart : (isWeekend(baseDate) ? 9 * 60 : 17 * 60);

  for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
    const dateStr = addDaysToDate(baseDate, dayOffset);
    if (finalDay && dateStr > finalDay) break;
    if (isFootballFinal && dateStr !== finalDay) break;

    const startFloor = isWeekend(dateStr) ? 9 * 60 : 17 * 60;
    const firstMin = dayOffset === 0 ? Math.max(startFloor, baseStart) : startFloor;

    for (let t = firstMin; t + duration <= 21 * 60; t += 15) {
      for (let court = 1; court <= maxCourts; court++) {
        const probe = {
          ...candidate,
          venue_id: targetVenueId,
          match_date: dateStr,
          start_time: minToTime(t),
          end_time: minToTime(t + duration),
          court_no: court,
        };
        const check = checkScheduleConflicts(db, probe);
        if (check.conflicts.length === 0) {
          const proposal = {
            match_date: dateStr,
            start_time: probe.start_time,
            end_time: probe.end_time,
            court_no: court,
            warnings: check.warnings,
          };
          if (venueAdjusted) proposal.venue_id = targetVenueId;
          return proposal;
        }
      }
    }
  }
  return null;
}

/**
 * Generate a 4-to-8 team single-elimination bracket with 3rd place match & Final (PRD DRAW-01 / T05).
 * Supports 4..8 teams without dropping any team, uses correct byes for 5/6/7, and explicit physical draw for 7.
 * Never deletes matches that are already live, finished, scored, submitted, approved, or frozen.
 */
function generateManualDraw(db, categoryId, orderedFacultyIds, byeFacultyId, venueId, baseDate = '2027-01-21') {
  if (!Array.isArray(orderedFacultyIds) || orderedFacultyIds.some((f) => typeof f !== 'string' || !f.trim())) {
    const err = new Error('กรุณาระบุรายชื่อรหัสคณะที่ถูกต้องสำหรับจัดสายการแข่งขัน');
    err.statusCode = 400;
    throw err;
  }
  const cleanFacultyIds = orderedFacultyIds.map((f) => f.trim());
  const unique = new Set(cleanFacultyIds);
  if (unique.size !== cleanFacultyIds.length) {
    const err = new Error('พบคณะซ้ำในสายการแข่งขัน กรุณาตรวจสอบผลจับสลาก');
    err.statusCode = 400;
    throw err;
  }
  const n = cleanFacultyIds.length;
  if (n < 4 || n > 8) {
    const err = new Error('รองรับการจัดสายรอบทดลองตั้งแต่ 4 ถึง 8 คณะ (กรณีมาตรฐาน 7 คณะได้ Bye 1 ทีม รวม 7 แมตช์)');
    err.statusCode = 400;
    throw err;
  }
  if (!isValidDateStr(baseDate)) {
    const err = new Error('รูปแบบวันที่เริ่มต้นไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)');
    err.statusCode = 400;
    throw err;
  }

  const edition = db.prepare('SELECT * FROM editions LIMIT 1').get();
  const cat = db.prepare('SELECT c.*, s.match_duration_min, s.rest_min, s.max_concurrent, s.venue_group, s.is_online FROM categories c JOIN sports s ON s.id = c.sport_id WHERE c.id = ?').get(categoryId);
  if (!cat) {
    const err = new Error('ไม่พบประเภทกีฬาที่เลือก');
    err.statusCode = 404;
    throw err;
  }

  const isOnline = Boolean(cat.is_online);
  let targetVenueRow = null;
  if (venueId) {
    targetVenueRow = db.prepare('SELECT * FROM venues WHERE id = ?').get(venueId) || null;
    if (!isOnline && (!targetVenueRow || targetVenueRow.is_online || targetVenueRow.venue_group !== cat.venue_group)) {
      const err = new Error('สนามที่เลือกไม่ตรงกับกลุ่มสนามของประเภทกีฬานี้');
      err.statusCode = 400;
      throw err;
    }
  } else {
    targetVenueRow = db.prepare(`
      SELECT * FROM venues
      WHERE venue_group = ? ${isOnline ? '' : 'AND is_online = 0'}
      ORDER BY CASE WHEN booking_status = 'approved' THEN 0 ELSE 1 END, id ASC
      LIMIT 1
    `).get(cat.venue_group) || null;
  }
  const targetVenue = targetVenueRow ? targetVenueRow.id : null;
  const maxCourts = !isOnline && targetVenueRow && Number(targetVenueRow.courts_count) > 0
    ? Math.min(Math.max(1, Number(cat.max_concurrent) || 1), Number(targetVenueRow.courts_count))
    : Math.max(1, Number(cat.max_concurrent) || 1);

  // Protect any live, played, scored, submitted, approved, or frozen matches from deletion!
  const protectedCount = db.prepare(`
    SELECT COUNT(*) AS cnt
    FROM matches
    WHERE category_id = ?
      AND (
        status IN ('live', 'finished')
        OR result_status IN ('live_unverified', 'submitted', 'approved')
        OR home_score IS NOT NULL
        OR away_score IS NOT NULL
        OR winner_faculty_id IS NOT NULL
        OR is_frozen = 1
      )
  `).get(categoryId).cnt;
  if (protectedCount > 0) {
    const err = new Error('ประเภทนี้มีแมตช์ที่กำลังแข่ง แข่งจบแล้ว พักผล หรือรับรองผลแล้ว ไม่สามารถล้างสายจัดใหม่ทับได้');
    err.statusCode = 409;
    throw err;
  }

  // Build single-elimination blueprint for 4..8 teams (always N matches: N-3 QFs + 2 SFs + 3rd + Final)
  const specs = [];
  let primaryBye = null;
  let byeList = [];

  if (n === 4) {
    specs.push(
      { key: 'sf1', roundName: 'รอบรองชนะเลิศ', roundOrder: 2, slotIndex: 1, home: cleanFacultyIds[0], away: cleanFacultyIds[1], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'sf2', roundName: 'รอบรองชนะเลิศ', roundOrder: 2, slotIndex: 2, home: cleanFacultyIds[2], away: cleanFacultyIds[3], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: '3rd', roundName: 'ชิงอันดับ 3', roundOrder: 3, slotIndex: 1, home: null, away: null, homeSrc: 'sf1', homeOut: 'loser', awaySrc: 'sf2', awayOut: 'loser' },
      { key: 'fin', roundName: 'รอบชิงชนะเลิศ', roundOrder: 4, slotIndex: 1, home: null, away: null, homeSrc: 'sf1', homeOut: 'winner', awaySrc: 'sf2', awayOut: 'winner' }
    );
  } else if (n === 5) {
    // 5 teams: 1 QF (2 teams) + 3 Byes into SF + 2 SF + 3rd + Final = 5 matches
    primaryBye = byeFacultyId && unique.has(byeFacultyId) ? byeFacultyId : cleanFacultyIds[4];
    const others = cleanFacultyIds.filter((f) => f !== primaryBye);
    const bye2 = others[2];
    const bye3 = others[3];
    byeList = [primaryBye, bye2, bye3];
    specs.push(
      { key: 'qf1', roundName: 'รอบแรก (ก่อนรองชนะเลิศ)', roundOrder: 1, slotIndex: 1, home: others[0], away: others[1], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'sf1', roundName: 'รอบรองชนะเลิศ', roundOrder: 2, slotIndex: 1, home: null, away: primaryBye, homeSrc: 'qf1', homeOut: 'winner', awaySrc: null, awayOut: null },
      { key: 'sf2', roundName: 'รอบรองชนะเลิศ', roundOrder: 2, slotIndex: 2, home: bye2, away: bye3, homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: '3rd', roundName: 'ชิงอันดับ 3', roundOrder: 3, slotIndex: 1, home: null, away: null, homeSrc: 'sf1', homeOut: 'loser', awaySrc: 'sf2', awayOut: 'loser' },
      { key: 'fin', roundName: 'รอบชิงชนะเลิศ', roundOrder: 4, slotIndex: 1, home: null, away: null, homeSrc: 'sf1', homeOut: 'winner', awaySrc: 'sf2', awayOut: 'winner' }
    );
  } else if (n === 6) {
    // 6 teams: 2 QF (4 teams) + 2 Byes into SF + 2 SF + 3rd + Final = 6 matches
    primaryBye = byeFacultyId && unique.has(byeFacultyId) ? byeFacultyId : cleanFacultyIds[5];
    const others = cleanFacultyIds.filter((f) => f !== primaryBye);
    const bye2 = others[4];
    byeList = [primaryBye, bye2];
    specs.push(
      { key: 'qf1', roundName: 'รอบแรก (ก่อนรองชนะเลิศ)', roundOrder: 1, slotIndex: 1, home: others[0], away: others[1], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'qf2', roundName: 'รอบแรก (ก่อนรองชนะเลิศ)', roundOrder: 1, slotIndex: 2, home: others[2], away: others[3], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'sf1', roundName: 'รอบรองชนะเลิศ', roundOrder: 2, slotIndex: 1, home: null, away: primaryBye, homeSrc: 'qf1', homeOut: 'winner', awaySrc: null, awayOut: null },
      { key: 'sf2', roundName: 'รอบรองชนะเลิศ', roundOrder: 2, slotIndex: 2, home: null, away: bye2, homeSrc: 'qf2', homeOut: 'winner', awaySrc: null, awayOut: null },
      { key: '3rd', roundName: 'ชิงอันดับ 3', roundOrder: 3, slotIndex: 1, home: null, away: null, homeSrc: 'sf1', homeOut: 'loser', awaySrc: 'sf2', awayOut: 'loser' },
      { key: 'fin', roundName: 'รอบชิงชนะเลิศ', roundOrder: 4, slotIndex: 1, home: null, away: null, homeSrc: 'sf1', homeOut: 'winner', awaySrc: 'sf2', awayOut: 'winner' }
    );
  } else if (n === 7) {
    // Explicit 7-team physical draw (PRD DRAW-01 / T05): 3 QF (6 teams) + 1 Bye into SF1 + 2 SF + 3rd + Final = 7 matches
    primaryBye = byeFacultyId && unique.has(byeFacultyId) ? byeFacultyId : cleanFacultyIds[6];
    const playing = cleanFacultyIds.filter((f) => f !== primaryBye);
    byeList = [primaryBye];
    specs.push(
      { key: 'qf1', roundName: 'รอบแรก (ก่อนรองชนะเลิศ)', roundOrder: 1, slotIndex: 1, home: playing[0], away: playing[1], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'qf2', roundName: 'รอบแรก (ก่อนรองชนะเลิศ)', roundOrder: 1, slotIndex: 2, home: playing[2], away: playing[3], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'qf3', roundName: 'รอบแรก (ก่อนรองชนะเลิศ)', roundOrder: 1, slotIndex: 3, home: playing[4], away: playing[5], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'sf1', roundName: 'รอบรองชนะเลิศ', roundOrder: 2, slotIndex: 1, home: null, away: primaryBye, homeSrc: 'qf1', homeOut: 'winner', awaySrc: null, awayOut: null },
      { key: 'sf2', roundName: 'รอบรองชนะเลิศ', roundOrder: 2, slotIndex: 2, home: null, away: null, homeSrc: 'qf2', homeOut: 'winner', awaySrc: 'qf3', awayOut: 'winner' },
      { key: '3rd', roundName: 'ชิงอันดับ 3', roundOrder: 3, slotIndex: 1, home: null, away: null, homeSrc: 'sf1', homeOut: 'loser', awaySrc: 'sf2', awayOut: 'loser' },
      { key: 'fin', roundName: 'รอบชิงชนะเลิศ', roundOrder: 4, slotIndex: 1, home: null, away: null, homeSrc: 'sf1', homeOut: 'winner', awaySrc: 'sf2', awayOut: 'winner' }
    );
  } else {
    // 8 teams: 4 QF + 2 SF + 3rd + Final = 8 matches (0 byes)
    specs.push(
      { key: 'qf1', roundName: 'รอบแรก (ก่อนรองชนะเลิศ)', roundOrder: 1, slotIndex: 1, home: cleanFacultyIds[0], away: cleanFacultyIds[1], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'qf2', roundName: 'รอบแรก (ก่อนรองชนะเลิศ)', roundOrder: 1, slotIndex: 2, home: cleanFacultyIds[2], away: cleanFacultyIds[3], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'qf3', roundName: 'รอบแรก (ก่อนรองชนะเลิศ)', roundOrder: 1, slotIndex: 3, home: cleanFacultyIds[4], away: cleanFacultyIds[5], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'qf4', roundName: 'รอบแรก (ก่อนรองชนะเลิศ)', roundOrder: 1, slotIndex: 4, home: cleanFacultyIds[6], away: cleanFacultyIds[7], homeSrc: null, homeOut: null, awaySrc: null, awayOut: null },
      { key: 'sf1', roundName: 'รอบรองชนะเลิศ', roundOrder: 2, slotIndex: 1, home: null, away: null, homeSrc: 'qf1', homeOut: 'winner', awaySrc: 'qf2', awayOut: 'winner' },
      { key: 'sf2', roundName: 'รอบรองชนะเลิศ', roundOrder: 2, slotIndex: 2, home: null, away: null, homeSrc: 'qf3', homeOut: 'winner', awaySrc: 'qf4', awayOut: 'winner' },
      { key: '3rd', roundName: 'ชิงอันดับ 3', roundOrder: 3, slotIndex: 1, home: null, away: null, homeSrc: 'sf1', homeOut: 'loser', awaySrc: 'sf2', awayOut: 'loser' },
      { key: 'fin', roundName: 'รอบชิงชนะเลิศ', roundOrder: 4, slotIndex: 1, home: null, away: null, homeSrc: 'sf1', homeOut: 'winner', awaySrc: 'sf2', awayOut: 'winner' }
    );
  }

  const now = new Date().toISOString();
  const prefix = categoryId.replace('cat-', '').toUpperCase();
  const dur = Math.max(15, Number(cat.match_duration_min) || 45);
  const restMin = Math.max(0, Number(cat.rest_min) || 15);
  const finalDay = edition && isValidDateStr(edition.final_day) ? edition.final_day : null;
  const idPrefix = `m-${categoryId.replace('cat-', '')}-${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 4)}`;

  // Assign monotonically ordered target days across rounds, staying <= final_day when baseDate <= final_day
  const presentRounds = [...new Set(specs.map((s) => s.roundOrder))].sort((a, b) => a - b);
  const maxSpanDays = finalDay && baseDate <= finalDay
    ? Math.max(0, diffDays(baseDate, finalDay))
    : Math.max(0, presentRounds.length - 1);
  const roundDayOffset = new Map();
  for (let i = 0; i < presentRounds.length; i++) {
    const offset = presentRounds.length <= 1
      ? 0
      : (maxSpanDays >= presentRounds.length - 1
        ? i
        : Math.floor((i * maxSpanDays) / (presentRounds.length - 1)));
    roundDayOffset.set(presentRounds[i], offset);
  }

  const ins = db.prepare(`
    INSERT INTO matches (id, edition_id, category_id, match_code, round_name, round_order, slot_index, home_faculty_id, away_faculty_id, home_source_match_id, home_source_outcome, away_source_match_id, away_source_outcome, venue_id, court_no, match_date, start_time, end_time, schedule_status, status, live_events_json, checkin_json, result_status, result_version, is_frozen, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'scheduled', '[]', '{}', 'none', 1, 0, ?)
  `);

  const created = [];
  const scheduledByKey = new Map();
  const scheduledInDraw = [];

  db.exec('SAVEPOINT generate_manual_draw');
  try {
    db.prepare('DELETE FROM matches WHERE category_id = ?').run(categoryId);

    for (let idx = 0; idx < specs.length; idx++) {
      const spec = specs[idx];
      const matchId = `${idPrefix}-${spec.key}`;
      const matchCode = `${prefix}-${String(idx + 1).padStart(2, '0')}`;
      const homeSrcId = spec.homeSrc ? scheduledByKey.get(spec.homeSrc).id : null;
      const awaySrcId = spec.awaySrc ? scheduledByKey.get(spec.awaySrc).id : null;

      let targetDate = addDaysToDate(baseDate, roundDayOffset.get(spec.roundOrder) || 0);
      if (categoryId === 'cat-fb-m' && spec.roundOrder === 4 && finalDay) {
        targetDate = finalDay;
      }

      const upstreamScheduled = [spec.homeSrc, spec.awaySrc]
        .filter(Boolean)
        .map((k) => scheduledByKey.get(k))
        .filter(Boolean);
      for (const up of upstreamScheduled) {
        if (targetDate < up.match_date) targetDate = up.match_date;
      }
      // Keep Final at or after 3rd-place match when both are in the draw
      if (spec.key === 'fin' && scheduledByKey.has('3rd')) {
        const m3 = scheduledByKey.get('3rd');
        if (targetDate < m3.match_date) targetDate = m3.match_date;
      }

      const computeMinStart = (dateStr, withRest) => {
        let floor = isWeekend(dateStr) ? 9 * 60 : 17 * 60;
        for (const up of upstreamScheduled) {
          if (up.match_date === dateStr) {
            floor = Math.max(floor, up.endMin + (withRest ? restMin : 0));
          }
        }
        if (spec.key === 'fin' && scheduledByKey.has('3rd')) {
          const m3 = scheduledByKey.get('3rd');
          if (m3.match_date === dateStr) {
            floor = Math.max(floor, m3.endMin + (withRest ? restMin : 0));
          }
        }
        return floor;
      };

      let chosen = null;
      // Pass 1: try to find a genuinely conflict-free draft slot on targetDate (with rest, then without rest)
      for (const withRest of [true, false]) {
        if (chosen) break;
        const firstMin = computeMinStart(targetDate, withRest);
        for (let t = firstMin; t + dur <= 21 * 60; t += 15) {
          for (let court = 1; court <= maxCourts; court++) {
            const probe = {
              id: matchId,
              category_id: categoryId,
              round_order: spec.roundOrder,
              home_faculty_id: spec.home,
              away_faculty_id: spec.away,
              home_source_match_id: homeSrcId,
              away_source_match_id: awaySrcId,
              venue_id: targetVenue,
              court_no: court,
              match_date: targetDate,
              start_time: minToTime(t),
              end_time: minToTime(t + dur),
            };
            const check = checkScheduleConflicts(db, probe);
            if (check.conflicts.length === 0) {
              chosen = { match_date: targetDate, startMin: t, endMin: t + dur, court_no: court };
              break;
            }
          }
          if (chosen) break;
        }
      }

      // Pass 2: fallback to earliest ordered non-overlapping draft slot within this draw (never fail draft generation)
      if (!chosen) {
        let probeDate = targetDate;
        for (let extraDay = 0; extraDay < 7 && !chosen; extraDay++) {
          if (extraDay > 0) {
            const nextDate = addDaysToDate(targetDate, extraDay);
            if (categoryId === 'cat-fb-m' && spec.roundOrder === 4 && finalDay && nextDate !== finalDay) break;
            probeDate = nextDate;
          }
          const firstMin = computeMinStart(probeDate, false);
          for (let t = firstMin; t + dur <= 23 * 60 + 59; t += 15) {
            for (let court = 1; court <= maxCourts; court++) {
              const localCollision = scheduledInDraw.some(
                (prev) => prev.match_date === probeDate && prev.court_no === court && intervalsOverlap(t, t + dur, prev.startMin, prev.endMin)
              );
              if (!localCollision) {
                chosen = { match_date: probeDate, startMin: t, endMin: t + dur, court_no: court };
                break;
              }
            }
            if (chosen) break;
          }
        }
      }

      if (!chosen) {
        const fallbackStart = Math.min(23 * 60 + 59 - dur, computeMinStart(targetDate, false));
        chosen = { match_date: targetDate, startMin: fallbackStart, endMin: fallbackStart + dur, court_no: 1 };
      }

      ins.run(
        matchId,
        edition.id,
        categoryId,
        matchCode,
        spec.roundName,
        spec.roundOrder,
        spec.slotIndex,
        spec.home,
        spec.away,
        homeSrcId,
        spec.homeOut,
        awaySrcId,
        spec.awayOut,
        targetVenue,
        chosen.court_no,
        chosen.match_date,
        minToTime(chosen.startMin),
        minToTime(chosen.endMin),
        now
      );

      const placed = { id: matchId, ...chosen };
      scheduledByKey.set(spec.key, placed);
      scheduledInDraw.push(placed);
      created.push(matchId);
    }

    db.prepare('UPDATE categories SET draw_confirmed = 1, bye_faculty_id = ? WHERE id = ?').run(primaryBye, categoryId);
    db.exec('RELEASE SAVEPOINT generate_manual_draw');
  } catch (err) {
    try { db.exec('ROLLBACK TO SAVEPOINT generate_manual_draw'); } catch {}
    try { db.exec('RELEASE SAVEPOINT generate_manual_draw'); } catch {}
    throw err;
  }

  return {
    bye_faculty_id: primaryBye,
    bye_faculty_ids: byeList,
    match_count: created.length,
    match_ids: created,
  };
}

/**
 * Advance downstream bracket matches when a match is officially approved (never if frozen!).
 */
function advanceBracket(db, matchId) {
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  if (!match || match.result_status !== 'approved' || match.is_frozen) return [];

  const updated = [];
  const dependents = db.prepare('SELECT * FROM matches WHERE home_source_match_id = ? OR away_source_match_id = ?').all(matchId, matchId);
  const now = new Date().toISOString();

  for (const dep of dependents) {
    // PRD CASE-01: Do NOT silently overwrite a match that has already been played/approved!
    if (dep.status === 'finished' || dep.result_status === 'approved') {
      continue;
    }
    let home = dep.home_faculty_id;
    let away = dep.away_faculty_id;
    if (dep.home_source_match_id === matchId) {
      home = dep.home_source_outcome === 'winner' ? match.winner_faculty_id : match.loser_faculty_id;
    }
    if (dep.away_source_match_id === matchId) {
      away = dep.away_source_outcome === 'winner' ? match.winner_faculty_id : match.loser_faculty_id;
    }
    db.prepare('UPDATE matches SET home_faculty_id = ?, away_faculty_id = ?, updated_at = ? WHERE id = ?').run(home, away, now, dep.id);
    updated.push(dep.id);
  }
  return updated;
}

/**
 * Compute official medals & overall trophy points (PRD AWARD-01: count approved results ONCE, separate contests).
 */
function computeStandings(db) {
  const edition = db.prepare('SELECT * FROM editions LIMIT 1').get();
  const faculties = db.prepare('SELECT * FROM faculties ORDER BY id').all();

  const board = new Map();
  for (const f of faculties) {
    board.set(f.id, {
      faculty_id: f.id,
      code: f.code,
      name: f.name,
      short_name: f.short_name,
      color_name: f.color_name,
      color_hex: f.color_hex,
      gold: 0,
      silver: 0,
      bronze: 0,
      total_medals: 0,
      points: 0,
      breakdown: [],
    });
  }

  // Only APPROVED, NON-FROZEN Final (round_order=4) and 3rd-place (round_order=3) matches count!
  const medalMatches = db.prepare(`
    SELECT m.*, c.full_name AS category_name, s.name AS sport_name
    FROM matches m
    JOIN categories c ON c.id = m.category_id
    JOIN sports s ON s.id = c.sport_id
    WHERE m.result_status = 'approved' AND m.is_frozen = 0 AND m.round_order IN (3, 4)
  `).all();

  const seenCategoryMedals = new Set(); // Guarantees each category medal is counted ONCE (T08!)
  const gPts = edition?.points_formula_enabled ? edition.gold_points : 0;
  const sPts = edition?.points_formula_enabled ? edition.silver_points : 0;
  const bPts = edition?.points_formula_enabled ? edition.bronze_points : 0;

  for (const m of medalMatches) {
    if (m.round_order === 4) {
      const goldKey = `${m.category_id}:gold`;
      const silverKey = `${m.category_id}:silver`;
      if (m.winner_faculty_id && !seenCategoryMedals.has(goldKey) && board.has(m.winner_faculty_id)) {
        seenCategoryMedals.add(goldKey);
        const row = board.get(m.winner_faculty_id);
        row.gold += 1;
        row.total_medals += 1;
        row.points += gPts;
        row.breakdown.push({ category: m.category_name, medal: 'ทอง', points: gPts, match_code: m.match_code, result_version: m.result_version });
      }
      if (m.loser_faculty_id && !seenCategoryMedals.has(silverKey) && board.has(m.loser_faculty_id)) {
        seenCategoryMedals.add(silverKey);
        const row = board.get(m.loser_faculty_id);
        row.silver += 1;
        row.total_medals += 1;
        row.points += sPts;
        row.breakdown.push({ category: m.category_name, medal: 'เงิน', points: sPts, match_code: m.match_code, result_version: m.result_version });
      }
    } else if (m.round_order === 3) {
      const bronzeKey = `${m.category_id}:bronze`;
      if (m.winner_faculty_id && !seenCategoryMedals.has(bronzeKey) && board.has(m.winner_faculty_id)) {
        seenCategoryMedals.add(bronzeKey);
        const row = board.get(m.winner_faculty_id);
        row.bronze += 1;
        row.total_medals += 1;
        row.points += bPts;
        row.breakdown.push({ category: m.category_name, medal: 'ทองแดง', points: bPts, match_code: m.match_code, result_version: m.result_version });
      }
    }
  }

  const rows = Array.from(board.values());
  const byMedals = [...rows].sort((a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze);
  const byPoints = [...rows].sort((a, b) => b.points - a.points || b.gold - a.gold);

  // Detect ties at top or anywhere (PRD: never break tie alphabetically!)
  const tieDetected = Boolean(
    edition?.points_formula_enabled &&
    byPoints.length >= 2 &&
    byPoints[0].points > 0 &&
    byPoints[0].points === byPoints[1].points
  );

  // Assign ranks with proper shared rank on ties
  let prevPts = null;
  let rank = 0;
  for (let i = 0; i < byPoints.length; i++) {
    if (byPoints[i].points !== prevPts) {
      rank = i + 1;
      prevPts = byPoints[i].points;
    }
    byPoints[i].points_rank = rank;
  }

  return {
    formula_enabled: Boolean(edition?.points_formula_enabled),
    formula_version: edition?.formula_version || 'รอหลักเกณฑ์',
    gold_points: edition?.gold_points ?? 5,
    silver_points: edition?.silver_points ?? 3,
    bronze_points: edition?.bronze_points ?? 1,
    tie_detected: tieDetected,
    tie_note: tieDetected ? 'พบคะแนนสะสมเท่ากันในอันดับนำ — ส่งฝ่ายกีฬาตรวจตามระเบียบ ห้ามใช้ลำดับตัวอักษรตัดสิน' : '',
    medal_table: byMedals,
    points_table: byPoints,
    note: 'คำนวณจากผลกีฬาที่รับรองทางการแล้วเท่านั้น (ไม่นำคะแนนประกวดเชียร์ลีดเดอร์หรือพาเหรดมารวมในถ้วยกีฬา)',
  };
}

/**
 * Compute contest results (Cheerleader & Parade) using canonical scores ONCE (T09).
 */
function computeContestStandings(db, contestId, includeUnapproved = false) {
  const contest = db.prepare('SELECT * FROM contests WHERE id = ?').get(contestId);
  if (!contest) return null;
  if (!includeUnapproved && contest.status !== 'approved') {
    return { contest, published: false, standings: [], pending_duplicates: [] };
  }

  const faculties = db.prepare('SELECT * FROM faculties').all();
  const facMap = new Map(faculties.map((f) => [f.id, f]));

  const scores = db.prepare("SELECT * FROM contest_scores WHERE contest_id = ? AND status = 'submitted'").all(contestId);
  const pendingDuplicates = scores.filter((s) => s.reconcile_status === 'duplicate_pending');
  const canonical = scores.filter((s) => s.is_canonical === 1 && s.total_score !== null);

  const agg = new Map();
  for (const s of canonical) {
    if (!agg.has(s.faculty_id)) {
      const f = facMap.get(s.faculty_id);
      agg.set(s.faculty_id, {
        faculty_id: s.faculty_id,
        faculty_name: f?.name || s.faculty_id,
        short_name: f?.short_name || s.faculty_id,
        color_name: f?.color_name || '',
        color_hex: f?.color_hex || '#666',
        total_score: 0,
        judge_count: 0,
        channels: [],
      });
    }
    const row = agg.get(s.faculty_id);
    row.total_score += Number(s.total_score);
    row.judge_count += 1;
    row.channels.push(s.channel);
  }

  const standings = Array.from(agg.values())
    .map((r) => ({ ...r, avg_score: r.judge_count ? Number((r.total_score / r.judge_count).toFixed(2)) : 0 }))
    .sort((a, b) => b.total_score - a.total_score);

  return {
    contest: { ...contest, criteria: JSON.parse(contest.criteria_json) },
    published: contest.status === 'approved',
    standings,
    pending_duplicates: pendingDuplicates,
  };
}

module.exports = {
  timeToMin,
  minToTime,
  addMinutesToTime,
  checkScheduleConflicts,
  proposeNextValidSlot,
  generateManualDraw,
  advanceBracket,
  computeStandings,
  computeContestStandings,
};

})();modules["services/competition"]=module.exports;}

{const module={};(function(){
'use strict';

const crypto = require('node:crypto');
const { createNotification } = require('../auth');

const DEFAULT_SPORT_WINDOWS = {
  'sp-football': { open_before_min: 60, close_before_min: 15 },
  'sp-basketball': { open_before_min: 45, close_before_min: 10 },
  'sp-volleyball': { open_before_min: 45, close_before_min: 10 },
  'sp-badminton': { open_before_min: 30, close_before_min: 5 },
  'sp-tt': { open_before_min: 30, close_before_min: 5 },
  'sp-petanque': { open_before_min: 30, close_before_min: 5 },
  'sp-esports': { open_before_min: 30, close_before_min: 10 },
};

const PASS_CODE_MAX_ATTEMPTS = 5;
const PASS_CODE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function toBangkokIso(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  const shifted = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 19) + '+07:00';
}

function parseTimestampMs(ts) {
  if (!ts) return null;
  const str = String(ts).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(str)) {
    const ms = Date.parse(`${str}:00+07:00`);
    return Number.isNaN(ms) ? null : ms;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(str)) {
    const ms = Date.parse(`${str}+07:00`);
    return Number.isNaN(ms) ? null : ms;
  }
  const ms = Date.parse(str);
  return Number.isNaN(ms) ? null : ms;
}

function normalizeBangkokTimestamp(ts) {
  const ms = parseTimestampMs(ts);
  if (ms === null) return null;
  return toBangkokIso(new Date(ms));
}

function computeDefaultPassExpiry(db) {
  const edition = db.prepare('SELECT final_day FROM editions LIMIT 1').get();
  const baseDate = edition?.final_day && /^\d{4}-\d{2}-\d{2}$/.test(edition.final_day)
    ? edition.final_day
    : '2027-01-24';
  const d = new Date(`${baseDate}T23:59:59+07:00`);
  // Keep access for post-event results and allow archived demo data to be tried locally.
  const futureMs = Math.max(d.getTime() + 60 * 24 * 60 * 60 * 1000, Date.now() + 90 * 24 * 60 * 60 * 1000);
  return toBangkokIso(new Date(futureMs));
}

function generateQrToken() {
  return `CKP1.${crypto.randomBytes(24).toString('base64url')}`;
}

function generatePortalToken() {
  return crypto.randomBytes(24).toString('base64url');
}

function generateAccessCode6() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

function hashAccessCode(code, salt) {
  return crypto.createHmac('sha256', salt).update(String(code)).digest('hex');
}

function verifyAccessCodeHash(code, salt, expectedHash) {
  const actual = hashAccessCode(code, salt);
  const a = Buffer.from(actual, 'hex');
  const b = Buffer.from(String(expectedHash || ''), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function generateSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function createAthleteNotification(db, payload) {
  const id = `antf-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO athlete_notifications (id, edition_id, person_id, athlete_id, kind, title, message, match_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id,
    payload.edition_id || db.prepare('SELECT id FROM editions LIMIT 1').get()?.id || 'ed-2569',
    payload.person_id,
    payload.athlete_id,
    payload.kind || 'info',
    payload.title,
    payload.message,
    payload.match_id || null,
    now
  );
  return id;
}

function ensurePersonForAthlete(db, athlete) {
  if (!athlete) return null;
  const now = new Date().toISOString();
  let person = db.prepare('SELECT * FROM persons WHERE edition_id = ? AND student_id = ?').get(athlete.edition_id, athlete.student_id);
  if (!person) {
    const personId = `per-${athlete.edition_id}-${athlete.student_id}`;
    db.prepare(`
      INSERT OR IGNORE INTO persons (id, edition_id, student_id, full_name, faculty_id, photo_url, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, NULL, ?, ?)
    `).run(personId, athlete.edition_id, athlete.student_id, athlete.full_name, athlete.faculty_id, athlete.created_at || now, now);
    person = db.prepare('SELECT * FROM persons WHERE edition_id = ? AND student_id = ?').get(athlete.edition_id, athlete.student_id);
  } else if (person.full_name !== athlete.full_name || person.faculty_id !== athlete.faculty_id) {
    db.prepare('UPDATE persons SET full_name = ?, faculty_id = ?, updated_at = ? WHERE id = ?').run(
      athlete.full_name, athlete.faculty_id, now, person.id
    );
    person = db.prepare('SELECT * FROM persons WHERE id = ?').get(person.id);
  }

  const roleId = `pr-${person.id}-athlete`;
  db.prepare(`
    INSERT OR IGNORE INTO person_roles (id, edition_id, person_id, role_type, athlete_id, faculty_id, status, created_at, updated_at)
    VALUES (?, ?, ?, 'athlete', ?, ?, 'active', ?, ?)
  `).run(roleId, athlete.edition_id, person.id, athlete.id, athlete.faculty_id, now, now);

  return person;
}

function countApprovedRostersForAthlete(db, athleteId) {
  const row = db.prepare(`
    SELECT COUNT(DISTINCT r.id) AS cnt
    FROM roster_members rm
    JOIN rosters r ON r.id = rm.roster_id
    WHERE rm.athlete_id = ? AND rm.is_active = 1 AND r.status = 'approved'
  `).get(athleteId);
  return row ? row.cnt : 0;
}

function getApprovedCategoriesForAthlete(db, athleteId) {
  return db.prepare(`
    SELECT r.id AS roster_id, r.version AS roster_version, r.category_id, c.full_name AS category_name,
           c.sport_id, c.format, s.name AS sport_name, rm.jersey_no, rm.role_in_team
    FROM roster_members rm
    JOIN rosters r ON r.id = rm.roster_id
    JOIN categories c ON c.id = r.category_id
    JOIN sports s ON s.id = c.sport_id
    WHERE rm.athlete_id = ? AND rm.is_active = 1 AND r.status = 'approved'
    ORDER BY c.sport_id, c.id
  `).all(athleteId);
}

/**
 * Sync pass status for one athlete after roster approval/return/replacement or backfill.
 * Guarantees at most ONE persistent active/suspended pass per (edition_id, person_id, 'athlete').
 */
function syncAthletePassEligibility(db, athleteId, actorId = 'system', opts = {}) {
  const athlete = db.prepare('SELECT * FROM athletes WHERE id = ?').get(athleteId);
  if (!athlete) return null;

  const person = ensurePersonForAthlete(db, athlete);
  const approvedCount = countApprovedRostersForAthlete(db, athlete.id);
  const now = new Date().toISOString();

  // Latest pass for this person in this edition
  const latestPass = db.prepare(`
    SELECT * FROM passes
    WHERE edition_id = ? AND person_id = ? AND pass_type = 'athlete'
    ORDER BY pass_version DESC, issued_at DESC
    LIMIT 1
  `).get(athlete.edition_id, person.id);

  if (approvedCount > 0) {
    db.prepare("UPDATE person_roles SET status = 'active', updated_at = ? WHERE edition_id = ? AND person_id = ? AND role_type = 'athlete'").run(
      now, athlete.edition_id, person.id
    );

    if (!latestPass) {
      const passId = `pass-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
      const expiresAt = computeDefaultPassExpiry(db);
      db.prepare(`
        INSERT INTO passes (id, edition_id, person_id, athlete_id, pass_type, status, portal_token, qr_token, pass_version, expires_at, issued_by, issued_at, revoked_at, revoked_reason, updated_at)
        VALUES (?, ?, ?, ?, 'athlete', 'active', ?, ?, 1, ?, ?, ?, NULL, NULL, ?)
      `).run(
        passId, athlete.edition_id, person.id, athlete.id,
        generatePortalToken(), generateQrToken(), expiresAt, actorId, now, now
      );
      if (!opts.silent) {
        createAthleteNotification(db, {
          edition_id: athlete.edition_id,
          person_id: person.id,
          athlete_id: athlete.id,
          kind: 'pass_issued',
          title: 'ออกบัตรนักกีฬาดิจิทัลแล้ว',
          message: 'รายชื่อของคุณได้รับการอนุมัติจากฝ่ายจัดการแข่งขันกีฬา สามารถใช้บัตรใบนี้เช็กอินได้ทุกชนิดกีฬาในงานนี้',
        });
      }
      return db.prepare('SELECT * FROM passes WHERE id = ?').get(passId);
    }

    if (latestPass.status === 'suspended') {
      db.prepare("UPDATE passes SET status = 'active', revoked_reason = NULL, updated_at = ? WHERE id = ?").run(now, latestPass.id);
      if (!opts.silent) {
        createAthleteNotification(db, {
          edition_id: athlete.edition_id,
          person_id: person.id,
          athlete_id: athlete.id,
          kind: 'roster_approved',
          title: 'คืนสิทธิ์การใช้งานบัตรนักกีฬาแล้ว',
          message: 'คุณมีรายชื่อที่ได้รับอนุมัติในงานนี้แล้ว สามารถใช้บัตรเดิมเช็กอินได้ตามปกติ',
        });
      }
      return db.prepare('SELECT * FROM passes WHERE id = ?').get(latestPass.id);
    }

    // Already active (multi-sport!) or manually revoked (preserve manual revocation until explicitly reissued)
    return latestPass;
  }

  // approvedCount === 0 -> suspend active pass if any!
  db.prepare("UPDATE person_roles SET status = 'suspended', updated_at = ? WHERE edition_id = ? AND person_id = ? AND role_type = 'athlete'").run(
    now, athlete.edition_id, person.id
  );
  if (latestPass && latestPass.status === 'active') {
    const reason = opts.suspendReason || 'ไม่มีรายชื่อที่อนุมัติในงานนี้แล้ว (ระงับสิทธิ์บัตรชั่วคราว)';
    db.prepare("UPDATE passes SET status = 'suspended', revoked_reason = ?, updated_at = ? WHERE id = ?").run(reason, now, latestPass.id);
    if (!opts.silent) {
      createAthleteNotification(db, {
        edition_id: athlete.edition_id,
        person_id: person.id,
        athlete_id: athlete.id,
        kind: 'pass_suspended',
        title: 'บัตรนักกีฬาถูกระงับสิทธิ์ชั่วคราว',
        message: reason,
      });
    }
    return db.prepare('SELECT * FROM passes WHERE id = ?').get(latestPass.id);
  }

  return latestPass || null;
}

function syncRosterAthletesPasses(db, rosterId, actorId = 'system', opts = {}) {
  const rows = db.prepare('SELECT athlete_id FROM roster_members WHERE roster_id = ?').all(rosterId);
  const results = [];
  for (const r of rows) {
    results.push(syncAthletePassEligibility(db, r.athlete_id, actorId, opts));
  }
  return results;
}

function computeDefaultWindowForMatch(db, match) {
  if (!match || !match.match_date || !match.start_time) return null;
  const cat = db.prepare('SELECT sport_id FROM categories WHERE id = ?').get(match.category_id);
  const sportId = cat?.sport_id;
  const sportWin = sportId
    ? db.prepare('SELECT * FROM sport_checkin_windows WHERE sport_id = ?').get(sportId)
    : null;
  const def = sportWin || DEFAULT_SPORT_WINDOWS[sportId] || { open_before_min: 30, close_before_min: 10 };
  const startMs = parseTimestampMs(`${match.match_date}T${match.start_time}:00+07:00`);
  if (startMs === null) return null;
  const openMs = startMs - def.open_before_min * 60 * 1000;
  const closeMs = startMs - def.close_before_min * 60 * 1000;
  return {
    open_at: toBangkokIso(new Date(openMs)),
    close_at: toBangkokIso(new Date(closeMs)),
    open_before_min: def.open_before_min,
    close_before_min: def.close_before_min,
  };
}

function ensureMatchWindow(db, match) {
  if (!match) return null;
  let win = db.prepare('SELECT * FROM match_checkin_windows WHERE match_id = ?').get(match.id);
  if (win) return win;
  const computed = computeDefaultWindowForMatch(db, match);
  if (!computed) return null;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO match_checkin_windows (match_id, open_at, close_at, is_override, needs_recheck, manual_override_state, updated_by, updated_at)
    VALUES (?, ?, ?, 0, 0, 'auto', 'system', ?)
  `).run(match.id, computed.open_at, computed.close_at, now);
  return db.prepare('SELECT * FROM match_checkin_windows WHERE match_id = ?').get(match.id);
}

function getMatchWindowState(db, match, nowDate = new Date()) {
  if (!match) return null;
  const cat = db.prepare('SELECT sport_id FROM categories WHERE id = ?').get(match.category_id);
  const sportWin = cat?.sport_id
    ? db.prepare('SELECT * FROM sport_checkin_windows WHERE sport_id = ?').get(cat.sport_id)
    : null;
  const def = sportWin || DEFAULT_SPORT_WINDOWS[cat?.sport_id] || { open_before_min: 30, close_before_min: 10 };
  const win = ensureMatchWindow(db, match);
  if (!win) {
    return {
      match_id: match.id,
      open_at: null,
      close_at: null,
      is_override: false,
      needs_recheck: false,
      manual_override_state: 'auto',
      effective_status: 'unscheduled',
      is_open: false,
      status_label: 'ยังไม่กำหนดเวลาแข่ง',
      sport_default_open_before_min: def.open_before_min,
      sport_default_close_before_min: def.close_before_min,
    };
  }

  const nowMs = nowDate.getTime();
  const openMs = parseTimestampMs(win.open_at);
  const closeMs = parseTimestampMs(win.close_at);

  let effectiveStatus = 'not_open_yet';
  let statusLabel = 'ยังไม่เปิดเช็กอิน';
  if (win.manual_override_state === 'force_closed') {
    effectiveStatus = 'closed_manual';
    statusLabel = 'ปิดรับเช็กอินแล้ว (เจ้าหน้าที่ปิด)';
  } else if (openMs !== null && closeMs !== null) {
    if (nowMs < openMs) {
      effectiveStatus = 'not_open_yet';
      statusLabel = 'ยังไม่ถึงเวลาเปิดเช็กอิน';
    } else if (nowMs > closeMs) {
      effectiveStatus = 'closed_expired';
      statusLabel = 'หมดเวลาเช็กอินแล้ว';
    } else {
      effectiveStatus = 'open';
      statusLabel = 'กำลังเปิดรับเช็กอิน';
    }
  }

  return {
    match_id: match.id,
    open_at: win.open_at,
    close_at: win.close_at,
    is_override: Boolean(win.is_override),
    needs_recheck: Boolean(win.needs_recheck),
    manual_override_state: win.manual_override_state,
    effective_status: effectiveStatus,
    is_open: effectiveStatus === 'open',
    status_label: statusLabel,
    sport_default_open_before_min: def.open_before_min,
    sport_default_close_before_min: def.close_before_min,
    updated_by: win.updated_by,
    updated_at: win.updated_at,
  };
}

function syncMatchWindowOnScheduleChange(db, matchId, actor, reason = 'ปรับตารางแข่งขัน') {
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  if (!match || !match.match_date || !match.start_time) return null;
  const computed = computeDefaultWindowForMatch(db, match);
  if (!computed) return null;
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM match_checkin_windows WHERE match_id = ?').get(match.id);

  if (!existing) {
    db.prepare(`
      INSERT INTO match_checkin_windows (match_id, open_at, close_at, is_override, needs_recheck, manual_override_state, updated_by, updated_at)
      VALUES (?, ?, ?, 0, 0, 'auto', ?, ?)
    `).run(match.id, computed.open_at, computed.close_at, actor?.id || 'system', now);
    return db.prepare('SELECT * FROM match_checkin_windows WHERE match_id = ?').get(match.id);
  }

  if (existing.is_override) {
    // PRD WINDOW-01: Preserve per-match override and flag for recheck!
    db.prepare('UPDATE match_checkin_windows SET needs_recheck = 1, updated_at = ? WHERE match_id = ?').run(now, match.id);
    db.prepare(`
      INSERT INTO match_window_logs (match_id, action, actor_id, actor_name, actor_role, before_open_at, before_close_at, after_open_at, after_close_at, reason, created_at)
      VALUES (?, 'reschedule_keep_override', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      match.id,
      actor?.id || 'system',
      actor?.full_name || 'ระบบ',
      actor?.role || 'system',
      existing.open_at,
      existing.close_at,
      existing.open_at,
      existing.close_at,
      `เลื่อนตารางแข่ง (${reason}) — คงช่วงเวลาเฉพาะแมตช์เดิมไว้และแจ้งเจ้าหน้าที่ตรวจซ้ำ`,
      now
    );
    createNotification(db, {
      target_role: 'field_staff',
      severity: 'warning',
      title: `ตรวจช่วงเวลาเช็กอินใหม่: คู่ ${match.match_code}`,
      message: `คู่ ${match.match_code} มีการเลื่อนเวลาแข่งเป็น ${match.match_date} ${match.start_time} น. แต่ยังใช้ช่วงเวลาเช็กอินเฉพาะแมตช์เดิมอยู่ กรุณาตรวจสอบอีกครั้ง`,
      link_module: 'matches',
      link_entity_id: match.id,
    });
    return db.prepare('SELECT * FROM match_checkin_windows WHERE match_id = ?').get(match.id);
  }

  // Non-overridden: recalculate from sport defaults
  db.prepare(`
    UPDATE match_checkin_windows SET open_at = ?, close_at = ?, needs_recheck = 0, updated_by = ?, updated_at = ?
    WHERE match_id = ?
  `).run(computed.open_at, computed.close_at, actor?.id || 'system', now, match.id);

  if (existing.open_at !== computed.open_at || existing.close_at !== computed.close_at) {
    db.prepare(`
      INSERT INTO match_window_logs (match_id, action, actor_id, actor_name, actor_role, before_open_at, before_close_at, after_open_at, after_close_at, reason, created_at)
      VALUES (?, 'reschedule_recalc', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      match.id,
      actor?.id || 'system',
      actor?.full_name || 'ระบบ',
      actor?.role || 'system',
      existing.open_at,
      existing.close_at,
      computed.open_at,
      computed.close_at,
      `คำนวณช่วงเช็กอินใหม่อัตโนมัติหลังเลื่อนแข่ง (${reason})`,
      now
    );
  }
  return db.prepare('SELECT * FROM match_checkin_windows WHERE match_id = ?').get(match.id);
}

function notifyMatchAthletes(db, matchId, kind, title, message, facultyFilter = null) {
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  if (!match) return 0;
  const faculties = [match.home_faculty_id, match.away_faculty_id].filter(id => id && (!facultyFilter || id === facultyFilter));
  if (!faculties.length) return 0;

  const athletes = db.prepare(`
    SELECT DISTINCT a.id, a.edition_id, a.student_id, a.full_name, a.faculty_id
    FROM rosters r
    JOIN roster_members rm ON rm.roster_id = r.id AND rm.is_active = 1
    JOIN athletes a ON a.id = rm.athlete_id
    WHERE r.category_id = ? AND r.status = 'approved'
      AND r.faculty_id IN (${faculties.map(() => '?').join(',')})
  `).all(match.category_id, ...faculties);

  let sent = 0;
  for (const a of athletes) {
    const person = ensurePersonForAthlete(db, a);
    if (!person) continue;
    createAthleteNotification(db, {
      edition_id: a.edition_id,
      person_id: person.id,
      athlete_id: a.id,
      kind,
      title,
      message,
      match_id: match.id,
    });
    sent += 1;
  }
  return sent;
}

/**
 * Shared strict eligibility evaluation used by BOTH checkin-lookup AND checkin-confirm.
 */
function evaluateAthleteMatchEligibility(db, match, input = {}, nowDate = new Date()) {
  const windowState = getMatchWindowState(db, match, nowDate);
  const qrToken = input.qr_token ? String(input.qr_token).trim() : '';
  const studentId = input.student_id ? String(input.student_id).trim() : '';

  const fail = (reasonCode, reasonTh, extra = {}) => ({
    ok: false,
    reason_code: reasonCode,
    reason_th: reasonTh,
    window_state: windowState,
    ...extra,
  });

  if (!match) {
    return fail('MATCH_NOT_FOUND', 'ไม่พบคู่แข่งขันที่ระบุ');
  }
  if (!match.home_faculty_id || !match.away_faculty_id) {
    return fail('MATCH_TBD', 'คู่แข่งขันนี้ยังไม่ทราบคู่แข่งครบทั้งสองฝั่ง');
  }
  if (match.result_status === 'approved' || match.status === 'finished') {
    return fail('MATCH_FINISHED', 'คู่นี้แข่งขันจบหรือรับรองผลทางการแล้ว ไม่สามารถเช็กอินเพิ่มได้');
  }

  let pass = null;
  let athlete = null;
  let person = null;

  if (qrToken) {
    pass = db.prepare('SELECT * FROM passes WHERE qr_token = ?').get(qrToken);
    if (!pass) {
      return fail('INVALID_QR', 'ไม่พบบัตรนักกีฬา หรือรหัส QR ไม่ถูกต้อง');
    }
    athlete = db.prepare('SELECT * FROM athletes WHERE id = ?').get(pass.athlete_id);
    person = db.prepare('SELECT * FROM persons WHERE id = ?').get(pass.person_id);
  } else if (studentId) {
    athlete = db.prepare('SELECT * FROM athletes WHERE edition_id = ? AND student_id = ?').get(match.edition_id, studentId);
    if (!athlete) {
      return fail('STUDENT_NOT_FOUND', `ไม่พบนักศึกษารหัส ${studentId} ในทะเบียนงานนี้`);
    }
    person = ensurePersonForAthlete(db, athlete);
    pass = db.prepare(`
      SELECT * FROM passes
      WHERE edition_id = ? AND person_id = ? AND pass_type = 'athlete'
      ORDER BY pass_version DESC, issued_at DESC
      LIMIT 1
    `).get(match.edition_id, person.id);
  } else {
    return fail('MISSING_INPUT', 'กรุณาสแกน QR บัตรนักกีฬา หรือระบุรหัสนักศึกษา');
  }

  if (!athlete || !person) {
    return fail('ATHLETE_NOT_FOUND', 'ไม่พบข้อมูลนักกีฬาที่ผูกกับบัตรนี้');
  }

  const faculty = db.prepare('SELECT id, code, name, short_name, color_name, color_hex FROM faculties WHERE id = ?').get(athlete.faculty_id);
  const existingCheckin = db.prepare('SELECT * FROM match_checkins WHERE match_id = ? AND person_id = ?').get(match.id, person.id);

  const baseInfo = {
    athlete: {
      id: athlete.id,
      student_id: athlete.student_id,
      full_name: athlete.full_name,
      faculty_id: athlete.faculty_id,
      year_level: athlete.year_level,
      photo_status: athlete.photo_status,
    },
    person: {
      id: person.id,
      student_id: person.student_id,
      full_name: person.full_name,
    },
    faculty,
    pass: pass
      ? {
          id: pass.id,
          status: pass.status,
          pass_version: pass.pass_version,
          expires_at: pass.expires_at,
          revoked_reason: pass.revoked_reason,
        }
      : null,
    already_checked_in: Boolean(existingCheckin),
    existing_checkin: existingCheckin || null,
  };

  // Manual lookup changes how we identify someone, not their eligibility.
  if (!pass || pass.pass_type !== 'athlete') {
    return fail('NO_ATHLETE_PASS', 'ยังไม่มีบัตรนักกีฬาที่ได้รับอนุมัติสำหรับงานนี้', baseInfo);
  }
  if (pass.edition_id !== match.edition_id) {
    return fail('WRONG_EDITION', 'บัตรนี้เป็นของปีงานอื่น ไม่สามารถใช้ในงานนี้ได้');
  }
  if (pass.status === 'revoked') {
    return fail('PASS_REVOKED', `บัตรใบนี้ถูกยกเลิกหรือออกบัตรใหม่แล้ว (${pass.revoked_reason || 'ห้ามใช้รูปบัตรเดิม'})`, baseInfo);
  }
  if (pass.status !== 'active') {
    return fail('PASS_SUSPENDED', `บัตรใบนี้ถูกระงับสิทธิ์ (${pass.revoked_reason || 'ไม่มีรายการแข่งที่อนุมัติแล้ว'})`, baseInfo);
  }
  const expMs = parseTimestampMs(pass.expires_at);
  if (expMs === null || expMs <= nowDate.getTime()) {
    return fail('PASS_EXPIRED', 'บัตรนักกีฬาหมดอายุแล้ว', baseInfo);
  }

  // Check faculty matches this match
  if (athlete.faculty_id !== match.home_faculty_id && athlete.faculty_id !== match.away_faculty_id) {
    return fail('WRONG_MATCH_FACULTY', `ผิดคู่แข่งขัน: นักกีฬาสังกัดคณะ${faculty?.short_name || athlete.faculty_id} ซึ่งไม่ได้ลงแข่งในคู่ ${match.match_code}`, baseInfo);
  }

  // Check approved roster membership for this match category
  const roster = db.prepare(`
    SELECT r.*, rm.jersey_no, rm.role_in_team
    FROM rosters r
    JOIN roster_members rm ON rm.roster_id = r.id AND rm.is_active = 1
    WHERE r.edition_id = ? AND r.category_id = ? AND r.faculty_id = ? AND rm.athlete_id = ?
  `).get(match.edition_id, match.category_id, athlete.faculty_id, athlete.id);

  if (!roster) {
    return fail('NOT_IN_ROSTER', `ผิดประเภทหรือไม่มีสิทธิ์: นักกีฬาไม่อยู่ในรายชื่อของคณะสำหรับประเภทกีฬานี้`, baseInfo);
  }
  if (roster.status !== 'approved') {
    return fail('ROSTER_NOT_APPROVED', `รายชื่อทีมยังไม่ได้รับการอนุมัติจากฝ่ายกีฬา (สถานะ: ${roster.status})`, baseInfo);
  }
  if (roster.quota_check_status === 'failed') {
    return fail('ROSTER_QUOTA_FAILED', 'รายชื่อทีมไม่ผ่านเกณฑ์โควตา ไม่สามารถเช็กอินได้', baseInfo);
  }

  // Check match lineup if club/staff has created one for this match+faculty
  const lineup = db.prepare('SELECT * FROM match_lineups WHERE match_id = ? AND faculty_id = ?').get(match.id, athlete.faculty_id);
  let lineupEntry = null;
  if (lineup) {
    const entriesCount = db.prepare('SELECT COUNT(*) AS cnt FROM match_lineup_entries WHERE lineup_id = ?').get(lineup.id).cnt;
    lineupEntry = db.prepare('SELECT * FROM match_lineup_entries WHERE lineup_id = ? AND athlete_id = ?').get(lineup.id, athlete.id);
    if (entriesCount > 0 && !lineupEntry) {
      return fail(
        'NOT_IN_MATCH_LINEUP',
        'นักกีฬาไม่มีชื่ออยู่ในรายชื่อตัวจริง/สำรองของแมตช์นี้ (อาจถูกถอดออกจากรายชื่อส่งลงแข่ง)',
        {
          ...baseInfo,
          roster_version: roster.version,
          lineup_version: lineup.lineup_version,
          lineup_status: lineup.status,
        }
      );
    }
  }

  // Check-in window check (note: if already checked in, allow lookup to report already_checked_in cleanly!)
  if (!existingCheckin && !windowState.is_open) {
    const msg = windowState.effective_status === 'not_open_yet'
      ? `อยู่นอกเวลาเช็กอิน: ยังไม่เปิดรับรายงานตัว (เปิดเวลา ${windowState.open_at || '-'})`
      : windowState.effective_status === 'closed_manual'
        ? 'อยู่นอกเวลาเช็กอิน: เจ้าหน้าที่ปิดรับรายงานตัวสำหรับคู่นี้แล้ว'
        : `อยู่นอกเวลาเช็กอิน: หมดเวลาเช็กอินแล้ว (ปิดเวลา ${windowState.close_at || '-'})`;
    return fail('OUTSIDE_CHECKIN_WINDOW', msg, {
      ...baseInfo,
      roster_version: roster.version,
      lineup_version: lineup ? lineup.lineup_version : 0,
      lineup_status: lineup ? lineup.status : 'not_prepared',
      lineup_role: lineupEntry ? lineupEntry.role_type : 'starter',
      jersey_no: lineupEntry?.jersey_no || roster.jersey_no || '',
    });
  }

  return {
    ok: true,
    reason_code: existingCheckin ? 'ALREADY_CHECKED_IN' : 'ELIGIBLE',
    reason_th: existingCheckin
      ? 'นักกีฬารายงานตัวสำหรับคู่นี้แล้ว'
      : 'มีสิทธิ์เข้าร่วมการแข่งขัน พร้อมยืนยันรายงานตัว',
    ...baseInfo,
    roster_id: roster.id,
    roster_version: roster.version,
    lineup_id: lineup ? lineup.id : null,
    lineup_version: lineup ? lineup.lineup_version : 0,
    lineup_status: lineup ? lineup.status : 'not_prepared',
    lineup_role: lineupEntry ? lineupEntry.role_type : 'starter',
    jersey_no: lineupEntry?.jersey_no || roster.jersey_no || '',
    window_state: windowState,
  };
}

function updateMatchCheckinSummaryJson(db, matchId) {
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  if (!match) return;
  const rows = db.prepare('SELECT * FROM match_checkins WHERE match_id = ? ORDER BY checked_in_at ASC').all(matchId);
  const homeCount = rows.filter((r) => r.faculty_id === match.home_faculty_id).length;
  const awayCount = rows.filter((r) => r.faculty_id === match.away_faculty_id).length;
  const homeRoster = match.home_faculty_id
    ? db.prepare('SELECT version FROM rosters WHERE category_id = ? AND faculty_id = ?').get(match.category_id, match.home_faculty_id)
    : null;
  const awayRoster = match.away_faculty_id
    ? db.prepare('SELECT version FROM rosters WHERE category_id = ? AND faculty_id = ?').get(match.category_id, match.away_faculty_id)
    : null;
  const latest = rows[rows.length - 1] || null;

  const summary = {
    checked_in: rows.length > 0,
    total_checked_in: rows.length,
    home_count: homeCount,
    away_count: awayCount,
    home_roster_version: homeRoster?.version || 1,
    away_roster_version: awayRoster?.version || 1,
    checked_in_by: latest?.checked_in_by_name || null,
    checked_in_at: latest?.checked_in_at || null,
    mode: 'individual_pass_v11',
  };
  db.prepare('UPDATE matches SET checkin_json = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(summary),
    new Date().toISOString(),
    matchId
  );
  return summary;
}

/**
 * Idempotent additive v1.1 startup migration & backfill.
 * Safe to run on both brand-new DBs and upgraded v1.0 DBs, and safe to re-run on every restart!
 */
function ensureV11Migration(db) {
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    // 1. Seed default check-in windows per sport (INSERT OR IGNORE)
    const sports = db.prepare('SELECT id FROM sports').all();
    const insSportWin = db.prepare(`
      INSERT OR IGNORE INTO sport_checkin_windows (sport_id, open_before_min, close_before_min, updated_by, updated_at)
      VALUES (?, ?, ?, 'system', ?)
    `);
    for (const s of sports) {
      const def = DEFAULT_SPORT_WINDOWS[s.id] || { open_before_min: 30, close_before_min: 10 };
      insSportWin.run(s.id, def.open_before_min, def.close_before_min, now);
    }

    // 2. Backfill persons, person_roles & one persistent pass per approved athlete (deduped by student_id in edition)
    const athletes = db.prepare('SELECT * FROM athletes ORDER BY created_at ASC, id ASC').all();
    for (const ath of athletes) {
      ensurePersonForAthlete(db, ath);
      syncAthletePassEligibility(db, ath.id, 'system', { silent: true });
    }

    // 3. Backfill default match_checkin_windows for existing scheduled matches
    const matches = db.prepare('SELECT * FROM matches WHERE match_date IS NOT NULL AND start_time IS NOT NULL').all();
    for (const m of matches) {
      ensureMatchWindow(db, m);
    }

    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
}

module.exports = {
  DEFAULT_SPORT_WINDOWS,
  PASS_CODE_MAX_ATTEMPTS,
  PASS_CODE_TTL_MS,
  SESSION_TTL_MS,
  toBangkokIso,
  parseTimestampMs,
  normalizeBangkokTimestamp,
  computeDefaultPassExpiry,
  generateQrToken,
  generatePortalToken,
  generateAccessCode6,
  hashAccessCode,
  verifyAccessCodeHash,
  hashSessionToken,
  generateSessionToken,
  createAthleteNotification,
  ensurePersonForAthlete,
  countApprovedRostersForAthlete,
  getApprovedCategoriesForAthlete,
  syncAthletePassEligibility,
  syncRosterAthletesPasses,
  computeDefaultWindowForMatch,
  ensureMatchWindow,
  getMatchWindowState,
  syncMatchWindowOnScheduleChange,
  notifyMatchAthletes,
  evaluateAthleteMatchEligibility,
  updateMatchCheckinSummaryJson,
  ensureV11Migration,
};

})();modules["services/passes"]=module.exports;}

{const module={};(function(){
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function openDatabase(dbPath) {
  const resolved = dbPath || path.join(process.cwd(), 'data', 'chongkho-games.sqlite');
  if (resolved !== ':memory:') {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }
  const db = new DatabaseSync(resolved);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  return db;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS editions (
      id TEXT PRIMARY KEY,
      year_be INTEGER NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      final_day TEXT NOT NULL,
      points_formula_enabled INTEGER NOT NULL DEFAULT 1,
      gold_points INTEGER NOT NULL DEFAULT 5,
      silver_points INTEGER NOT NULL DEFAULT 3,
      bronze_points INTEGER NOT NULL DEFAULT 1,
      formula_version TEXT NOT NULL DEFAULT 'ร่าง-2569-v1',
      tie_rule TEXT NOT NULL DEFAULT 'pending_review',
      drive_root_folder_id TEXT NOT NULL,
      drive_root_folder_name TEXT NOT NULL,
      drive_admin_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      order_no INTEGER NOT NULL,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      summary TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS faculties (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      color_name TEXT NOT NULL,
      color_hex TEXT NOT NULL,
      coordinator_name TEXT NOT NULL,
      coordinator_phone TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      title TEXT NOT NULL,
      role TEXT NOT NULL,
      department_id TEXT,
      faculty_id TEXT,
      venue_scope TEXT,
      phone TEXT,
      radio_channel TEXT,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      before_json TEXT,
      after_json TEXT,
      reason TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      target_user_id TEXT,
      target_role TEXT,
      target_department_id TEXT,
      target_faculty_id TEXT,
      severity TEXT NOT NULL DEFAULT 'info',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link_module TEXT NOT NULL,
      link_entity_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      is_resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      endpoint TEXT NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- 1. Tasks & Issues (Team 1 & All Teams)
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      parent_task_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      department_id TEXT NOT NULL,
      assignee_id TEXT,
      reviewer_id TEXT,
      status TEXT NOT NULL DEFAULT 'todo',
      due_date TEXT,
      linked_venue_id TEXT,
      linked_activity_id TEXT,
      linked_resolution_id TEXT,
      evidence_doc_id TEXT,
      return_reason TEXT,
      last_updated_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS task_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS issues (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      department_id TEXT NOT NULL,
      target_department_id TEXT,
      task_id TEXT,
      severity TEXT NOT NULL DEFAULT 'normal',
      issue_type TEXT NOT NULL DEFAULT 'blocker',
      channel TEXT NOT NULL DEFAULT 'web',
      status TEXT NOT NULL DEFAULT 'open',
      escalated_to_director INTEGER NOT NULL DEFAULT 0,
      contact_name TEXT,
      contact_phone TEXT,
      reported_by TEXT NOT NULL,
      reported_by_name TEXT NOT NULL,
      resolution_note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 2. Meetings & Drive Document Center (Team 2)
    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      title TEXT NOT NULL,
      meeting_no TEXT NOT NULL,
      meeting_date TEXT NOT NULL,
      location TEXT NOT NULL,
      attendees TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meeting_resolutions (
      id TEXT PRIMARY KEY,
      meeting_id TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'action',
      title TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      department_id TEXT NOT NULL,
      owner_id TEXT,
      due_date TEXT,
      linked_task_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      department_id TEXT NOT NULL,
      linked_venue_id TEXT,
      linked_task_id TEXT,
      drive_file_id TEXT NOT NULL,
      drive_folder_id TEXT NOT NULL,
      drive_url TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'application/pdf',
      owner_name TEXT NOT NULL,
      access_status TEXT NOT NULL DEFAULT 'accessible',
      visibility TEXT NOT NULL DEFAULT 'internal',
      allowed_roles TEXT NOT NULL DEFAULT 'all_staff',
      revoked_user_ids TEXT NOT NULL DEFAULT '[]',
      version_label TEXT NOT NULL DEFAULT 'v1',
      uploaded_by TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS venue_letters (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      doc_no TEXT NOT NULL,
      title TEXT NOT NULL,
      venue_id TEXT NOT NULL,
      use_date TEXT NOT NULL,
      time_range TEXT NOT NULL,
      coordinator_name TEXT NOT NULL,
      coordinator_phone TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      document_id TEXT,
      note TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 3. Sports, Categories, Athletes, Quotas, Replacements (Team 3 & Clubs)
    CREATE TABLE IF NOT EXISTS sports (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      venue_group TEXT NOT NULL,
      max_concurrent INTEGER NOT NULL DEFAULT 1,
      match_duration_min INTEGER NOT NULL DEFAULT 45,
      rest_min INTEGER NOT NULL DEFAULT 15,
      score_unit TEXT NOT NULL DEFAULT 'ประตู',
      live_mode TEXT NOT NULL DEFAULT 'live_score',
      is_online INTEGER NOT NULL DEFAULT 0,
      max_players_per_roster INTEGER NOT NULL DEFAULT 18,
      min_players_per_roster INTEGER NOT NULL DEFAULT 1,
      max_varsity_quota INTEGER,
      varsity_list_status TEXT NOT NULL DEFAULT 'verified',
      varsity_list_version TEXT,
      varsity_list_source TEXT
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      sport_id TEXT NOT NULL,
      name TEXT NOT NULL,
      full_name TEXT NOT NULL,
      format TEXT NOT NULL DEFAULT 'team',
      draw_confirmed INTEGER NOT NULL DEFAULT 0,
      bye_faculty_id TEXT
    );

    CREATE TABLE IF NOT EXISTS varsity_athletes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      edition_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      full_name TEXT NOT NULL,
      sport_id TEXT NOT NULL,
      faculty_id TEXT NOT NULL,
      list_version TEXT NOT NULL,
      source_ref TEXT NOT NULL,
      UNIQUE(edition_id, student_id, sport_id)
    );

    CREATE TABLE IF NOT EXISTS athletes (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      full_name TEXT NOT NULL,
      faculty_id TEXT NOT NULL,
      year_level INTEGER NOT NULL DEFAULT 2,
      phone_private TEXT,
      id_card_doc_ref TEXT,
      photo_status TEXT NOT NULL DEFAULT 'verified',
      created_at TEXT NOT NULL,
      UNIQUE(edition_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS rosters (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      faculty_id TEXT NOT NULL,
      team_label TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      quota_check_status TEXT NOT NULL DEFAULT 'pending',
      quota_note TEXT NOT NULL DEFAULT '',
      review_note TEXT NOT NULL DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,
      submitted_by TEXT,
      reviewed_by TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(edition_id, category_id, faculty_id)
    );

    CREATE TABLE IF NOT EXISTS roster_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      roster_id TEXT NOT NULL,
      athlete_id TEXT NOT NULL,
      jersey_no TEXT,
      role_in_team TEXT NOT NULL DEFAULT 'starter',
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(roster_id, athlete_id)
    );

    CREATE TABLE IF NOT EXISTS replacement_requests (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      roster_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      faculty_id TEXT NOT NULL,
      out_athlete_id TEXT NOT NULL,
      in_athlete_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      evidence_note TEXT NOT NULL DEFAULT '',
      reported_channel TEXT NOT NULL DEFAULT 'web',
      reported_by_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      quota_warning TEXT NOT NULL DEFAULT '',
      conflict_warning TEXT NOT NULL DEFAULT '',
      decision_note TEXT NOT NULL DEFAULT '',
      decided_by TEXT,
      decided_at TEXT,
      created_at TEXT NOT NULL
    );

    -- 4. Matches, Check-in, Protests, Judging (Team 3, Field, President, Judges)
    CREATE TABLE IF NOT EXISTS venues (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      zone TEXT NOT NULL,
      venue_group TEXT NOT NULL,
      courts_count INTEGER NOT NULL DEFAULT 1,
      is_online INTEGER NOT NULL DEFAULT 0,
      booking_status TEXT NOT NULL DEFAULT 'unasked',
      readiness_status TEXT NOT NULL DEFAULT 'not_started',
      caretaker_name TEXT NOT NULL,
      caretaker_phone TEXT NOT NULL,
      call_note TEXT NOT NULL DEFAULT '',
      approved_window TEXT NOT NULL DEFAULT '',
      accepted_date TEXT,
      accepted_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      match_code TEXT NOT NULL,
      round_name TEXT NOT NULL,
      round_order INTEGER NOT NULL,
      slot_index INTEGER NOT NULL,
      home_faculty_id TEXT,
      away_faculty_id TEXT,
      home_source_match_id TEXT,
      home_source_outcome TEXT,
      away_source_match_id TEXT,
      away_source_outcome TEXT,
      venue_id TEXT,
      court_no INTEGER DEFAULT 1,
      match_date TEXT,
      start_time TEXT,
      end_time TEXT,
      schedule_status TEXT NOT NULL DEFAULT 'draft',
      status TEXT NOT NULL DEFAULT 'scheduled',
      home_score INTEGER,
      away_score INTEGER,
      live_events_json TEXT NOT NULL DEFAULT '[]',
      winner_faculty_id TEXT,
      loser_faculty_id TEXT,
      checkin_json TEXT NOT NULL DEFAULT '{}',
      result_sheet_note TEXT NOT NULL DEFAULT '',
      result_status TEXT NOT NULL DEFAULT 'none',
      result_version INTEGER NOT NULL DEFAULT 1,
      is_frozen INTEGER NOT NULL DEFAULT 0,
      freeze_reason TEXT,
      submitted_by TEXT,
      approved_by TEXT,
      approved_at TEXT,
      reschedule_note TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS protests (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      match_id TEXT,
      contest_id TEXT,
      category_label TEXT NOT NULL,
      protest_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'normal',
      filed_by_faculty_id TEXT,
      filed_by_name TEXT NOT NULL,
      received_by TEXT NOT NULL,
      received_by_name TEXT NOT NULL,
      description TEXT NOT NULL,
      evidence_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      is_holding_result INTEGER NOT NULL DEFAULT 0,
      ruling_note TEXT,
      decided_by TEXT,
      decided_by_name TEXT,
      decided_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contests (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      name TEXT NOT NULL,
      round_name TEXT NOT NULL,
      criteria_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'judging',
      approved_by TEXT,
      approved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS contest_scores (
      id TEXT PRIMARY KEY,
      contest_id TEXT NOT NULL,
      judge_user_id TEXT NOT NULL,
      judge_name TEXT NOT NULL,
      faculty_id TEXT NOT NULL,
      channel TEXT NOT NULL,
      scores_json TEXT NOT NULL,
      total_score REAL,
      evidence_ref TEXT,
      entered_by TEXT NOT NULL,
      entered_by_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      reconcile_status TEXT NOT NULL DEFAULT 'ok',
      is_canonical INTEGER NOT NULL DEFAULT 1,
      revision_note TEXT,
      updated_at TEXT NOT NULL
    );

    -- 5. Venue Inspections & Equipment (Team 4)
    CREATE TABLE IF NOT EXISTS venue_inspections (
      id TEXT PRIMARY KEY,
      venue_id TEXT NOT NULL,
      inspection_date TEXT NOT NULL,
      sport_label TEXT NOT NULL,
      items_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'preparing',
      venue_submitted_by TEXT,
      venue_submitted_at TEXT,
      sports_reviewed_by TEXT,
      sports_reviewed_at TEXT,
      review_note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS equipment_lots (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      owner_org TEXT NOT NULL,
      is_borrowed INTEGER NOT NULL DEFAULT 1,
      unit TEXT NOT NULL,
      total_qty INTEGER NOT NULL,
      collected_central_qty INTEGER NOT NULL DEFAULT 0,
      returned_owner_qty INTEGER NOT NULL DEFAULT 0,
      damaged_lost_qty INTEGER NOT NULL DEFAULT 0,
      pickup_point TEXT NOT NULL,
      return_due_date TEXT NOT NULL,
      custodian_user_id TEXT NOT NULL,
      serial_prefix TEXT,
      return_evidence TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS equipment_holdings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lot_id TEXT NOT NULL,
      holder_user_id TEXT NOT NULL,
      holder_name TEXT NOT NULL,
      location TEXT NOT NULL,
      qty_held INTEGER NOT NULL DEFAULT 0,
      qty_pending_out INTEGER NOT NULL DEFAULT 0,
      qty_discrepancy INTEGER NOT NULL DEFAULT 0,
      UNIQUE(lot_id, holder_user_id, location)
    );

    CREATE TABLE IF NOT EXISTS equipment_transfers (
      id TEXT PRIMARY KEY,
      lot_id TEXT NOT NULL,
      from_user_id TEXT NOT NULL,
      from_name TEXT NOT NULL,
      from_location TEXT NOT NULL,
      to_user_id TEXT NOT NULL,
      to_name TEXT NOT NULL,
      to_location TEXT NOT NULL,
      sent_qty INTEGER NOT NULL,
      received_qty INTEGER,
      discrepancy_qty INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      note TEXT NOT NULL DEFAULT '',
      recipient_note TEXT NOT NULL DEFAULT '',
      confirmed_by TEXT,
      confirmed_at TEXT,
      created_at TEXT NOT NULL
    );

    -- 6. Show Cues, MC Scripts, Awards, AV (Teams 5 & 9)
    CREATE TABLE IF NOT EXISTS show_cues (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      activity_id TEXT NOT NULL UNIQUE,
      order_no INTEGER NOT NULL,
      title TEXT NOT NULL,
      cue_date TEXT NOT NULL,
      original_time TEXT NOT NULL,
      estimated_time TEXT NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 30,
      actual_start TEXT,
      actual_end TEXT,
      owner_department_id TEXT NOT NULL,
      required_departments_json TEXT NOT NULL,
      venue_id TEXT,
      linked_match_id TEXT,
      dependency_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'upcoming',
      version INTEGER NOT NULL DEFAULT 1,
      last_change_reason TEXT NOT NULL DEFAULT '',
      last_announced_by TEXT,
      radio_text TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cue_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cue_id TEXT NOT NULL,
      cue_version INTEGER NOT NULL,
      department_id TEXT NOT NULL,
      acknowledged INTEGER NOT NULL DEFAULT 0,
      ack_at TEXT,
      ack_by_name TEXT,
      readiness TEXT NOT NULL DEFAULT 'pending',
      issue_reason TEXT NOT NULL DEFAULT '',
      channel TEXT NOT NULL DEFAULT 'web',
      reported_by_name TEXT,
      recorded_by_name TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(cue_id, cue_version, department_id)
    );

    CREATE TABLE IF NOT EXISTS mc_scripts (
      id TEXT PRIMARY KEY,
      activity_id TEXT NOT NULL UNIQUE,
      spoken_text TEXT NOT NULL,
      backstage_cue TEXT NOT NULL,
      vip_pronunciation TEXT NOT NULL DEFAULT '',
      script_stage TEXT NOT NULL DEFAULT 'live',
      controller_note TEXT NOT NULL DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS award_lineups (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      order_no INTEGER NOT NULL,
      title TEXT NOT NULL,
      category_id TEXT,
      contest_id TEXT,
      presenter_name TEXT NOT NULL,
      recipient_label TEXT NOT NULL,
      staging_point TEXT NOT NULL,
      trophy_preparer TEXT NOT NULL,
      screen_file_ref TEXT NOT NULL,
      arrived_status TEXT NOT NULL DEFAULT 'waiting',
      result_ready INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS av_cues (
      id TEXT PRIMARY KEY,
      activity_id TEXT NOT NULL UNIQUE,
      media_title TEXT NOT NULL,
      document_id TEXT,
      file_version TEXT NOT NULL DEFAULT 'v1',
      operator_name TEXT NOT NULL,
      start_trigger TEXT NOT NULL,
      stop_trigger TEXT NOT NULL,
      mic_tested INTEGER NOT NULL DEFAULT 0,
      screen_tested INTEGER NOT NULL DEFAULT 0,
      backup_plan TEXT NOT NULL,
      using_backup INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ready',
      updated_at TEXT NOT NULL
    );

    -- 7. Welfare, Medical, PR (Teams 6, 7, 8)
    CREATE TABLE IF NOT EXISTS welfare_items (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      service_point TEXT NOT NULL,
      activity_round TEXT NOT NULL,
      item_name TEXT NOT NULL,
      unit TEXT NOT NULL,
      is_consumable INTEGER NOT NULL DEFAULT 1,
      linked_equipment_lot_id TEXT,
      requested_qty INTEGER NOT NULL,
      dispatched_qty INTEGER NOT NULL DEFAULT 0,
      received_qty INTEGER NOT NULL DEFAULT 0,
      remaining_qty INTEGER NOT NULL DEFAULT 0,
      coordinator_name TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medical_stations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      venue_id TEXT,
      shift_label TEXT NOT NULL,
      coordinator_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      radio_channel TEXT NOT NULL,
      readiness_status TEXT NOT NULL DEFAULT 'ready',
      staff_count INTEGER NOT NULL DEFAULT 3,
      needs_backup INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medical_dispatches (
      id TEXT PRIMARY KEY,
      station_id TEXT NOT NULL,
      location_text TEXT NOT NULL,
      reported_time TEXT NOT NULL,
      summary_ops TEXT NOT NULL,
      urgency TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'received',
      responder_name TEXT,
      reported_by_name TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pr_posts (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      title TEXT NOT NULL,
      channel TEXT NOT NULL,
      post_type TEXT NOT NULL,
      body_text TEXT NOT NULL,
      linked_match_id TEXT,
      linked_match_version INTEGER,
      linked_cue_id TEXT,
      linked_cue_version INTEGER,
      status TEXT NOT NULL DEFAULT 'draft',
      needs_update INTEGER NOT NULL DEFAULT 0,
      stale_reason TEXT NOT NULL DEFAULT '',
      published_by TEXT,
      published_at TEXT,
      updated_at TEXT NOT NULL
    );

    -- 8. MVP v1.1: Persons, Roles, Athlete Passes, Portal Sessions, Check-in Windows, Match Lineups, Individual Check-ins & Athlete Notifications
    CREATE TABLE IF NOT EXISTS persons (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      full_name TEXT NOT NULL,
      faculty_id TEXT,
      photo_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(edition_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS person_roles (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      role_type TEXT NOT NULL DEFAULT 'athlete',
      athlete_id TEXT,
      faculty_id TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(edition_id, person_id, role_type)
    );

    CREATE TABLE IF NOT EXISTS passes (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      athlete_id TEXT NOT NULL,
      pass_type TEXT NOT NULL DEFAULT 'athlete',
      status TEXT NOT NULL DEFAULT 'active',
      portal_token TEXT NOT NULL UNIQUE,
      qr_token TEXT NOT NULL UNIQUE,
      pass_version INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT NOT NULL,
      issued_by TEXT,
      issued_at TEXT NOT NULL,
      revoked_at TEXT,
      revoked_reason TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_passes_one_live_per_person
      ON passes(edition_id, person_id, pass_type)
      WHERE status IN ('active', 'suspended');

    CREATE INDEX IF NOT EXISTS idx_passes_athlete ON passes(athlete_id);
    CREATE INDEX IF NOT EXISTS idx_passes_person ON passes(person_id);

    CREATE TABLE IF NOT EXISTS pass_access_codes (
      id TEXT PRIMARY KEY,
      pass_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      code_salt TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      issued_by TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      invalidated_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pass_access_codes_pass ON pass_access_codes(pass_id);

    CREATE TABLE IF NOT EXISTS athlete_sessions (
      id TEXT PRIMARY KEY,
      session_token_hash TEXT NOT NULL UNIQUE,
      pass_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      athlete_id TEXT NOT NULL,
      device_label TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_athlete_sessions_pass ON athlete_sessions(pass_id);
    CREATE INDEX IF NOT EXISTS idx_athlete_sessions_person ON athlete_sessions(person_id);

    CREATE TABLE IF NOT EXISTS sport_checkin_windows (
      sport_id TEXT PRIMARY KEY,
      open_before_min INTEGER NOT NULL,
      close_before_min INTEGER NOT NULL,
      updated_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_checkin_windows (
      match_id TEXT PRIMARY KEY,
      open_at TEXT NOT NULL,
      close_at TEXT NOT NULL,
      is_override INTEGER NOT NULL DEFAULT 0,
      needs_recheck INTEGER NOT NULL DEFAULT 0,
      manual_override_state TEXT NOT NULL DEFAULT 'auto',
      updated_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_window_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      action TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      before_open_at TEXT,
      before_close_at TEXT,
      after_open_at TEXT,
      after_close_at TEXT,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_match_window_logs_match ON match_window_logs(match_id);

    CREATE TABLE IF NOT EXISTS match_lineups (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      faculty_id TEXT NOT NULL,
      roster_id TEXT,
      roster_version INTEGER NOT NULL DEFAULT 1,
      lineup_version INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'draft',
      locked_by TEXT,
      locked_by_name TEXT,
      locked_at TEXT,
      lock_note TEXT,
      updated_by TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(match_id, faculty_id)
    );

    CREATE TABLE IF NOT EXISTS match_lineup_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lineup_id TEXT NOT NULL,
      match_id TEXT NOT NULL,
      faculty_id TEXT NOT NULL,
      athlete_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      role_type TEXT NOT NULL DEFAULT 'starter',
      jersey_no TEXT,
      position_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE(lineup_id, athlete_id)
    );

    CREATE INDEX IF NOT EXISTS idx_match_lineup_entries_match ON match_lineup_entries(match_id, faculty_id);

    CREATE TABLE IF NOT EXISTS match_checkins (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      match_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      athlete_id TEXT NOT NULL,
      faculty_id TEXT NOT NULL,
      pass_id TEXT,
      pass_version INTEGER,
      lineup_role TEXT,
      roster_version INTEGER NOT NULL DEFAULT 1,
      lineup_version INTEGER NOT NULL DEFAULT 1,
      method TEXT NOT NULL,
      checked_in_by TEXT NOT NULL,
      checked_in_by_name TEXT NOT NULL,
      checked_in_at TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      UNIQUE(match_id, person_id)
    );

    CREATE INDEX IF NOT EXISTS idx_match_checkins_match ON match_checkins(match_id);
    CREATE INDEX IF NOT EXISTS idx_match_checkins_person ON match_checkins(person_id);

    CREATE TABLE IF NOT EXISTS athlete_notifications (
      id TEXT PRIMARY KEY,
      edition_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      athlete_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      match_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_athlete_notifications_person ON athlete_notifications(person_id, created_at DESC);
  `);
}

module.exports = { openDatabase, initSchema };

})();modules["db/schema"]=module.exports;}

{const module={};(function(){
'use strict';

function seedIfEmpty(db) {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM editions').get();
  if (existing && existing.cnt > 0) return false;

  const now = '2026-12-30T03:00:00.000Z';
  const staleAt = '2026-12-25T09:00:00.000Z';

  db.exec('BEGIN');
  try {
    // Edition
    db.prepare(`
      INSERT INTO editions (id, year_be, name, status, final_day, points_formula_enabled, gold_points, silver_points, bronze_points, formula_version, tie_rule, drive_root_folder_id, drive_root_folder_name, drive_admin_name, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'ed-2569',
      2569,
      'ชงโคเกมส์ ประจำปีการศึกษา 2569 (BSRU)',
      'active',
      '2027-01-24',
      1,
      5,
      3,
      1,
      'ตัวอย่างทดสอบ 5/3/1 (Demo — ยังไม่ใช่สูตรทางการ)',
      'pending_review',
      'DRV-FOLDER-BSRU-CK69',
      'ชงโคเกมส์-2569-ส่วนกลาง (Demo Folder)',
      'นางสาวพิมพ์ชนก สารบรรณ (ฝ่ายเลขานุการ)',
      now
    );

    // 9 Departments
    const departments = [
      ['dept-1', 'D1', 1, 'ฝ่ายอำนวยการ', 'อำนวยการ', 'แบ่งงาน ภาพรวม 9 ฝ่าย ปัญหาเร่งด่วน และร่วมคุมคิววันงาน'],
      ['dept-2', 'D2', 2, 'ฝ่ายเลขานุการ', 'เลขานุการ', 'บันทึกการประชุม แตกมติเป็นงาน จัดการเอกสารและหนังสือขอสนาม'],
      ['dept-3', 'D3', 3, 'ฝ่ายจัดการแข่งขันกีฬา', 'กีฬา', 'ตรวจสิทธิ์ โควตา จัดสาย จัดตาราง เช็กอิน รับรองผล และประท้วง'],
      ['dept-4', 'D4', 4, 'ฝ่ายสถานที่', 'สถานที่', 'ประสานขอใช้สนาม เตรียมพื้นที่ส่งตรวจ และควบคุมการส่งมอบ/คืนอุปกรณ์'],
      ['dept-5', 'D5', 5, 'ฝ่ายพิธีการ', 'พิธีการ', 'วางคิววันงาน สคริปต์พิธีกร แขกผู้มีเกียรติ และลำดับรับรางวัล'],
      ['dept-6', 'D6', 6, 'ฝ่ายประชาสัมพันธ์', 'ประชาสัมพันธ์', 'จัดทำข่าว ภาพตาราง/ผลแข่ง และติดตามแก้ไขสื่อเมื่อข้อมูลเปลี่ยน'],
      ['dept-7', 'D7', 7, 'ฝ่ายพยาบาล', 'พยาบาล', 'ดูแลจุดปฐมพยาบาล เวรเจ้าหน้าที่ และประสานเหตุฉุกเฉินหน้างาน'],
      ['dept-8', 'D8', 8, 'ฝ่ายสวัสดิการ', 'สวัสดิการ', 'วางแผนจุดแจกน้ำ/อาหาร จัดส่ง ตรวจรับส่วนต่าง และแยกภาชนะคืน'],
      ['dept-9', 'D9', 9, 'ฝ่ายโสตทัศนูปกรณ์', 'โสตฯ', 'เตรียมไฟล์เสียง/ภาพ ทดสอบไมค์-จอ และคุมคิวสัญญาณตามกิจกรรม'],
    ];
    const insertDept = db.prepare(
      'INSERT INTO departments (id, code, order_no, name, short_name, summary) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const d of departments) insertDept.run(...d);

    // 7 Faculties with official colors from PRD
    const faculties = [
      ['fac-eng', 'ENG', 'วิศวกรรมศาสตร์และเทคโนโลยีอุตสาหกรรม', 'วิศวกรรมฯ', 'แดง', '#d63638', 'นายธีรภัทร กลไกดี', '0XX-XXX-XXXX'],
      ['fac-sci', 'SCI', 'วิทยาศาสตร์และเทคโนโลยี', 'วิทยาศาสตร์ฯ', 'เหลือง', '#d99b00', 'นางสาวกัญญารัตน์ วิทยาการ', '0XX-XXX-XXXX'],
      ['fac-edu', 'EDU', 'ครุศาสตร์', 'ครุศาสตร์', 'ส้ม', '#e06d1f', 'นายปวริศ ครูดีเด่น', '0XX-XXX-XXXX'],
      ['fac-mus', 'MUS', 'วิทยาลัยการดนตรี', 'การดนตรี', 'น้ำเงิน', '#1d4ed8', 'นางสาวคีตภัทร เสียงใส', '0XX-XXX-XXXX'],
      ['fac-mgt', 'MGT', 'วิทยาการจัดการ', 'วิทยาการจัดการ', 'ฟ้า', '#0284c7', 'นายศุภกร บริหารเก่ง', '0XX-XXX-XXXX'],
      ['fac-hum', 'HUM', 'มนุษยศาสตร์และสังคมศาสตร์', 'มนุษยศาสตร์ฯ', 'เขียว', '#15803d', 'นางสาวณัฐนิชา อักษรศิลป์', '0XX-XXX-XXXX'],
      ['fac-ahs', 'AHS', 'สหเวชศาสตร์', 'สหเวชศาสตร์', 'ชมพู', '#db2777', 'นายวชิรวิชญ์ สุขภาพดี', '0XX-XXX-XXXX'],
    ];
    const insertFac = db.prepare(
      'INSERT INTO faculties (id, code, name, short_name, color_name, color_hex, coordinator_name, coordinator_phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const f of faculties) insertFac.run(...f);

    // Demo Users across all roles & teams
    const users = [
      ['u-director', 'นายกิตติพงศ์ คุมแผนงาน', 'หัวหน้าฝ่ายอำนวยการ (แม่งาน)', 'director', 'dept-1', null, null, '0XX-XXX-XXXX', 'CH-01'],
      ['u-president', 'นางสาวชลธิชา ประธานนักศึกษา', 'นายกองค์การนักศึกษา (ชี้ขาดเรื่องร้ายแรง)', 'president', 'dept-1', null, null, '0XX-XXX-XXXX', 'CH-01'],
      ['u-admin', 'นายธนกฤต ผู้ดูแลระบบปีงาน', 'ผู้ดูแลปีงาน (จัดการสิทธิ์/Drive)', 'admin_year', 'dept-1', null, null, '0XX-XXX-XXXX', 'CH-01'],
      ['u-sec', 'นางสาวพิมพ์ชนก สารบรรณ', 'หัวหน้าฝ่ายเลขานุการ', 'secretary', 'dept-2', null, null, '0XX-XXX-XXXX', 'CH-02'],
      ['u-sports', 'นายณัฐพล กติกากลาง', 'หัวหน้าฝ่ายจัดการแข่งขันกีฬา', 'sports_lead', 'dept-3', null, null, '0XX-XXX-XXXX', 'CH-03'],
      ['u-field', 'นายรณกร ประจำสนามฟุตบอล', 'เจ้าหน้าที่ประจำสนาม (ฝ่ายกีฬา)', 'field_staff', 'dept-3', null, 'ven-football', '0XX-XXX-XXXX', 'CH-03'],
      ['u-venue', 'นายสุรชัย จัดพื้นที่', 'หัวหน้าฝ่ายสถานที่', 'venue_lead', 'dept-4', null, null, '0XX-XXX-XXXX', 'CH-04'],
      ['u-ceremony', 'นางสาวแพรวา คุมคิวพิธี', 'หัวหน้าฝ่ายพิธีการ', 'ceremony_lead', 'dept-5', null, null, '0XX-XXX-XXXX', 'CH-05'],
      ['u-pr', 'นางสาวปภาวรินท์ สื่อสารองค์กร', 'หัวหน้าฝ่ายประชาสัมพันธ์', 'pr_lead', 'dept-6', null, null, '0XX-XXX-XXXX', 'CH-06'],
      ['u-med', 'นางสาวนลินี ปฐมพยาบาล', 'หัวหน้าฝ่ายพยาบาล', 'medical_lead', 'dept-7', null, null, '0XX-XXX-XXXX', 'CH-07'],
      ['u-welfare', 'นายเจษฎา จัดสวัสดิการ', 'หัวหน้าฝ่ายสวัสดิการ', 'welfare_lead', 'dept-8', null, null, '0XX-XXX-XXXX', 'CH-08'],
      ['u-av', 'นายภาคภูมิ คุมเสียงและจอ', 'หัวหน้าฝ่ายโสตทัศนูปกรณ์', 'av_lead', 'dept-9', null, null, '0XX-XXX-XXXX', 'CH-09'],
      ['u-member-venue', 'นายเอกพล ทีมจัดเก้าอี้', 'สมาชิกฝ่ายสถานที่', 'member', 'dept-4', null, null, '0XX-XXX-XXXX', 'CH-04'],
      ['u-club-eng', 'นายธีรภัทร กลไกดี', 'สโมสรคณะวิศวกรรมฯ (สีแดง)', 'club', null, 'fac-eng', null, '0XX-XXX-XXXX', 'CH-11'],
      ['u-club-sci', 'นางสาวกัญญารัตน์ วิทยาการ', 'สโมสรคณะวิทยาศาสตร์ฯ (สีเหลือง)', 'club', null, 'fac-sci', null, '0XX-XXX-XXXX', 'CH-12'],
      ['u-club-edu', 'นายปวริศ ครูดีเด่น', 'สโมสรคณะครุศาสตร์ (สีส้ม)', 'club', null, 'fac-edu', null, '0XX-XXX-XXXX', 'CH-13'],
      ['u-club-mus', 'นางสาวคีตภัทร เสียงใส', 'สโมสรวิทยาลัยการดนตรี (สีน้ำเงิน)', 'club', null, 'fac-mus', null, '0XX-XXX-XXXX', 'CH-14'],
      ['u-club-mgt', 'นายศุภกร บริหารเก่ง', 'สโมสรคณะวิทยาการจัดการ (สีฟ้า)', 'club', null, 'fac-mgt', null, '0XX-XXX-XXXX', 'CH-15'],
      ['u-club-hum', 'นางสาวณัฐนิชา อักษรศิลป์', 'สโมสรคณะมนุษยศาสตร์ฯ (สีเขียว)', 'club', null, 'fac-hum', null, '0XX-XXX-XXXX', 'CH-16'],
      ['u-club-ahs', 'นายวชิรวิชญ์ สุขภาพดี', 'สโมสรคณะสหเวชศาสตร์ (สีชมพู)', 'club', null, 'fac-ahs', null, '0XX-XXX-XXXX', 'CH-17'],
      ['u-judge-1', 'อ.ดร.สุภาพร กรรมการศิลป์', 'กรรมการประกวด #1 (ดิจิทัล)', 'judge', null, null, null, '0XX-XXX-XXXX', null],
      ['u-judge-2', 'อ.สมชาย กรรมการขบวน', 'กรรมการประกวด #2 (กระดาษ/ดิจิทัล)', 'judge', null, null, null, '0XX-XXX-XXXX', null],
      ['u-judge-3', 'อ.วราภรณ์ กรรมการเชียร์', 'กรรมการประกวด #3 (กระดาษ)', 'judge', null, null, null, '0XX-XXX-XXXX', null],
    ];
    const insertUser = db.prepare(
      'INSERT INTO users (id, full_name, title, role, department_id, faculty_id, venue_scope, phone, radio_channel, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
    );
    for (const u of users) insertUser.run(...u);

    // Venues
    const venues = [
      ['ven-football', 'สนามฟุตบอลกลาง มรภ.บ้านสมเด็จฯ', 'โซนสนามกีฬากลางแจ้ง', 'outdoor_main', 1, 0, 'approved', 'awaiting_acceptance', 'นายสมศักดิ์ ผู้ดูแลสนามกลาง', '0XX-XXX-XXXX', 'โทรยืนยันว่าง 18-24 ม.ค. 2570 แล้ว ทำหนังสืออนุมัติแล้ว', 'จ.-ศ. 17:00-21:00 / ส.-อา. 08:00-20:00', null, null, now],
      ['ven-indoor', 'อาคารโรงยิมเนเซียมกลาง (พื้นที่ร่วม)', 'อาคารกีฬาในร่ม ชั้น 2', 'indoor_shared', 4, 0, 'approved', 'accepted', 'นางวิไล ผู้ดูแลโรงยิม', '0XX-XXX-XXXX', 'เลือกจัดได้ครั้งละ 1 ชนิดกีฬา (วอลเลย์/แบดฯ/เทเบิลเทนนิส)', 'จ.-ศ. 17:00-21:00 / ส.-อา. 08:00-20:00', '2026-12-30', 'u-sports', now],
      ['ven-basket', 'สนามบาสเกตบอลกลางแจ้ง', 'โซนลานกีฬาตะวันออก', 'basketball_court', 1, 0, 'pending_approval', 'preparing', 'นายมานะ กองอาคารสถานที่', '0XX-XXX-XXXX', 'ส่งหนังสือขอใช้สนามแล้ว รอลงนามอนุมัติ', 'จ.-ศ. 17:00-20:30 / ส.-อา. 08:30-18:00', null, null, now],
      ['ven-petanque', 'สนามเปตองข้างอาคาร 11', 'โซนสวนชงโค', 'petanque_court', 1, 0, 'approved', 'accepted', 'นายวิชัย ดูแลลานเปตอง', '0XX-XXX-XXXX', 'อนุมัติครบทุกวันแข่ง', 'จ.-ศ. 17:00-19:30 / ส.-อา. 09:00-17:00', '2026-12-30', 'u-sports', now],
      ['ven-esports', 'ห้องแข่งขันออนไลน์ (E-Sports Online)', 'ออนไลน์ (ไม่ต้องจองพื้นที่จริง)', 'online', 8, 1, 'not_required', 'accepted', 'ฝ่ายจัดการแข่งขันกีฬา', '0XX-XXX-XXXX', 'แข่งขันออนไลน์ ไม่ต้องจองพื้นที่จริง', 'ทุกวัน 17:00-22:00', '2026-12-30', 'u-sports', now],
    ];
    const insertVenue = db.prepare(
      `INSERT INTO venues (id, name, zone, venue_group, courts_count, is_online, booking_status, readiness_status, caretaker_name, caretaker_phone, call_note, approved_window, accepted_date, accepted_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const v of venues) insertVenue.run(...v);

    // 7 Sports & 21 Categories
    const sports = [
      ['sp-football', 'ฟุตบอล', 'outdoor_main', 1, 60, 20, 'ประตู', 'live_events', 0, 18, 11, 2, 'verified', 'VARSITY-2569-v1', 'สำนักกิจการนักศึกษา มรภ.บ้านสมเด็จฯ'],
      ['sp-basketball', 'บาสเกตบอล', 'basketball_court', 1, 45, 15, 'คะแนน', 'live_score', 0, 12, 5, 2, 'missing', null, null], // Intentionally missing varsity list -> REG-02 / T04!
      ['sp-volleyball', 'วอลเลย์บอล', 'indoor_shared', 1, 50, 15, 'เซต', 'live_score', 0, 12, 6, 2, 'verified', 'VARSITY-2569-v1', 'สำนักกิจการนักศึกษา มรภ.บ้านสมเด็จฯ'],
      ['sp-badminton', 'แบดมินตัน', 'indoor_shared', 4, 30, 15, 'เกม', 'live_score', 0, 2, 1, 1, 'verified', 'VARSITY-2569-v1', 'สำนักกิจการนักศึกษา มรภ.บ้านสมเด็จฯ'],
      ['sp-tt', 'เทเบิลเทนนิส', 'indoor_shared', 4, 30, 15, 'เกม', 'final_only', 0, 2, 1, 1, 'verified', 'VARSITY-2569-v1', 'สำนักกิจการนักศึกษา มรภ.บ้านสมเด็จฯ'],
      ['sp-petanque', 'เปตอง', 'petanque_court', 1, 40, 15, 'คะแนน', 'final_only', 0, 2, 1, 1, 'verified', 'VARSITY-2569-v1', 'สำนักกิจการนักศึกษา มรภ.บ้านสมเด็จฯ'],
      ['sp-esports', 'E-Sports', 'online', 8, 40, 10, 'เกม', 'live_score', 1, 7, 5, 2, 'verified', 'VARSITY-2569-v1', 'สำนักกิจการนักศึกษา มรภ.บ้านสมเด็จฯ'],
    ];
    const insertSport = db.prepare(
      `INSERT INTO sports (id, name, venue_group, max_concurrent, match_duration_min, rest_min, score_unit, live_mode, is_online, max_players_per_roster, min_players_per_roster, max_varsity_quota, varsity_list_status, varsity_list_version, varsity_list_source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const s of sports) insertSport.run(...s);

    const categories = [
      ['cat-fb-m', 'sp-football', 'ทีมชาย', 'ฟุตบอล — ทีมชาย', 'team', 1, 'fac-ahs'],
      ['cat-bb-m', 'sp-basketball', 'ทีมชาย', 'บาสเกตบอล — ทีมชาย', 'team', 0, null],
      ['cat-bb-w', 'sp-basketball', 'ทีมหญิง', 'บาสเกตบอล — ทีมหญิง', 'team', 0, null],
      ['cat-vb-m', 'sp-volleyball', 'ทีมชาย', 'วอลเลย์บอล — ทีมชาย', 'team', 1, 'fac-mus'],
      ['cat-vb-w', 'sp-volleyball', 'ทีมหญิง', 'วอลเลย์บอล — ทีมหญิง', 'team', 0, null],
      ['cat-bd-ms', 'sp-badminton', 'ชายเดี่ยว', 'แบดมินตัน — ชายเดี่ยว', 'single', 1, 'fac-edu'],
      ['cat-bd-ws', 'sp-badminton', 'หญิงเดี่ยว', 'แบดมินตัน — หญิงเดี่ยว', 'single', 0, null],
      ['cat-bd-md', 'sp-badminton', 'ชายคู่', 'แบดมินตัน — ชายคู่', 'double', 0, null],
      ['cat-bd-wd', 'sp-badminton', 'หญิงคู่', 'แบดมินตัน — หญิงคู่', 'double', 0, null],
      ['cat-bd-xd', 'sp-badminton', 'คู่ผสม', 'แบดมินตัน — คู่ผสม', 'double', 0, null],
      ['cat-tt-ms', 'sp-tt', 'ชายเดี่ยว', 'เทเบิลเทนนิส — ชายเดี่ยว', 'single', 0, null],
      ['cat-tt-ws', 'sp-tt', 'หญิงเดี่ยว', 'เทเบิลเทนนิส — หญิงเดี่ยว', 'single', 0, null],
      ['cat-tt-md', 'sp-tt', 'ชายคู่', 'เทเบิลเทนนิส — ชายคู่', 'double', 0, null],
      ['cat-tt-wd', 'sp-tt', 'หญิงคู่', 'เทเบิลเทนนิส — หญิงคู่', 'double', 0, null],
      ['cat-tt-xd', 'sp-tt', 'คู่ผสม', 'เทเบิลเทนนิส — คู่ผสม', 'double', 0, null],
      ['cat-pt-ms', 'sp-petanque', 'ชายเดี่ยว', 'เปตอง — ชายเดี่ยว', 'single', 0, null],
      ['cat-pt-ws', 'sp-petanque', 'หญิงเดี่ยว', 'เปตอง — หญิงเดี่ยว', 'single', 0, null],
      ['cat-pt-md', 'sp-petanque', 'ชายคู่', 'เปตอง — ชายคู่', 'double', 0, null],
      ['cat-pt-wd', 'sp-petanque', 'หญิงคู่', 'เปตอง — หญิงคู่', 'double', 0, null],
      ['cat-pt-xd', 'sp-petanque', 'คู่ผสม', 'เปตอง — คู่ผสม', 'double', 0, null],
      ['cat-es-mx', 'sp-esports', 'ทีมผสม', 'E-Sports — ทีมผสม', 'team', 1, 'fac-hum'],
    ];
    const insertCat = db.prepare(
      'INSERT INTO categories (id, sport_id, name, full_name, format, draw_confirmed, bye_faculty_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const c of categories) insertCat.run(...c);

    // Varsity reference list (verified sports)
    const varsityList = [
      ['ed-2569', '6601010102', 'นายศราวุธ นักเตะมหาลัย', 'sp-football', 'fac-eng', 'VARSITY-2569-v1', 'สำนักกิจการนักศึกษา'],
      ['ed-2569', '6602010101', 'นายธนวัฒน์ เยาวชนชาติ', 'sp-football', 'fac-sci', 'VARSITY-2569-v1', 'สำนักกิจการนักศึกษา'],
      ['ed-2569', '6601010105', 'นายปิยะพงษ์ ตัวแทนแบด', 'sp-badminton', 'fac-eng', 'VARSITY-2569-v1', 'สำนักกิจการนักศึกษา'],
    ];
    const insertVarsity = db.prepare(
      'INSERT INTO varsity_athletes (edition_id, student_id, full_name, sport_id, faculty_id, list_version, source_ref) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const va of varsityList) insertVarsity.run(...va);

    // Athletes across faculties (including multi-sport athlete 6601010101 for T07)
    const athletes = [
      ['ath-eng-1', 'ed-2569', '6601010101', 'นายพีรพล สองสนาม', 'fac-eng', 3, '0XX-XXX-XXXX', 'DRV-ID-ENG-101', 'verified', now],
      ['ath-eng-2', 'ed-2569', '6601010102', 'นายศราวุธ นักเตะมหาลัย', 'fac-eng', 3, '0XX-XXX-XXXX', 'DRV-ID-ENG-102', 'verified', now],
      ['ath-eng-3', 'ed-2569', '6601010103', 'นายภูวดล กองหลังแกร่ง', 'fac-eng', 2, '0XX-XXX-XXXX', 'DRV-ID-ENG-103', 'verified', now],
      ['ath-eng-4', 'ed-2569', '6601010104', 'นายอภิสิทธิ์ สำรองพร้อมลง', 'fac-eng', 1, '0XX-XXX-XXXX', 'DRV-ID-ENG-104', 'verified', now],
      ['ath-eng-5', 'ed-2569', '6601010105', 'นายปิยะพงษ์ ตัวแทนแบด', 'fac-eng', 2, '0XX-XXX-XXXX', 'DRV-ID-ENG-105', 'verified', now],
      ['ath-eng-6', 'ed-2569', '6601010106', 'นายธนดล ปีกซ้ายวิศวะ', 'fac-eng', 2, '0XX-XXX-XXXX', 'DRV-ID-ENG-106', 'verified', now],
      ['ath-sci-1', 'ed-2569', '6602010101', 'นายธนวัฒน์ เยาวชนชาติ', 'fac-sci', 3, '0XX-XXX-XXXX', 'DRV-ID-SCI-201', 'verified', now],
      ['ath-sci-2', 'ed-2569', '6602010102', 'นายกิตติกวิน หน้าเป้าวิทย์', 'fac-sci', 2, '0XX-XXX-XXXX', 'DRV-ID-SCI-202', 'verified', now],
      ['ath-sci-3', 'ed-2569', '6602010103', 'นายณัฐพงษ์ ตบลูกขนไก่', 'fac-sci', 2, '0XX-XXX-XXXX', 'DRV-ID-SCI-203', 'verified', now],
      ['ath-edu-1', 'ed-2569', '6603010101', 'นายสิรวิชญ์ ครุศาสตร์สู้', 'fac-edu', 3, '0XX-XXX-XXXX', 'DRV-ID-EDU-301', 'verified', now],
      ['ath-mus-1', 'ed-2569', '6604010101', 'นายก้องเกียรติ ดนตรีทอง', 'fac-mus', 2, '0XX-XXX-XXXX', 'DRV-ID-MUS-401', 'verified', now],
      ['ath-mgt-1', 'ed-2569', '6605010101', 'นายพชรพล จัดการเกม', 'fac-mgt', 3, '0XX-XXX-XXXX', 'DRV-ID-MGT-501', 'verified', now],
      ['ath-hum-1', 'ed-2569', '6606010101', 'นายชนาธิป มนุษย์แชมป์', 'fac-hum', 3, '0XX-XXX-XXXX', 'DRV-ID-HUM-601', 'verified', now],
      ['ath-ahs-1', 'ed-2569', '6607010101', 'นายวรเมธ สหเวชแข็งแกร่ง', 'fac-ahs', 2, '0XX-XXX-XXXX', 'DRV-ID-AHS-701', 'verified', now],
      ['ath-ahs-2', 'ed-2569', '6607010102', 'นายปิติพัฒน์ กองกลางสหเวช', 'fac-ahs', 3, '0XX-XXX-XXXX', 'DRV-ID-AHS-702', 'verified', now],
    ];
    const insertAth = db.prepare(
      `INSERT INTO athletes (id, edition_id, student_id, full_name, faculty_id, year_level, phone_private, id_card_doc_ref, photo_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const a of athletes) insertAth.run(...a);

    // Rosters
    const rosters = [
      ['ros-fb-eng', 'ed-2569', 'cat-fb-m', 'fac-eng', 'ฟุตบอลชาย วิศวกรรมฯ (สีแดง)', 'approved', 'passed', 'ตัวแทนมหาวิทยาลัย 1/2 คน (ผ่านเกณฑ์)', 'อนุมัติพร้อมเช็กอิน', 1, 'u-club-eng', 'u-sports', now],
      ['ros-fb-sci', 'ed-2569', 'cat-fb-m', 'fac-sci', 'ฟุตบอลชาย วิทยาศาสตร์ฯ (สีเหลือง)', 'approved', 'passed', 'ตัวแทนมหาวิทยาลัย 1/2 คน (ผ่านเกณฑ์)', 'อนุมัติพร้อมเช็กอิน', 1, 'u-club-sci', 'u-sports', now],
      ['ros-fb-edu', 'ed-2569', 'cat-fb-m', 'fac-edu', 'ฟุตบอลชาย ครุศาสตร์ (สีส้ม)', 'approved', 'passed', 'ไม่เกินโควตา', 'อนุมัติพร้อมเช็กอิน', 1, 'u-club-edu', 'u-sports', now],
      ['ros-fb-mus', 'ed-2569', 'cat-fb-m', 'fac-mus', 'ฟุตบอลชาย วิทยาลัยการดนตรี (สีน้ำเงิน)', 'approved', 'passed', 'ไม่เกินโควตา', 'อนุมัติพร้อมเช็กอิน', 1, 'u-club-mus', 'u-sports', now],
      ['ros-fb-mgt', 'ed-2569', 'cat-fb-m', 'fac-mgt', 'ฟุตบอลชาย วิทยาการจัดการ (สีฟ้า)', 'approved', 'passed', 'ไม่เกินโควตา', 'อนุมัติพร้อมเช็กอิน', 1, 'u-club-mgt', 'u-sports', now],
      ['ros-fb-hum', 'ed-2569', 'cat-fb-m', 'fac-hum', 'ฟุตบอลชาย มนุษยศาสตร์ฯ (สีเขียว)', 'approved', 'passed', 'ไม่เกินโควตา', 'อนุมัติพร้อมเช็กอิน', 1, 'u-club-hum', 'u-sports', now],
      ['ros-fb-ahs', 'ed-2569', 'cat-fb-m', 'fac-ahs', 'ฟุตบอลชาย สหเวชศาสตร์ (สีชมพู)', 'approved', 'passed', 'ไม่เกินโควตา', 'อนุมัติพร้อมเช็กอิน', 1, 'u-club-ahs', 'u-sports', now],
      ['ros-bd-eng', 'ed-2569', 'cat-bd-ms', 'fac-eng', 'แบดมินตันชายเดี่ยว วิศวกรรมฯ', 'approved', 'passed', 'ตัวแทนมหาวิทยาลัย 0/1 คน', 'อนุมัติแล้ว', 1, 'u-club-eng', 'u-sports', now],
      ['ros-bd-sci', 'ed-2569', 'cat-bd-ms', 'fac-sci', 'แบดมินตันชายเดี่ยว วิทยาศาสตร์ฯ', 'approved', 'passed', 'ตัวแทนมหาวิทยาลัย 0/1 คน', 'อนุมัติแล้ว', 1, 'u-club-sci', 'u-sports', now],
      ['ros-bb-eng', 'ed-2569', 'cat-bb-m', 'fac-eng', 'บาสเกตบอลชาย วิศวกรรมฯ', 'submitted', 'pending_manual_review', 'รอตรวจสอบ: ยังไม่มีรายชื่อตัวแทนมหาวิทยาลัยของบาสเกตบอล (ห้ามผ่านอัตโนมัติ)', '', 1, 'u-club-eng', null, now],
    ];
    const insertRoster = db.prepare(
      `INSERT INTO rosters (id, edition_id, category_id, faculty_id, team_label, status, quota_check_status, quota_note, review_note, version, submitted_by, reviewed_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const r of rosters) insertRoster.run(...r);

    // Roster members (ath-eng-1 is in BOTH Football Men AND Badminton Men's Singles -> T07!)
    const rosterMembers = [
      ['ros-fb-eng', 'ath-eng-1', '10', 'starter'],
      ['ros-fb-eng', 'ath-eng-2', '9', 'starter'],
      ['ros-fb-eng', 'ath-eng-3', '4', 'starter'],
      ['ros-fb-eng', 'ath-eng-6', '7', 'substitute'],
      ['ros-fb-sci', 'ath-sci-1', '7', 'starter'],
      ['ros-fb-sci', 'ath-sci-2', '11', 'starter'],
      ['ros-fb-edu', 'ath-edu-1', '8', 'starter'],
      ['ros-fb-mus', 'ath-mus-1', '6', 'starter'],
      ['ros-fb-mgt', 'ath-mgt-1', '14', 'starter'],
      ['ros-fb-hum', 'ath-hum-1', '5', 'starter'],
      ['ros-fb-ahs', 'ath-ahs-1', '12', 'starter'],
      ['ros-fb-ahs', 'ath-ahs-2', '8', 'starter'],
      ['ros-bd-eng', 'ath-eng-1', '1', 'starter'],
      ['ros-bd-sci', 'ath-sci-3', '1', 'starter'],
      ['ros-bb-eng', 'ath-eng-3', '23', 'starter'],
    ];
    const insertRM = db.prepare(
      'INSERT INTO roster_members (roster_id, athlete_id, jersey_no, role_in_team, is_active) VALUES (?, ?, ?, ?, 1)'
    );
    for (const rm of rosterMembers) insertRM.run(...rm);

    // Pending Replacement Request (REG-03 / T04)
    db.prepare(`
      INSERT INTO replacement_requests (id, edition_id, roster_id, category_id, faculty_id, out_athlete_id, in_athlete_id, reason, evidence_note, reported_channel, reported_by_name, status, quota_warning, conflict_warning, decision_note, decided_by, decided_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'rep-001',
      'ed-2569',
      'ros-fb-eng',
      'cat-fb-m',
      'fac-eng',
      'ath-eng-3',
      'ath-eng-4',
      'นักกีฬาข้อเท้าแพลงระหว่างซ้อม ขอเปลี่ยนตัวสำรองก่อนวันแข่ง',
      'ใบรับรองแพทย์จากห้องพยาบาล มรภ. (อ้างอิงเอกสารภายใน)',
      'web',
      'นายธีรภัทร กลไกดี',
      'pending',
      'ผ่านเกณฑ์โควตาเบื้องต้น (ตัวแทนมหาลัย 1/2 คน)',
      '',
      '',
      null,
      null,
      now
    );

    // 7-Team Football Men Bracket (exact T05: 3 QF + 2 SF + 1 3rd + 1 Final = 7 matches, fac-ahs gets Bye)
    const matches = [
      // QF1: ENG vs SCI (approved -> ENG won 2-1, advances to SF1)
      ['m-fb-qf1', 'ed-2569', 'cat-fb-m', 'FB-M-01', 'รอบแรก (ก่อนรองชนะเลิศ)', 1, 1, 'fac-eng', 'fac-sci', null, null, null, null, 'ven-football', 1, '2027-01-20', '17:00', '18:00', 'published', 'finished', 2, 1, JSON.stringify([{ minute: 18, team: 'home', text: 'วิศวกรรมฯ ทำประตูขึ้นนำ 1-0' }, { minute: 41, team: 'away', text: 'วิทยาศาสตร์ฯ ตีเสมอ 1-1' }, { minute: 55, team: 'home', text: 'วิศวกรรมฯ ยิงประตูชัย 2-1' }]), 'fac-eng', 'fac-sci', JSON.stringify({ roster_version: 1, checked_in: true, home_count: 11, away_count: 11 }), 'ใบผลฟุตบอลคู่ที่ 1 ตรวจลายเซ็นผู้ตัดสินแล้ว', 'approved', 1, 0, null, 'u-field', 'u-sports', now, null, now],
      // QF2: EDU vs MUS (submitted awaiting Sports Central approval)
      ['m-fb-qf2', 'ed-2569', 'cat-fb-m', 'FB-M-02', 'รอบแรก (ก่อนรองชนะเลิศ)', 1, 2, 'fac-edu', 'fac-mus', null, null, null, null, 'ven-football', 1, '2027-01-20', '18:30', '19:30', 'published', 'finished', 1, 0, JSON.stringify([{ minute: 33, team: 'home', text: 'ครุศาสตร์ ทำประตู 1-0' }]), 'fac-edu', 'fac-mus', JSON.stringify({ roster_version: 1, checked_in: true, home_count: 11, away_count: 11 }), 'ส่งใบผลจากสนามฟุตบอล รอฝ่ายกีฬารับรอง', 'submitted', 1, 0, null, 'u-field', null, null, null, now],
      // QF3: MGT vs HUM (live score, unverified!)
      ['m-fb-qf3', 'ed-2569', 'cat-fb-m', 'FB-M-03', 'รอบแรก (ก่อนรองชนะเลิศ)', 1, 3, 'fac-mgt', 'fac-hum', null, null, null, null, 'ven-football', 1, '2027-01-21', '17:00', '18:00', 'published', 'live', 1, 1, JSON.stringify([{ minute: 12, team: 'home', text: 'วิทยาการจัดการ นำ 1-0' }, { minute: 27, team: 'away', text: 'มนุษยศาสตร์ฯ ตีเสมอ 1-1' }]), null, null, JSON.stringify({ roster_version: 1, checked_in: true, home_count: 11, away_count: 11 }), '', 'live_unverified', 1, 0, null, 'u-field', null, null, null, now],
      // SF1: Winner QF1 (fac-eng) vs Bye (fac-ahs)
      ['m-fb-sf1', 'ed-2569', 'cat-fb-m', 'FB-M-04', 'รอบรองชนะเลิศ', 2, 1, 'fac-eng', 'fac-ahs', 'm-fb-qf1', 'winner', null, null, 'ven-football', 1, '2027-01-22', '17:00', '18:00', 'published', 'scheduled', null, null, '[]', null, null, '{}', '', 'none', 1, 0, null, null, null, null, null, now],
      // SF2: Winner QF2 vs Winner QF3
      ['m-fb-sf2', 'ed-2569', 'cat-fb-m', 'FB-M-05', 'รอบรองชนะเลิศ', 2, 2, null, null, 'm-fb-qf2', 'winner', 'm-fb-qf3', 'winner', 'ven-football', 1, '2027-01-22', '18:30', '19:30', 'published', 'scheduled', null, null, '[]', null, null, '{}', '', 'none', 1, 0, null, null, null, null, null, now],
      // 3rd Place: Loser SF1 vs Loser SF2
      ['m-fb-3rd', 'ed-2569', 'cat-fb-m', 'FB-M-06', 'ชิงอันดับ 3', 3, 1, null, null, 'm-fb-sf1', 'loser', 'm-fb-sf2', 'loser', 'ven-football', 1, '2027-01-23', '17:00', '18:00', 'published', 'scheduled', null, null, '[]', null, null, '{}', '', 'none', 1, 0, null, null, null, null, null, now],
      // Final: Winner SF1 vs Winner SF2 (Final day 2027-01-24!)
      ['m-fb-fin', 'ed-2569', 'cat-fb-m', 'FB-M-07', 'รอบชิงชนะเลิศ', 4, 1, null, null, 'm-fb-sf1', 'winner', 'm-fb-sf2', 'winner', 'ven-football', 1, '2027-01-24', '14:00', '15:00', 'published', 'scheduled', null, null, '[]', null, null, '{}', '', 'none', 1, 0, null, null, null, null, null, now],

      // Badminton 4 simultaneous courts on 2027-01-21 17:00-17:30 (sets up T06 directly!)
      ['m-bd-01', 'ed-2569', 'cat-bd-ms', 'BD-MS-01', 'รอบแรก', 1, 1, 'fac-eng', 'fac-sci', null, null, null, null, 'ven-indoor', 1, '2027-01-21', '17:00', '17:30', 'published', 'scheduled', null, null, '[]', null, null, '{}', '', 'none', 1, 0, null, null, null, null, null, now],
      ['m-bd-02', 'ed-2569', 'cat-bd-ms', 'BD-MS-02', 'รอบแรก', 1, 2, 'fac-mus', 'fac-mgt', null, null, null, null, 'ven-indoor', 2, '2027-01-21', '17:00', '17:30', 'published', 'scheduled', null, null, '[]', null, null, '{}', '', 'none', 1, 0, null, null, null, null, null, now],
      ['m-bd-03', 'ed-2569', 'cat-bd-ms', 'BD-MS-03', 'รอบแรก', 1, 3, 'fac-hum', 'fac-ahs', null, null, null, null, 'ven-indoor', 3, '2027-01-21', '17:00', '17:30', 'published', 'scheduled', null, null, '[]', null, null, '{}', '', 'none', 1, 0, null, null, null, null, null, now],
      ['m-bd-04', 'ed-2569', 'cat-bd-ws', 'BD-WS-01', 'รอบแรก', 1, 1, 'fac-edu', 'fac-sci', null, null, null, null, 'ven-indoor', 4, '2027-01-21', '17:00', '17:30', 'published', 'scheduled', null, null, '[]', null, null, '{}', '', 'none', 1, 0, null, null, null, null, null, now],

      // Finished approved Final & 3rd place for E-Sports & Volleyball Men so Medal Table & Trophy Points are immediately live!
      ['m-es-3rd', 'ed-2569', 'cat-es-mx', 'ES-MX-06', 'ชิงอันดับ 3', 3, 1, 'fac-edu', 'fac-mus', null, null, null, null, 'ven-esports', 1, '2027-01-19', '18:00', '18:40', 'published', 'finished', 2, 1, '[]', 'fac-edu', 'fac-mus', JSON.stringify({ roster_version: 1, checked_in: true }), 'รับรองผลจากห้องแข่งออนไลน์', 'approved', 1, 0, null, 'u-sports', 'u-sports', now, null, now],
      ['m-es-fin', 'ed-2569', 'cat-es-mx', 'ES-MX-07', 'รอบชิงชนะเลิศ', 4, 1, 'fac-eng', 'fac-sci', null, null, null, null, 'ven-esports', 1, '2027-01-19', '19:00', '19:40', 'published', 'finished', 2, 0, '[]', 'fac-eng', 'fac-sci', JSON.stringify({ roster_version: 1, checked_in: true }), 'รับรองผลทางการ E-Sports รอบชิง', 'approved', 1, 0, null, 'u-sports', 'u-sports', now, null, now],
      ['m-vb-3rd', 'ed-2569', 'cat-vb-m', 'VB-M-06', 'ชิงอันดับ 3', 3, 1, 'fac-hum', 'fac-mgt', null, null, null, null, 'ven-indoor', 1, '2027-01-19', '17:00', '17:50', 'published', 'finished', 2, 1, '[]', 'fac-hum', 'fac-mgt', JSON.stringify({ roster_version: 1, checked_in: true }), 'รับรองผลทางการวอลเลย์บอลชาย', 'approved', 1, 0, null, 'u-sports', 'u-sports', now, null, now],
      ['m-vb-fin', 'ed-2569', 'cat-vb-m', 'VB-M-07', 'รอบชิงชนะเลิศ', 4, 1, 'fac-sci', 'fac-ahs', null, null, null, null, 'ven-indoor', 1, '2027-01-19', '18:10', '19:00', 'published', 'finished', 2, 0, '[]', 'fac-sci', 'fac-ahs', JSON.stringify({ roster_version: 1, checked_in: true }), 'รับรองผลทางการวอลเลย์บอลชาย รอบชิง', 'approved', 1, 0, null, 'u-sports', 'u-sports', now, null, now],
    ];
    const insertMatch = db.prepare(`
      INSERT INTO matches (id, edition_id, category_id, match_code, round_name, round_order, slot_index, home_faculty_id, away_faculty_id, home_source_match_id, home_source_outcome, away_source_match_id, away_source_outcome, venue_id, court_no, match_date, start_time, end_time, schedule_status, status, home_score, away_score, live_events_json, winner_faculty_id, loser_faculty_id, checkin_json, result_sheet_note, result_status, result_version, is_frozen, freeze_reason, submitted_by, approved_by, approved_at, reschedule_note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const m of matches) insertMatch.run(...m);

    // Protests (1 normal resolved example, ready for severe protest workflow T08)
    db.prepare(`
      INSERT INTO protests (id, edition_id, match_id, contest_id, category_label, protest_type, severity, filed_by_faculty_id, filed_by_name, received_by, received_by_name, description, evidence_note, status, is_holding_result, ruling_note, decided_by, decided_by_name, decided_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'prt-001',
      'ed-2569',
      'm-fb-qf2',
      null,
      'ฟุตบอล — ทีมชาย (FB-M-02)',
      'quota',
      'severe',
      'fac-mus',
      'นางสาวคีตภัทร เสียงใส (สโมสรวิทยาลัยการดนตรี)',
      'u-field',
      'นายรณกร ประจำสนามฟุตบอล',
      'ขอตรวจสอบโควตาตัวแทนมหาวิทยาลัยของนักกีฬาหมายเลข 8 ฝั่งครุศาสตร์ในคู่ FB-M-02 (เรื่องร้ายแรง ส่งนายก อบ.นศ.)',
      'สำเนาใบลงทะเบียนหน้าสนาม (จำกัดสิทธิ์เฉพาะผู้พิจารณา)',
      'under_review',
      1,
      null,
      null,
      null,
      null,
      now,
      now
    );
    // Freeze m-fb-qf2 because of prt-001 hold!
    db.prepare('UPDATE matches SET is_frozen = 1, freeze_reason = ? WHERE id = ?').run(
      'พักการรับรองผลตามคำร้องประท้วงร้ายแรง prt-001',
      'm-fb-qf2'
    );

    // Contests (Cheerleader & Parade) — separate from Sports Trophy!
    const criteriaCheer = [
      { key: 'readiness', label: 'ความพร้อมเพรียงและจังหวะ', max: 30 },
      { key: 'creativity', label: 'ความคิดสร้างสรรค์และอัตลักษณ์คณะ', max: 30 },
      { key: 'spirit', label: 'พลังเชียร์และน้ำใจนักกีฬา', max: 25 },
      { key: 'costume', label: 'เครื่องแต่งกายและองค์ประกอบ', max: 15 },
    ];
    const criteriaParade = [
      { key: 'theme', label: 'ความสอดคล้องแนวคิดมหกรรม', max: 40 },
      { key: 'order', label: 'ความเป็นระเบียบของขบวน', max: 30 },
      { key: 'beauty', label: 'ความสวยงามและความคิดสร้างสรรค์', max: 30 },
    ];
    db.prepare('INSERT INTO contests (id, edition_id, name, round_name, criteria_json, status, approved_by, approved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      'con-cheer', 'ed-2569', 'ประกวดเชียร์ลีดเดอร์และกองเชียร์', 'รอบชิงชนะเลิศ (วันสุดท้าย)', JSON.stringify(criteriaCheer), 'judging', null, null
    );
    db.prepare('INSERT INTO contests (id, edition_id, name, round_name, criteria_json, status, approved_by, approved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      'con-parade', 'ed-2569', 'ประกวดขบวนพาเหรดคณะ', 'พิธีเปิด (วันสุดท้าย)', JSON.stringify(criteriaParade), 'approved', 'u-ceremony', now
    );

    // Hybrid contest scores: Judge 1 (digital), Judge 2 & 3 (paper) -> T09
    const cScores = [
      ['cs-01', 'con-cheer', 'u-judge-1', 'อ.ดร.สุภาพร กรรมการศิลป์', 'fac-eng', 'digital', JSON.stringify({ readiness: 28, creativity: 27, spirit: 23, costume: 14 }), 92, 'ส่งผ่านแท็บเล็ตกรรมการ', 'u-judge-1', 'อ.ดร.สุภาพร กรรมการศิลป์', 'submitted', 'ok', 1, null, now],
      ['cs-02', 'con-cheer', 'u-judge-2', 'อ.สมชาย กรรมการขบวน', 'fac-eng', 'paper', JSON.stringify({ readiness: 27, creativity: 26, spirit: 24, costume: 13 }), 90, 'IMG-SHEET-CHEER-02.jpg (แนบใบจริง)', 'u-ceremony', 'นางสาวแพรวา คุมคิวพิธี', 'submitted', 'ok', 1, null, now],
      ['cs-03', 'con-cheer', 'u-judge-3', 'อ.วราภรณ์ กรรมการเชียร์', 'fac-eng', 'paper', JSON.stringify({ readiness: 29, creativity: 28, spirit: 24, costume: 14 }), 95, 'IMG-SHEET-CHEER-03.jpg (แนบใบจริง)', 'u-ceremony', 'นางสาวแพรวา คุมคิวพิธี', 'submitted', 'ok', 1, null, now],
      ['cs-04', 'con-cheer', 'u-judge-1', 'อ.ดร.สุภาพร กรรมการศิลป์', 'fac-mus', 'digital', JSON.stringify({ readiness: 29, creativity: 29, spirit: 24, costume: 15 }), 97, 'ส่งผ่านแท็บเล็ตกรรมการ', 'u-judge-1', 'อ.ดร.สุภาพร กรรมการศิลป์', 'submitted', 'ok', 1, null, now],
      ['cs-05', 'con-parade', 'u-judge-1', 'อ.ดร.สุภาพร กรรมการศิลป์', 'fac-hum', 'digital', JSON.stringify({ theme: 38, order: 28, beauty: 29 }), 95, 'ส่งผ่านแท็บเล็ตกรรมการ', 'u-judge-1', 'อ.ดร.สุภาพร กรรมการศิลป์', 'submitted', 'ok', 1, null, now],
      ['cs-06', 'con-parade', 'u-judge-2', 'อ.สมชาย กรรมการขบวน', 'fac-edu', 'paper', JSON.stringify({ theme: 36, order: 27, beauty: 27 }), 90, 'IMG-SHEET-PARADE-01.jpg', 'u-ceremony', 'นางสาวแพรวา คุมคิวพิธี', 'submitted', 'ok', 1, null, now],
      ['cs-07', 'con-parade', 'u-judge-3', 'อ.วราภรณ์ กรรมการเชียร์', 'fac-mus', 'paper', JSON.stringify({ theme: 35, order: 26, beauty: 26 }), 87, 'IMG-SHEET-PARADE-02.jpg', 'u-ceremony', 'นางสาวแพรวา คุมคิวพิธี', 'submitted', 'ok', 1, null, now],
    ];
    const insertCS = db.prepare(`
      INSERT INTO contest_scores (id, contest_id, judge_user_id, judge_name, faculty_id, channel, scores_json, total_score, evidence_ref, entered_by, entered_by_name, status, reconcile_status, is_canonical, revision_note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const cs of cScores) insertCS.run(...cs);

    // Documents (Drive Metadata with Honest Fallback & Scoped Access)
    const docs = [
      ['doc-01', 'ed-2569', 'หนังสือขออนุญาตใช้สนามฟุตบอลกลาง มรภ.บ้านสมเด็จฯ', 'หนังสือขอใช้สนาม', 'dept-2', 'ven-football', 'tsk-02', '1AbC-BSRU-FB-VENUE-2569', 'DRV-FOLDER-BSRU-CK69', 'https://drive.google.com/file/d/1AbC-BSRU-FB-VENUE-2569/view', 'application/pdf', 'นางสาวพิมพ์ชนก สารบรรณ', 'accessible', 'internal', 'all_staff', '[]', 'v2 (อนุมัติแล้ว)', 'u-sec', now],
      ['doc-02', 'ed-2569', 'ระเบียบการแข่งขันกีฬาชงโคเกมส์ 2569 (ฉบับร่างตรวจรับ)', 'ระเบียบการแข่งขัน', 'dept-3', null, 'tsk-03', '1DeF-BSRU-RULES-2569', 'DRV-FOLDER-BSRU-CK69', 'https://drive.google.com/file/d/1DeF-BSRU-RULES-2569/view', 'application/pdf', 'นายณัฐพล กติกากลาง', 'accessible', 'public', 'all', '[]', 'v1.2', 'u-sports', now],
      ['doc-03', 'ed-2569', 'แผนผังจุดปฐมพยาบาลและช่องวิทยุสื่อสาร', 'แผนปฏิบัติงาน', 'dept-7', 'ven-football', null, '1GhI-BSRU-MED-MAP-2569', 'DRV-FOLDER-BSRU-CK69', 'https://drive.google.com/file/d/1GhI-BSRU-MED-MAP-2569/view', 'image/png', 'นางสาวนลินี ปฐมพยาบาล', 'accessible', 'internal', 'all_staff', '[]', 'v1', 'u-med', now],
      ['doc-04', 'ed-2569', 'ไฟล์เพลงมาร์ชมหาวิทยาลัยและกราฟิกเปิดงาน (AV Master)', 'ไฟล์เสียง/ภาพ AV', 'dept-9', 'ven-football', null, '1JkL-BSRU-AV-OPENING', 'DRV-FOLDER-BSRU-CK69', 'https://drive.google.com/file/d/1JkL-BSRU-AV-OPENING/view', 'audio/mpeg', 'นายภาคภูมิ คุมเสียงและจอ', 'accessible', 'internal', 'all_staff', '[]', 'v3-master', 'u-av', now],
      ['doc-05', 'ed-2569', 'หนังสือขอใช้สนามบาสเกตบอลกลางแจ้ง (รออนุมัติ)', 'หนังสือขอใช้สนาม', 'dept-2', 'ven-basket', null, '1MnO-BSRU-BB-LETTER', 'DRV-FOLDER-BSRU-CK69', 'https://drive.google.com/file/d/1MnO-BSRU-BB-LETTER/view', 'application/pdf', 'นางสาวพิมพ์ชนก สารบรรณ', 'accessible', 'internal', 'all_staff', '[]', 'v1', 'u-sec', now],
    ];
    const insertDoc = db.prepare(`
      INSERT INTO documents (id, edition_id, title, category, department_id, linked_venue_id, linked_task_id, drive_file_id, drive_folder_id, drive_url, mime_type, owner_name, access_status, visibility, allowed_roles, revoked_user_ids, version_label, uploaded_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const d of docs) insertDoc.run(...d);

    // Venue Request Letters (DOC-02)
    db.prepare(`
      INSERT INTO venue_letters (id, edition_id, doc_no, title, venue_id, use_date, time_range, coordinator_name, coordinator_phone, status, document_id, note, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('vlet-01', 'ed-2569', 'อบ.นศ. 014/2569', 'ขออนุญาตใช้สนามฟุตบอลกลางและระบบไฟส่องสว่าง', 'ven-football', '2027-01-20 ถึง 2027-01-24', '17:00 - 21:00 น. (วันสุดท้าย 08:00 - 20:00 น.)', 'นายสมศักดิ์ ผู้ดูแลสนามกลาง', '0XX-XXX-XXXX', 'approved', 'doc-01', 'อนุมัติครบทุกวันพร้อมไฟส่องสว่าง', 'u-sec', now);

    db.prepare(`
      INSERT INTO venue_letters (id, edition_id, doc_no, title, venue_id, use_date, time_range, coordinator_name, coordinator_phone, status, document_id, note, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('vlet-02', 'ed-2569', 'อบ.นศ. 018/2569', 'ขออนุญาตใช้สนามบาสเกตบอลกลางแจ้ง', 'ven-basket', '2027-01-21 ถึง 2027-01-23', '17:00 - 20:30 น.', 'นายมานะ กองอาคารสถานที่', '0XX-XXX-XXXX', 'pending_approval', 'doc-05', 'ส่งเรื่องถึงกองอาคารแล้ว รอลงนามภายในวันศุกร์', 'u-sec', now);

    // Meetings & Resolutions (DOC-01 / T02)
    db.prepare(`
      INSERT INTO meetings (id, edition_id, title, meeting_no, meeting_date, location, attendees, summary, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'mtg-01',
      'ed-2569',
      'ประชุมเตรียมความพร้อม 9 ฝ่าย และสโมสร 7 คณะ (ก่อนวันซ้อมใหญ่)',
      'ครั้งที่ 2/2569',
      '2026-12-28',
      'ห้องประชุมองค์การนักศึกษา ชั้น 3',
      'อำนวยการ, เลขานุการ, กีฬา, สถานที่, พิธีการ, ประชาสัมพันธ์, พยาบาล, สวัสดิการ, โสตฯ และตัวแทน 7 คณะ',
      'สรุปวันแข่งรอบชิงฟุตบอลวันสุดท้าย เร่งรัดตรวจรับสนามฟุตบอลกลาง และยืนยันยอดเก้าอี้/น้ำดื่มจุดบริการ',
      'u-sec',
      now
    );

    const resolutions = [
      ['res-01', 'mtg-01', 'action', 'เตรียมสนามฟุตบอลกลางและส่งฝ่ายกีฬาตรวจรับก่อนวันแข่ง', 'ตีเส้นสนาม ตรวจตาข่ายประตู ตั้งโต๊ะกรรมการ และทดสอบไฟสนาม', 'dept-4', 'u-venue', '2027-01-19', 'tsk-02', now],
      ['res-02', 'mtg-01', 'action', 'จัดทำกราฟิกประกาศตารางรอบรองฟุตบอลและผลทางการลงเพจ', 'ใช้ข้อมูลจากระบบกลางหลังฝ่ายกีฬารับรองผล', 'dept-6', 'u-pr', '2027-01-21', null, now],
      ['res-03', 'mtg-01', 'info', 'แจ้งกำหนดพิธีเปิด-ปิดและฟุตบอลรอบชิงจัดในวันสุดท้าย (24 ม.ค. 2570)', 'ทุกฝ่ายรับทราบเพื่อวางคิวเวลาให้สอดคล้องกัน', 'dept-5', 'u-ceremony', null, null, now],
    ];
    const insertRes = db.prepare(
      'INSERT INTO meeting_resolutions (id, meeting_id, kind, title, detail, department_id, owner_id, due_date, linked_task_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const r of resolutions) insertRes.run(...r);

    // Tasks & Subtasks across 9 departments (T01: returned task, submitted not 100%, stale vs overdue, no due date)
    const tasks = [
      // Parent Task 1 (Venue): has 3 subtasks -> 1 done, 1 submitted (not counted as done!), 1 returned -> progress 1/3 (33%)
      ['tsk-02', 'ed-2569', null, 'เตรียมความพร้อมสนามฟุตบอลกลางและจุดอำนวยการ', 'ผูกกับมติประชุม res-01 และเอกสารขอใช้สนาม doc-01', 'dept-4', 'u-venue', 'u-director', 'in_progress', '2027-01-19', 'ven-football', 'act-fb-final', 'res-01', 'doc-01', null, now, 'u-director', now],
      ['tsk-02-a', 'ed-2569', 'tsk-02', 'ตีเส้นสนามและตรวจความแข็งแรงตาข่ายประตู', 'ตรวจทั้ง 2 ฝั่งและจุดโทษ', 'dept-4', 'u-member-venue', 'u-venue', 'done', '2027-01-18', 'ven-football', null, null, null, null, now, 'u-venue', now],
      ['tsk-02-b', 'ed-2569', 'tsk-02', 'จัดวางเก้าอี้ 20 ตัวที่เต็นท์กรรมการสนามฟุตบอล', 'ส่งมอบต่อให้เจ้าหน้าที่สนามตรวจรับยอดจริง', 'dept-4', 'u-member-venue', 'u-venue', 'submitted', '2027-01-19', 'ven-football', null, null, null, null, now, 'u-venue', now],
      ['tsk-02-c', 'ed-2569', 'tsk-02', 'ติดตั้งป้ายจุดรวมพลและทดสอบไฟส่องสว่างรอบเย็น', 'ตรวจสอบหลอดไฟเสามุมตะวันตกเฉียงเหนือ', 'dept-4', 'u-member-venue', 'u-venue', 'returned', '2027-01-19', 'ven-football', null, null, null, 'ไฟเสาฝั่งทิศตะวันตกยังติดไม่ครบ 2 ดวง กรุณาแจ้งกองอาคารเปลี่ยนก่อนส่งตรวจใหม่', now, 'u-venue', now],

      // Sports Task (overdue example)
      ['tsk-03', 'ed-2569', null, 'ติดตามรายชื่อตัวแทนมหาวิทยาลัยของบาสเกตบอลเพื่อตรวจโควตา', 'ต้องได้เอกสารยืนยันก่อนอนุมัติรายชื่อทีมบาสเกตบอล', 'dept-3', 'u-sports', 'u-director', 'in_progress', '2026-12-28', null, null, null, 'doc-02', null, now, 'u-director', now],

      // Ceremony Task (no due date -> "รอกำหนด")
      ['tsk-04', 'ed-2569', null, 'ยืนยันรายชื่อแขกผู้มีเกียรติและคำอ่านชื่อพิธีเปิด-ปิด', 'รอมหาวิทยาลัยยืนยันลำดับประธานในพิธี', 'dept-5', 'u-ceremony', 'u-director', 'todo', null, 'ven-football', 'act-opening', null, null, null, now, 'u-director', now],

      // AV Task (stale - not updated for 5 days, not overdue)
      ['tsk-05', 'ed-2569', null, 'ซ้อมคิวเสียงเพลงมาร์ชและจอ LED รอบชิงฟุตบอล', 'ทดสอบแผนสำรองกรณีอินเทอร์เน็ตขัดข้อง', 'dept-9', 'u-av', 'u-director', 'in_progress', '2027-01-22', 'ven-football', 'act-opening', null, 'doc-04', null, staleAt, 'u-director', staleAt],

      // Medical Task
      ['tsk-06', 'ed-2569', null, 'จัดตารางเวรจุดปฐมพยาบาลประจำสนามกลางและโรงยิม', 'ยืนยันเบอร์โทรและช่องวิทยุประสานงาน', 'dept-7', 'u-med', 'u-director', 'done', '2027-01-15', 'ven-football', null, null, 'doc-03', null, now, 'u-director', now],

      // Welfare Task
      ['tsk-07', 'ed-2569', null, 'จัดส่งน้ำดื่มและถังน้ำแข็งเข้าจุดบริการสนามกลาง', 'ตรวจยอดส่ง-รับจริงและแยกถังคืนหลังจบงาน', 'dept-8', 'u-welfare', 'u-director', 'in_progress', '2027-01-20', 'ven-football', null, null, null, null, now, 'u-director', now],
    ];
    const insertTask = db.prepare(`
      INSERT INTO tasks (id, edition_id, parent_task_id, title, description, department_id, assignee_id, reviewer_id, status, due_date, linked_venue_id, linked_activity_id, linked_resolution_id, evidence_doc_id, return_reason, last_updated_at, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const t of tasks) insertTask.run(...t);

    db.prepare(`
      INSERT INTO task_history (task_id, actor_id, actor_name, from_status, to_status, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('tsk-02-c', 'u-venue', 'นายสุรชัย จัดพื้นที่', 'submitted', 'returned', 'ไฟเสาฝั่งทิศตะวันตกยังติดไม่ครบ 2 ดวง กรุณาแจ้งกองอาคารเปลี่ยนก่อนส่งตรวจใหม่', now);

    // Issues (Urgent + Cross-Department Phone Agreement)
    db.prepare(`
      INSERT INTO issues (id, edition_id, title, description, department_id, target_department_id, task_id, severity, issue_type, channel, status, escalated_to_director, contact_name, contact_phone, reported_by, reported_by_name, resolution_note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('iss-01', 'ed-2569', 'ไฟสปอร์ตไลท์สนามฟุตบอลฝั่งตะวันตกดับ 2 ดวง', 'กระทบคู่แข่งรอบเย็นเวลา 18:30 น. ต้องประสานกองอาคารเร่งเปลี่ยนหลอด', 'dept-4', 'dept-1', 'tsk-02-c', 'urgent', 'blocker', 'web', 'open', 1, 'นายสมศักดิ์ ผู้ดูแลสนามกลาง', '0XX-XXX-XXXX', 'u-venue', 'นายสุรชัย จัดพื้นที่', null, now, now);

    db.prepare(`
      INSERT INTO issues (id, edition_id, title, description, department_id, target_department_id, task_id, severity, issue_type, channel, status, escalated_to_director, contact_name, contact_phone, reported_by, reported_by_name, resolution_note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('iss-02', 'ed-2569', 'บันทึกข้อตกลงทางโทรศัพท์: ขอยืมไมค์ลอยเพิ่ม 2 ตัวสำหรับพิธีกรภาคสนาม', 'ฝ่ายพิธีการโทรตกลงกับฝ่ายโสตฯ แล้ว รับของเวลา 07:30 น. วันสุดท้าย', 'dept-5', 'dept-9', null, 'normal', 'cross_dept', 'phone', 'in_progress', 0, 'นายภาคภูมิ คุมเสียงและจอ', '0XX-XXX-XXXX', 'u-ceremony', 'นางสาวแพรวา คุมคิวพิธี', null, now, now);

    // Venue Inspection (T10: Venue checked ALL items & submitted -> still awaiting_acceptance until Sports confirms!)
    const fbChecklist = [
      { key: 'turf', label: 'สภาพพื้นสนามหญ้าและหลุมบ่อ', venue_checked: true, sports_passed: null, note: 'ตัดหญ้าเรียบร้อย' },
      { key: 'lines', label: 'เส้นสนาม เขตโทษ และมุมธง', venue_checked: true, sports_passed: null, note: 'ตีเส้นใหม่ครบ' },
      { key: 'goals', label: 'โครงประตูและตาข่ายทั้งสองฝั่ง', venue_checked: true, sports_passed: null, note: 'ยึดสมอบกแน่น' },
      { key: 'benches', label: 'ที่นั่งนักกีฬาสำรองและเต็นท์พัก', venue_checked: true, sports_passed: null, note: 'ตั้งเต็นท์ 2 หลัง' },
      { key: 'ref_table', label: 'โต๊ะกรรมการกลางและจุดรายงานตัว', venue_checked: true, sports_passed: null, note: 'พร้อมเก้าอี้รอรับยอด' },
      { key: 'lights', label: 'ระบบไฟส่องสว่างรอบเย็น', venue_checked: true, sports_passed: null, note: 'รอฝ่ายกีฬาตรวจซ้ำจุดเสาตะวันตก' },
    ];
    db.prepare(`
      INSERT INTO venue_inspections (id, venue_id, inspection_date, sport_label, items_json, status, venue_submitted_by, venue_submitted_at, sports_reviewed_by, sports_reviewed_at, review_note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('vinsp-fb-01', 'ven-football', '2026-12-30', 'ฟุตบอล — ทีมชาย', JSON.stringify(fbChecklist), 'awaiting_acceptance', 'u-venue', now, null, null, 'ฝ่ายสถานที่เช็กครบทุกข้อแล้ว รอฝ่ายกีฬาเดินตรวจรับจริง', now);

    // Equipment Lots & Transfers (T11: 100 chairs borrowed, A sends 20 to B -> pending for partial receive of 18!)
    const lots = [
      ['eq-chairs', 'ed-2569', 'เก้าอี้พลาสติกมีพนักพิง', 'ครุภัณฑ์สนาม', 'กองอาคารสถานที่ มรภ.', 1, 'ตัว', 100, 0, 0, 0, 'คลังกองอาคาร อาคาร 9', '2027-01-26', 'u-venue', null, '', 'active', now],
      ['eq-radios', 'ed-2569', 'วิทยุสื่อสาร (วอแดง) พร้อมแท่นชาร์จ', 'สื่อสาร', 'องค์การนักศึกษา BSRU', 0, 'เครื่อง', 16, 0, 0, 0, 'ห้ององค์การนักศึกษา ชั้น 3', '2027-01-25', 'u-director', 'CK-RD-01..16', '', 'active', now],
      ['eq-coolers', 'ed-2569', 'ถังน้ำแข็งขนาด 40 ลิตร (ต้องส่งคืน)', 'ภาชนะสวัสดิการ', 'กองพัฒนานักศึกษา', 1, 'ใบ', 12, 0, 0, 0, 'คลังอุปกรณ์กีฬา', '2027-01-25', 'u-welfare', 'CK-CL-01..12', '', 'active', now],
    ];
    const insertLot = db.prepare(`
      INSERT INTO equipment_lots (id, edition_id, name, category, owner_org, is_borrowed, unit, total_qty, collected_central_qty, returned_owner_qty, damaged_lost_qty, pickup_point, return_due_date, custodian_user_id, serial_prefix, return_evidence, status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const l of lots) insertLot.run(...l);

    // Holdings: A (u-venue) holds 100 chairs with 20 pending_out -> available 80!
    db.prepare('INSERT INTO equipment_holdings (lot_id, holder_user_id, holder_name, location, qty_held, qty_pending_out, qty_discrepancy) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      'eq-chairs', 'u-venue', 'นายสุรชัย จัดพื้นที่', 'คลังสนามกลาง', 100, 20, 0
    );
    db.prepare('INSERT INTO equipment_holdings (lot_id, holder_user_id, holder_name, location, qty_held, qty_pending_out, qty_discrepancy) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      'eq-radios', 'u-director', 'นายกิตติพงศ์ คุมแผนงาน', 'กองอำนวยการกลาง', 10, 0, 0
    );
    db.prepare('INSERT INTO equipment_holdings (lot_id, holder_user_id, holder_name, location, qty_held, qty_pending_out, qty_discrepancy) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      'eq-radios', 'u-ceremony', 'นางสาวแพรวา คุมคิวพิธี', 'เวทีพิธีการ', 6, 0, 0
    );
    db.prepare('INSERT INTO equipment_holdings (lot_id, holder_user_id, holder_name, location, qty_held, qty_pending_out, qty_discrepancy) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      'eq-coolers', 'u-welfare', 'นายเจษฎา จัดสวัสดิการ', 'จุดบริการน้ำสนามกลาง', 12, 0, 0
    );

    // Pending transfer of 20 chairs from u-venue (A) to u-field (B) -> ready for T11 partial receipt (18)!
    db.prepare(`
      INSERT INTO equipment_transfers (id, lot_id, from_user_id, from_name, from_location, to_user_id, to_name, to_location, sent_qty, received_qty, discrepancy_qty, status, note, recipient_note, confirmed_by, confirmed_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'trf-chairs-01',
      'eq-chairs',
      'u-venue',
      'นายสุรชัย จัดพื้นที่',
      'คลังสนามกลาง',
      'u-field',
      'นายรณกร ประจำสนามฟุตบอล',
      'เต็นท์กรรมการสนามฟุตบอล',
      20,
      null,
      0,
      'pending',
      'ส่งเก้าอี้ 20 ตัวสำหรับจุดเช็กอินและโต๊ะกรรมการฟุตบอล',
      '',
      null,
      null,
      now
    );

    // Show Cues (Day of Final: 2027-01-24) — bound via activity_id to MC Scripts & AV Cues (T12!)
    const cues = [
      ['cue-01', 'ed-2569', 'act-parade', 1, 'ตั้งขบวนพาเหรด 7 คณะ และเดินเข้าสู่สนามกลาง', '2027-01-24', '08:30', '08:30', 60, null, null, 'dept-5', JSON.stringify(['dept-1', 'dept-4', 'dept-5', 'dept-7', 'dept-8', 'dept-9']), 'ven-football', null, 'รอขบวนครบทั้ง 7 คณะที่ประตูทางเข้าฝั่งอาคาร 1', 'live', 1, 'กำหนดการฉบับเริ่มต้น', 'นางสาวแพรวา คุมคิวพิธี', '', now],
      ['cue-02', 'ed-2569', 'act-opening', 2, 'พิธีเปิดการแข่งขันชงโคเกมส์ 2569 และกล่าวปฏิญาณตน', '2027-01-24', '09:30', '09:30', 45, null, null, 'dept-5', JSON.stringify(['dept-1', 'dept-5', 'dept-6', 'dept-9']), 'ven-football', null, 'ต่อจากขบวนพาเหรดเข้าประจำจุดครบ', 'upcoming', 1, 'กำหนดการฉบับเริ่มต้น', 'นางสาวแพรวา คุมคิวพิธี', '', now],
      ['cue-03', 'ed-2569', 'act-fb-final', 3, 'การแข่งขันฟุตบอลชาย รอบชิงชนะเลิศ (วันสุดท้าย)', '2027-01-24', '14:00', '14:00', 60, null, null, 'dept-3', JSON.stringify(['dept-1', 'dept-3', 'dept-4', 'dept-6', 'dept-7', 'dept-9']), 'ven-football', 'm-fb-fin', 'ฝ่ายกีฬาตรวจรับสนามและเช็กอิน 2 ทีมรอบชิง', 'upcoming', 1, 'กำหนดการฉบับเริ่มต้น', 'นายกิตติพงศ์ คุมแผนงาน', '', now],
      ['cue-04', 'ed-2569', 'act-cheer', 4, 'การประกวดเชียร์ลีดเดอร์และกองเชียร์ 7 คณะ', '2027-01-24', '15:30', '15:30', 90, null, null, 'dept-5', JSON.stringify(['dept-1', 'dept-5', 'dept-7', 'dept-8', 'dept-9']), 'ven-football', null, 'เคลียร์ประตูฟุตบอลออกจากพื้นที่แสดง 15 นาที', 'upcoming', 1, 'กำหนดการฉบับเริ่มต้น', 'นางสาวแพรวา คุมคิวพิธี', '', now],
      ['cue-05', 'ed-2569', 'act-awards', 5, 'ประกาศผล มอบเหรียญรางวัล ถ้วยกีฬารวม และพิธีปิด', '2027-01-24', '17:15', '17:15', 60, null, null, 'dept-5', JSON.stringify(['dept-1', 'dept-3', 'dept-5', 'dept-6', 'dept-8', 'dept-9']), 'ven-football', null, 'ต้องมีผลรับรองทางการครบและผู้รับมาถึงจุดรวมตัว', 'upcoming', 1, 'กำหนดการฉบับเริ่มต้น', 'นางสาวแพรวา คุมคิวพิธี', '', now],
    ];
    const insertCue = db.prepare(`
      INSERT INTO show_cues (id, edition_id, activity_id, order_no, title, cue_date, original_time, estimated_time, duration_min, actual_start, actual_end, owner_department_id, required_departments_json, venue_id, linked_match_id, dependency_note, status, version, last_change_reason, last_announced_by, radio_text, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of cues) insertCue.run(...c);

    // Cue Responses (ACK vs Readiness separated! AV is already ACK+Ready on cue-02 so shifting cue-02 tests T12!)
    const cueResps = [
      ['cue-01', 1, 'dept-5', 1, now, 'นางสาวแพรวา คุมคิวพิธี', 'ready', '', 'web', 'นางสาวแพรวา คุมคิวพิธี', 'นางสาวแพรวา คุมคิวพิธี', now],
      ['cue-01', 1, 'dept-9', 1, now, 'นายภาคภูมิ คุมเสียงและจอ', 'ready', '', 'web', 'นายภาคภูมิ คุมเสียงและจอ', 'นายภาคภูมิ คุมเสียงและจอ', now],
      ['cue-01', 1, 'dept-4', 1, now, 'นายสุรชัย จัดพื้นที่', 'preparing', 'กำลังจัดกรวยกั้นเส้นทางขบวน', 'radio', 'นายสุรชัย จัดพื้นที่', 'นางสาวแพรวา คุมคิวพิธี', now],
      ['cue-01', 1, 'dept-8', 0, null, null, 'pending', '', 'web', null, null, now],
      ['cue-02', 1, 'dept-9', 1, now, 'นายภาคภูมิ คุมเสียงและจอ', 'ready', '', 'web', 'นายภาคภูมิ คุมเสียงและจอ', 'นายภาคภูมิ คุมเสียงและจอ', now],
      ['cue-02', 1, 'dept-6', 1, now, 'นางสาวปภาวรินท์ สื่อสารองค์กร', 'preparing', 'รอตั้งกล้องถ่ายทอดสดมุมสูง', 'web', 'นางสาวปภาวรินท์ สื่อสารองค์กร', 'นางสาวปภาวรินท์ สื่อสารองค์กร', now],
      ['cue-03', 1, 'dept-3', 1, now, 'นายณัฐพล กติกากลาง', 'ready', '', 'web', 'นายณัฐพล กติกากลาง', 'นายณัฐพล กติกากลาง', now],
      ['cue-03', 1, 'dept-7', 1, now, 'นางสาวนลินี ปฐมพยาบาล', 'ready', '', 'web', 'นางสาวนลินี ปฐมพยาบาล', 'นางสาวนลินี ปฐมพยาบาล', now],
    ];
    const insertCueResp = db.prepare(`
      INSERT INTO cue_responses (cue_id, cue_version, department_id, acknowledged, ack_at, ack_by_name, readiness, issue_reason, channel, reported_by_name, recorded_by_name, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const cr of cueResps) insertCueResp.run(...cr);

    // MC Scripts (bound to activity_id, NOT order_no!)
    const scripts = [
      ['mcs-01', 'act-parade', 'เรียนเชิญขบวนพาเหรดทั้ง 7 คณะ เข้าสู่สนามกีฬากลาง มหาวิทยาลัยราชภัฏบ้านสมเด็จเจ้าพระยา นำโดยคณะวิศวกรรมศาสตร์ฯ สีแดง ตามด้วยวิทยาศาสตร์ฯ สีเหลือง...', 'ให้ทีมสวัสดิการแจกน้ำจุดพักขบวนหลังเดินผ่านแท่นประธาน / เช็กสัญญาณกลองกับฝ่ายโสตฯ', 'ประธานในพิธี (รอยืนยันรายชื่อจริงและคำอ่านจากฝ่ายพิธีการ)', 'live', 'ขบวนสีแดงพร้อมที่ประตู 1 แล้ว', 1, now],
      ['mcs-02', 'act-opening', 'ลำดับต่อไป ขอเรียนเชิญนายกองค์การนักศึกษากล่าวรายงานวัตถุประสงค์การจัดงานชงโคเกมส์ ประจำปีการศึกษา 2569 และกราบเรียนเชิญประธานในพิธีกล่าวเปิดงานครับ', 'ส่งสัญญาณไฟเขียวให้ฝ่ายโสตฯ เปิดเพลงมาร์ชหลังประธานกดปุ่มเปิดงาน', 'นางสาวชลธิชา ประธานนักศึกษา (ชน-ทิ-ชา)', 'live', 'ตรวจสอบไมค์โพเดียมก่อนประธานขึ้น 2 นาที', 1, now],
      ['mcs-03', 'act-fb-final', 'ขอต้อนรับทุกท่านเข้าสู่การแข่งขันฟุตบอลชาย รอบชิงชนะเลิศ ชงโคเกมส์ 2569 คู่หยุดโลกประจำมหกรรม!', 'ตรวจสอบรายชื่อ 11 ตัวจริงฉบับล่าสุดจากฝ่ายกีฬาห้ามอ่านฉบับเก่า', '', 'rehearsal', 'รอผลผู้ชนะรอบรองชนะเลิศ', 1, now],
      ['mcs-04', 'act-cheer', 'เข้าสู่ช่วงเวลาแห่งสีสันและพลังสามัคคี การประกวดเชียร์ลีดเดอร์และกองเชียร์ทั้ง 7 คณะ ลำดับแรกขอเชิญคณะ...', 'แจ้งกรรมการประกวดยืนยันรับใบคะแนน/แท็บเล็ตก่อนเริ่มทีมแรก', '', 'live', '', 1, now],
      ['mcs-05', 'act-awards', 'และนี่คือช่วงเวลาแห่งความภาคภูมิใจ พิธีมอบเหรียญรางวัลและถ้วยกีฬารวม ชงโคเกมส์ 2569 ขอเรียนเชิญตัวแทนคณะผู้ได้รับรางวัลขึ้นรับบนแท่น...', 'ห้ามประกาศชื่อรายการที่ขึ้นสถานะพักผลหรือยังไม่มีผู้รับรองเด็ดขาด', '', 'live', 'ตรวจสถานะผู้รับมาถึงจุดรวมตัวด้านขวาเวที', 1, now],
    ];
    const insertScript = db.prepare(`
      INSERT INTO mc_scripts (id, activity_id, spoken_text, backstage_cue, vip_pronunciation, script_stage, controller_note, version, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const sc of scripts) insertScript.run(...sc);

    // Award Lineups (MC-02)
    db.prepare(`
      INSERT INTO award_lineups (id, edition_id, order_no, title, category_id, contest_id, presenter_name, recipient_label, staging_point, trophy_preparer, screen_file_ref, arrived_status, result_ready, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('awd-01', 'ed-2569', 1, 'รางวัล E-Sports ทีมผสม (ทอง/เงิน/ทองแดง)', 'cat-es-mx', null, 'รองอธิการบดีฝ่ายกิจการนักศึกษา', 'ทอง: วิศวกรรมฯ / เงิน: วิทยาศาสตร์ฯ / ทองแดง: ครุศาสตร์', 'เต็นท์ขวาเวที ช่อง A', 'ทีมพิธีการ (พาน 1)', 'SCREEN-AWARD-ESPORTS.png', 'arrived', 1, now);

    db.prepare(`
      INSERT INTO award_lineups (id, edition_id, order_no, title, category_id, contest_id, presenter_name, recipient_label, staging_point, trophy_preparer, screen_file_ref, arrived_status, result_ready, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('awd-02', 'ed-2569', 2, 'รางวัลวอลเลย์บอลชาย (ทอง/เงิน/ทองแดง)', 'cat-vb-m', null, 'นายกองค์การนักศึกษา', 'ทอง: วิทยาศาสตร์ฯ / เงิน: สหเวชศาสตร์ / ทองแดง: มนุษยศาสตร์ฯ', 'เต็นท์ขวาเวที ช่อง B', 'ทีมพิธีการ (พาน 2)', 'SCREEN-AWARD-VOLLEY.png', 'waiting', 1, now);

    db.prepare(`
      INSERT INTO award_lineups (id, edition_id, order_no, title, category_id, contest_id, presenter_name, recipient_label, staging_point, trophy_preparer, screen_file_ref, arrived_status, result_ready, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('awd-03', 'ed-2569', 3, 'รางวัลประกวดขบวนพาเหรด (แยกจากถ้วยกีฬา)', null, 'con-parade', 'คณบดีคณะเจ้าภาพ', 'อันดับ 1: มนุษยศาสตร์ฯ / อันดับ 2: ครุศาสตร์ / อันดับ 3: การดนตรี', 'เต็นท์ซ้ายเวที ช่อง A', 'ทีมพิธีการ (ถ้วยประกวด)', 'SCREEN-AWARD-PARADE.png', 'arrived', 1, now);

    // AV Cues (AV-01 — bound to activity_id!)
    const avCues = [
      ['av-01', 'act-parade', 'เพลงมาร์ชเดินขบวนพาเหรด + ป้ายชื่อ 7 คณะบนจอ LED', 'doc-04', 'v3-master', 'นายภาคภูมิ คุมเสียงและจอ', 'เริ่มเปิดเมื่อหัวขบวนสีแดงผ่านประตู 1', 'เฟดลงเมื่อครบ 7 คณะประจำสนาม', 1, 1, 'ไฟล์ MP3 สำรองในแฟลชไดรฟ์เครื่องมิกเซอร์หลัก (Slot A)', 0, 'ready', now],
      ['av-02', 'act-opening', 'เพลงสรรเสริญฯ + เสียงเอฟเฟกต์กดปุ่มเปิดงาน + กราฟิกโลโก้', 'doc-04', 'v3-master', 'นายภาคภูมิ คุมเสียงและจอ', 'กดเล่นทันทีหลังพิธีกรกล่าวเชิญประธาน', 'หยุดเมื่อสิ้นสุดเพลงมาร์ชเปิดงาน', 1, 1, 'เล่นจากโน้ตบุ๊กสำรอง Offline Deck B', 0, 'ready', now],
      ['av-03', 'act-fb-final', 'สกอร์บอร์ดสดฟุตบอลรอบชิง + ไมค์พากย์สนาม', null, 'v1', 'ทีมโสตฯ สนามกลาง', 'เปิดกราฟิกก่อนเป่านกหวีด 10 นาที', 'ปิดหลังจบพิธีจับมือ', 1, 0, 'ใช้ป้ายพลิกคะแนนมือของฝ่ายกีฬาหากจอขัดข้อง', 0, 'testing', now],
      ['av-04', 'act-awards', 'เพลงรับรางวัล (Fanfare) + สไลด์รายชื่อผู้รับรางวัล', 'doc-04', 'v2', 'นายภาคภูมิ คุมเสียงและจอ', 'เปิดเสียง Fanfare ทุกครั้งที่พิธีกรขานชื่อคณะ', 'เฟดลงเมื่อถ่ายภาพรวมเสร็จ', 0, 0, 'ไฟล์เสียงในเครื่อง Offline Deck B', 0, 'pending', now],
    ];
    const insertAV = db.prepare(`
      INSERT INTO av_cues (id, activity_id, media_title, document_id, file_version, operator_name, start_trigger, stop_trigger, mic_tested, screen_tested, backup_plan, using_backup, status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const av of avCues) insertAV.run(...av);

    // Welfare Items (WEL-01: exact PRD example -> requested 100, dispatched 80, received 75!)
    db.prepare(`
      INSERT INTO welfare_items (id, edition_id, service_point, activity_round, item_name, unit, is_consumable, linked_equipment_lot_id, requested_qty, dispatched_qty, received_qty, remaining_qty, coordinator_name, note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('wel-01', 'ed-2569', 'จุดบริการสนามฟุตบอลกลาง (เต็นท์ 1)', 'รอบขบวนพาเหรดและพิธีเปิด', 'น้ำดื่มขวด (ของสิ้นเปลือง)', 'แพ็ก', 1, null, 100, 80, 75, 62, 'นายเจษฎา จัดสวัสดิการ', 'ตัวอย่างตาม PRD: ขอ 100 ส่ง 80 รับจริง 75 (ต้องส่งเพิ่ม 20 + ตรวจส่วนต่าง 5 = ขาดรวม 25)', now);

    db.prepare(`
      INSERT INTO welfare_items (id, edition_id, service_point, activity_round, item_name, unit, is_consumable, linked_equipment_lot_id, requested_qty, dispatched_qty, received_qty, remaining_qty, coordinator_name, note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('wel-02', 'ed-2569', 'จุดบริการโรงยิมเนเซียมกลาง', 'รอบแข่งขันแบดมินตัน-วอลเลย์บอล', 'ข้าวกล่องเจ้าหน้าที่และกรรมการ', 'กล่อง', 1, null, 60, 60, 60, 18, 'นายเจษฎา จัดสวัสดิการ', 'แจกครบช่วงเย็นแล้ว เหลือสำรอง 18 กล่อง', now);

    db.prepare(`
      INSERT INTO welfare_items (id, edition_id, service_point, activity_round, item_name, unit, is_consumable, linked_equipment_lot_id, requested_qty, dispatched_qty, received_qty, remaining_qty, coordinator_name, note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('wel-03', 'ed-2569', 'จุดบริการสนามฟุตบอลกลาง (เต็นท์ 1)', 'ตลอดวันสุดท้าย', 'ถังน้ำแข็ง 40 ลิตร (ภาชนะต้องส่งคืน)', 'ใบ', 0, 'eq-coolers', 6, 6, 6, 6, 'นายเจษฎา จัดสวัสดิการ', 'แยกติดตามการคืนในทะเบียนอุปกรณ์ eq-coolers', now);

    // Medical Stations & Dispatches (MED-01: operational coordination ONLY, no diagnoses/photos)
    db.prepare(`
      INSERT INTO medical_stations (id, name, venue_id, shift_label, coordinator_name, phone, radio_channel, readiness_status, staff_count, needs_backup, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('med-st-1', 'จุดพยาบาลหลัก สนามฟุตบอลกลาง', 'ven-football', 'เวร 08:00 - 20:00 น.', 'นางสาวนลินี ปฐมพยาบาล', '0XX-XXX-XXXX', 'CH-07 (พยาบาล)', 'ready', 4, 0, now);

    db.prepare(`
      INSERT INTO medical_stations (id, name, venue_id, shift_label, coordinator_name, phone, radio_channel, readiness_status, staff_count, needs_backup, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('med-st-2', 'จุดพยาบาลย่อย โรงยิมเนเซียมกลาง', 'ven-indoor', 'เวร 16:30 - 21:00 น.', 'ทีมพยาบาลเวรเย็น', '0XX-XXX-XXXX', 'CH-07 (พยาบาล)', 'needs_support', 2, 1, now);

    db.prepare(`
      INSERT INTO medical_dispatches (id, station_id, location_text, reported_time, summary_ops, urgency, status, responder_name, reported_by_name, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('med-d-01', 'med-st-2', 'โรงยิมเนเซียม คอร์ต 2 (ขอบสนาม)', '17:20', 'ขอทีมปฐมพยาบาลและน้ำแข็งประคบเบื้องต้น 1 ชุด (งดระบุข้อมูลส่วนตัว)', 'normal', 'on_site', 'ทีมพยาบาลเวรเย็น', 'เจ้าหน้าที่สนามโรงยิม', now);

    // PR Posts (PR-01)
    db.prepare(`
      INSERT INTO pr_posts (id, edition_id, title, channel, post_type, body_text, linked_match_id, linked_match_version, linked_cue_id, linked_cue_version, status, needs_update, stale_reason, published_by, published_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'pr-01',
      'ed-2569',
      'สรุปผลทางการ ฟุตบอลชาย รอบแรก คู่ที่ 1 วิศวกรรมฯ ชนะ วิทยาศาสตร์ฯ 2-1',
      'หน้าเว็บสาธารณะ / เพจ อบ.นศ.',
      'result',
      'ผลรับรองทางการจากฝ่ายกีฬา: คณะวิศวกรรมศาสตร์ฯ (สีแดง) ชนะ คณะวิทยาศาสตร์ฯ (สีเหลือง) 2-1 ประตู ผ่านเข้าสู่รอบรองชนะเลิศพบคณะสหเวชศาสตร์ (สีชมพู)',
      'm-fb-qf1',
      1,
      null,
      null,
      'published',
      0,
      '',
      'นางสาวปภาวรินท์ สื่อสารองค์กร',
      now,
      now
    );

    db.prepare(`
      INSERT INTO pr_posts (id, edition_id, title, channel, post_type, body_text, linked_match_id, linked_match_version, linked_cue_id, linked_cue_version, status, needs_update, stale_reason, published_by, published_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'pr-02',
      'ed-2569',
      'ประกาศกำหนดการวันสุดท้าย ชงโคเกมส์ 2569 (ขบวนพาเหรด-พิธีเปิด-ฟุตบอลรอบชิง)',
      'หน้าเว็บสาธารณะ / Canva Poster',
      'schedule',
      'วันอาทิตย์ที่ 24 มกราคม 2570 เริ่มตั้งขบวนพาเหรด 08:30 น. พิธีเปิด 09:30 น. ฟุตบอลชายรอบชิง 14:00 น. เชียร์ลีดเดอร์ 15:30 น. มอบรางวัลและพิธีปิด 17:15 น.',
      null,
      null,
      'cue-01',
      1,
      'published',
      0,
      '',
      'นางสาวปภาวรินท์ สื่อสารองค์กร',
      now,
      now
    );

    // Seed Notifications
    const notifs = [
      ['ntf-01', 'u-member-venue', null, 'dept-4', null, 'warning', 'งานถูกส่งคืนแก้ไข: ติดตั้งป้ายและไฟสนาม', 'หัวหน้าฝ่ายสถานที่ส่งคืนพร้อมเหตุผล: ไฟเสาฝั่งทิศตะวันตกยังติดไม่ครบ 2 ดวง', 'tasks', 'tsk-02-c', 0, 0, now],
      ['ntf-02', null, 'president', null, null, 'urgent', 'คำร้องประท้วงร้ายแรงรอพิจารณา (FB-M-02)', 'สโมสรวิทยาลัยการดนตรียื่นตรวจโควตาตัวแทนมหาลัย ระบบพักการรับรองผลคู่ FB-M-02 แล้ว', 'matches', 'prt-001', 0, 0, now],
      ['ntf-03', 'u-field', null, 'dept-3', null, 'info', 'มีรายการส่งมอบอุปกรณ์รอตรวจรับ: เก้าอี้ 20 ตัว', 'ฝ่ายสถานที่ส่งเก้าอี้ 20 ตัวมาที่เต็นท์กรรมการสนามฟุตบอล กรุณานับยอดจริงและกดยืนยัน', 'equipment', 'trf-chairs-01', 0, 0, now],
      ['ntf-04', null, 'sports_lead', 'dept-3', null, 'warning', 'สนามฟุตบอลกลางส่งตรวจรับแล้ว (รอฝ่ายกีฬายืนยัน)', 'ฝ่ายสถานที่เช็กครบทุกข้อแล้ว กรุณาเดินตรวจรับก่อนใช้งานจริง', 'venues', 'vinsp-fb-01', 0, 0, now],
      ['ntf-05', null, 'director', 'dept-1', null, 'urgent', 'ปัญหาเร่งด่วน: ไฟสปอร์ตไลท์สนามฟุตบอลดับ 2 ดวง', 'ฝ่ายสถานที่แจ้งเร่งด่วน กระทบคู่แข่งรอบเย็นเวลา 18:30 น.', 'tasks', 'iss-01', 0, 0, now],
    ];
    const insertNotif = db.prepare(`
      INSERT INTO notifications (id, target_user_id, target_role, target_department_id, target_faculty_id, severity, title, message, link_module, link_entity_id, is_read, is_resolved, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const n of notifs) insertNotif.run(...n);

    // MVP v1.1 Fresh-Seed Demo: pre-open check-in window & initial draft lineups on playable Football SF1 (m-fb-sf1: fac-eng vs fac-ahs, ven-football)
    // Allows u-club-eng + u-field + athlete portal walkthrough immediately without waiting for match date!
    const demoClock = require('../services/passes').toBangkokIso;
    const opensAt = demoClock(new Date(Date.now() - 60 * 1000));
    const closesAt = demoClock(new Date(Date.now() + 2 * 3600 * 1000));
    db.prepare(`
      INSERT INTO match_checkin_windows (match_id, open_at, close_at, is_override, needs_recheck, manual_override_state, updated_by, updated_at)
      VALUES ('m-fb-sf1', ?, ?, 1, 0, 'auto', 'u-sports', ?)
    `).run(opensAt, closesAt, new Date().toISOString());

    db.prepare(`
      INSERT INTO match_window_logs (match_id, action, actor_id, actor_name, actor_role, before_open_at, before_close_at, after_open_at, after_close_at, reason, created_at)
      VALUES ('m-fb-sf1', 'open_now', 'u-sports', 'นายณัฐพล กติกากลาง', 'sports_lead', '2027-01-22T16:00:00+07:00', '2027-01-22T16:45:00+07:00', ?, ?, 'เปิดช่วงเช็กอินเฉพาะแมตช์สาธิตล่วงหน้าเพื่อให้ทดสอบได้ทันทีโดยไม่ต้องรอวันแข่ง', ?)
    `).run(opensAt, closesAt, new Date().toISOString());

    // Seed draft lineups for m-fb-sf1 (unlocked so u-club-eng can edit & u-field can review/lock)
    db.prepare(`
      INSERT INTO match_lineups (id, match_id, faculty_id, roster_id, roster_version, lineup_version, status, updated_by, updated_at)
      VALUES ('lu-m-fb-sf1-fac-eng', 'm-fb-sf1', 'fac-eng', 'ros-fb-eng', 1, 1, 'draft', 'u-club-eng', ?)
    `).run(now);
    const seedEngEntries = [
      ['lu-m-fb-sf1-fac-eng', 'm-fb-sf1', 'fac-eng', 'ath-eng-1', 'per-ed-2569-6601010101', 'starter', '10', 1],
      ['lu-m-fb-sf1-fac-eng', 'm-fb-sf1', 'fac-eng', 'ath-eng-2', 'per-ed-2569-6601010102', 'starter', '9', 2],
      ['lu-m-fb-sf1-fac-eng', 'm-fb-sf1', 'fac-eng', 'ath-eng-3', 'per-ed-2569-6601010103', 'substitute', '4', 3],
      ['lu-m-fb-sf1-fac-eng', 'm-fb-sf1', 'fac-eng', 'ath-eng-6', 'per-ed-2569-6601010106', 'substitute', '7', 4],
    ];
    const insLuEntry = db.prepare(`
      INSERT INTO match_lineup_entries (lineup_id, match_id, faculty_id, athlete_id, person_id, role_type, jersey_no, position_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const e of seedEngEntries) insLuEntry.run(...e);

    db.prepare(`
      INSERT INTO match_lineups (id, match_id, faculty_id, roster_id, roster_version, lineup_version, status, updated_by, updated_at)
      VALUES ('lu-m-fb-sf1-fac-ahs', 'm-fb-sf1', 'fac-ahs', 'ros-fb-ahs', 1, 1, 'draft', 'u-club-ahs', ?)
    `).run(now);
    insLuEntry.run('lu-m-fb-sf1-fac-ahs', 'm-fb-sf1', 'fac-ahs', 'ath-ahs-1', 'per-ed-2569-6607010101', 'starter', '12', 1);
    insLuEntry.run('lu-m-fb-sf1-fac-ahs', 'm-fb-sf1', 'fac-ahs', 'ath-ahs-2', 'per-ed-2569-6607010102', 'starter', '8', 2);

    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

module.exports = { seedIfEmpty };

})();modules["db/seed"]=module.exports;}

{const module={};(function(){
'use strict';

const { ROLE_LABELS, isStaff, isLead, requireRoles, logAudit, createNotification } = require('../auth');
const { computeStandings } = require('../services/competition');

function parseJsonSafe(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

function canUserAccessDocument(doc, user) {
  if (!doc) return false;
  if (doc.access_status !== 'accessible') {
    return ['admin_year', 'secretary', 'director'].includes(user.role);
  }
  const revoked = parseJsonSafe(doc.revoked_user_ids, []);
  if (revoked.includes(user.id)) return false;
  if (doc.visibility === 'public') return true;
  if (user.role === 'public') return false;
  if (doc.allowed_roles === 'all' || doc.allowed_roles === 'all_staff') {
    return isStaff(user);
  }
  const allowed = doc.allowed_roles.split(',').map((s) => s.trim());
  return allowed.includes(user.role) || ['admin_year', 'director', 'president'].includes(user.role);
}

function isNotificationForUser(n, user) {
  if (!n || !user || user.role === 'public') return false;
  if (n.target_user_id && n.target_user_id === user.id) return true;
  if (n.target_role && n.target_role === user.role) return true;
  if (n.target_department_id && user.department_id && n.target_department_id === user.department_id) return true;
  if (n.target_faculty_id && user.faculty_id && n.target_faculty_id === user.faculty_id) return true;
  if (!n.target_user_id && !n.target_role && !n.target_department_id && !n.target_faculty_id && isStaff(user)) return true;
  return false;
}

function getNotificationsForUser(db, user) {
  if (!user || user.role === 'public') return [];
  const all = db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 40').all();
  return all.filter((n) => isNotificationForUser(n, user));
}

function sanitizeDocumentForNonStaff(doc) {
  return {
    id: doc.id,
    title: doc.title,
    category: doc.category,
    version_label: doc.version_label,
    drive_url: doc.drive_url,
    mime_type: doc.mime_type,
    visibility: doc.visibility,
    access_status: doc.access_status,
    updated_at: doc.updated_at,
  };
}

function enrichTasks(db) {
  const tasks = db.prepare(`
    SELECT t.*, d.name AS department_name, d.short_name AS department_short,
           u1.full_name AS assignee_name, u2.full_name AS reviewer_name,
           v.name AS venue_name
    FROM tasks t
    LEFT JOIN departments d ON d.id = t.department_id
    LEFT JOIN users u1 ON u1.id = t.assignee_id
    LEFT JOIN users u2 ON u2.id = t.reviewer_id
    LEFT JOIN venues v ON v.id = t.linked_venue_id
    ORDER BY CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END, t.due_date ASC, t.created_at ASC
  `).all();

  const historyRows = db.prepare('SELECT * FROM task_history ORDER BY created_at DESC').all();
  const histByTask = new Map();
  for (const h of historyRows) {
    if (!histByTask.has(h.task_id)) histByTask.set(h.task_id, []);
    histByTask.get(h.task_id).push(h);
  }

  const today = new Date().toISOString().slice(0, 10);
  const staleCutoffMs = Date.now() - 3 * 24 * 60 * 60 * 1000;

  const subtasksByParent = new Map();
  for (const t of tasks) {
    if (t.parent_task_id) {
      if (!subtasksByParent.has(t.parent_task_id)) subtasksByParent.set(t.parent_task_id, []);
      subtasksByParent.get(t.parent_task_id).push(t);
    }
  }

  return tasks.map((t) => {
    const subs = subtasksByParent.get(t.id) || [];
    let progressPct = 0;
    let approvedSubtasks = 0;
    if (subs.length > 0) {
      approvedSubtasks = subs.filter((s) => s.status === 'done').length;
      // PRD: Never show 100% if any subtask is returned, submitted, or incomplete!
      progressPct = Math.round((approvedSubtasks / subs.length) * 100);
      if (approvedSubtasks < subs.length && progressPct >= 100) progressPct = 99;
    } else {
      // Submitted is NOT done!
      progressPct = t.status === 'done' ? 100 : t.status === 'submitted' ? 80 : t.status === 'in_progress' ? 40 : t.status === 'returned' ? 25 : 0;
    }

    const isOverdue = Boolean(t.due_date && t.due_date < today && t.status !== 'done');
    const lastMs = Date.parse(t.last_updated_at || t.created_at);
    const isStale = Boolean(!isOverdue && t.status !== 'done' && !Number.isNaN(lastMs) && lastMs < staleCutoffMs);

    return {
      ...t,
      due_label: t.due_date || 'รอกำหนด',
      subtask_total: subs.length,
      subtask_approved: approvedSubtasks,
      progress_pct: progressPct,
      is_overdue: isOverdue,
      is_stale: isStale,
      history: histByTask.get(t.id) || [],
    };
  });
}

function registerCoreRoutes(router, { db, broadcast }) {
  // Bootstrap metadata + active identity
  router.get('/api/bootstrap', ({ user }) => {
    const staff = isStaff(user);
    const rawEdition = db.prepare('SELECT * FROM editions LIMIT 1').get();
    const edition = staff || !rawEdition
      ? rawEdition
      : {
          id: rawEdition.id,
          year_be: rawEdition.year_be,
          name: rawEdition.name,
          status: rawEdition.status,
          final_day: rawEdition.final_day,
          points_formula_enabled: rawEdition.points_formula_enabled,
          gold_points: rawEdition.gold_points,
          silver_points: rawEdition.silver_points,
          bronze_points: rawEdition.bronze_points,
          formula_version: rawEdition.formula_version,
        };
    const departments = db.prepare('SELECT * FROM departments ORDER BY order_no').all();
    const rawFaculties = db.prepare('SELECT id, code, name, short_name, color_name, color_hex, coordinator_name FROM faculties ORDER BY id').all();
    const faculties = rawFaculties.map((f) => {
      if (staff) return f;
      if (user.role === 'club' && f.id === user.faculty_id) return f;
      return {
        id: f.id,
        code: f.code,
        name: f.name,
        short_name: f.short_name,
        color_name: f.color_name,
        color_hex: f.color_hex,
      };
    });
    const rawSports = db.prepare('SELECT * FROM sports ORDER BY id').all();
    const sports = staff || user.role === 'club'
      ? rawSports
      : rawSports.map(({ varsity_list_status, varsity_list_version, varsity_list_source, ...pubSport }) => pubSport);
    const categories = db.prepare('SELECT * FROM categories ORDER BY sport_id, id').all();
    const users = db.prepare('SELECT id, full_name, title, role, department_id, faculty_id, venue_scope, radio_channel FROM users WHERE is_active = 1 ORDER BY id').all();
    const notifications = getNotificationsForUser(db, user);

    const safeActiveUser = staff
      ? {
          id: user.id,
          full_name: user.full_name,
          title: user.title,
          role: user.role,
          role_label: ROLE_LABELS[user.role] || user.role,
          department_id: user.department_id,
          faculty_id: user.faculty_id,
          venue_scope: user.venue_scope,
          radio_channel: user.radio_channel,
          is_active: user.is_active,
        }
      : {
          id: user.id,
          full_name: user.full_name,
          title: user.title,
          role: user.role,
          role_label: ROLE_LABELS[user.role] || user.role,
          department_id: user.department_id,
          faculty_id: user.faculty_id,
          is_active: user.is_active,
        };

    const demoUsers = [
      ...users.map((u) => (staff
        ? { ...u, role_label: ROLE_LABELS[u.role] || u.role }
        : {
            id: u.id,
            full_name: u.full_name,
            title: u.title,
            role: u.role,
            role_label: ROLE_LABELS[u.role] || u.role,
            department_id: u.department_id,
            faculty_id: u.faculty_id,
          })),
      {
        id: 'u-public',
        full_name: 'ผู้ชมทั่วไป (สาธารณะ)',
        title: 'ดูเฉพาะข้อมูลที่ประกาศแล้ว',
        role: 'public',
        role_label: ROLE_LABELS.public,
        department_id: null,
        faculty_id: null,
      },
    ];

    return {
      user: safeActiveUser,
      role_labels: ROLE_LABELS,
      demo_users: demoUsers,
      edition,
      departments,
      faculties,
      sports,
      categories,
      notifications,
      server_time: new Date().toISOString(),
    };
  });

  // Role-aware Home Dashboard
  router.get('/api/dashboard', ({ user }) => {
    if (user.role === 'public') {
      const standings = computeStandings(db);
      const publishedPosts = db.prepare("SELECT id, title, channel, post_type, body_text, published_by, published_at FROM pr_posts WHERE status = 'published' ORDER BY published_at DESC LIMIT 5").all();
      const liveMatches = db.prepare("SELECT COUNT(*) AS cnt FROM matches WHERE schedule_status = 'published' AND status = 'live'").get().cnt;
      return { mode: 'public', standings, published_posts: publishedPosts, live_matches_count: liveMatches };
    }

    // Restrict club and judge dashboards: no internal issues, cues, private rosters, pending matches, protests, or internal contacts/radio
    if (user.role === 'club' || user.role === 'judge') {
      const standings = computeStandings(db);
      return {
        mode: user.role,
        my_tasks: [],
        my_returned: [],
        review_queue: [],
        my_pending_transfers: [],
        all_pending_transfers_count: 0,
        dept_summary: [],
        urgent_issues: [],
        open_issues: [],
        unready_cues: [],
        awaiting_inspections: [],
        pending_matches: [],
        open_protests: [],
        medical_summary: [],
        standings_top: standings.medal_table.slice(0, 4),
      };
    }

    const tasks = enrichTasks(db);
    const departments = db.prepare('SELECT * FROM departments ORDER BY order_no').all();
    const issues = db.prepare("SELECT * FROM issues WHERE status != 'resolved' ORDER BY CASE WHEN severity = 'urgent' THEN 0 ELSE 1 END, created_at DESC").all();
    const cues = db.prepare('SELECT * FROM show_cues ORDER BY order_no').all();
    const cueResps = db.prepare('SELECT * FROM cue_responses').all();
    const pendingTransfers = db.prepare("SELECT t.*, l.name AS lot_name, l.unit FROM equipment_transfers t JOIN equipment_lots l ON l.id = t.lot_id WHERE t.status = 'pending'").all();
    const inspections = db.prepare("SELECT vi.*, v.name AS venue_name FROM venue_inspections vi JOIN venues v ON v.id = vi.venue_id WHERE vi.status = 'awaiting_acceptance'").all();
    const canSeePendingMatches = ['sports_lead', 'field_staff', 'director', 'president'].includes(user.role);
    const rawPendingMatches = canSeePendingMatches
      ? db.prepare(`
          SELECT m.id, m.match_code, m.category_id, c.full_name AS category_name, m.round_name,
                 m.venue_id, m.match_date, m.start_time, m.end_time, m.status, m.result_status,
                 m.home_faculty_id, m.away_faculty_id, m.home_score, m.away_score, m.is_frozen, m.updated_at
          FROM matches m
          JOIN categories c ON c.id = m.category_id
          WHERE m.result_status = 'submitted'
        `).all()
      : [];
    const pendingMatches = user.role === 'field_staff' && user.venue_scope
      ? rawPendingMatches.filter((m) => m.venue_id === user.venue_scope)
      : rawPendingMatches;
    const openProtests = ['president', 'director', 'sports_lead', 'admin_year'].includes(user.role)
      ? db.prepare("SELECT * FROM protests WHERE status != 'closed' AND status != 'dismissed' AND status != 'resolved' ORDER BY CASE WHEN severity = 'severe' THEN 0 ELSE 1 END, created_at DESC").all()
      : [];
    const medicalStations = db.prepare('SELECT id, name, readiness_status, needs_backup, staff_count, radio_channel, phone FROM medical_stations').all();

    // Department progress summary (for Director / President / Admin)
    const deptSummary = departments.map((d) => {
      const deptTasks = tasks.filter((t) => t.department_id === d.id && !t.parent_task_id);
      const allDeptTasks = tasks.filter((t) => t.department_id === d.id);
      const done = allDeptTasks.filter((t) => t.status === 'done').length;
      const returned = allDeptTasks.filter((t) => t.status === 'returned').length;
      const overdue = allDeptTasks.filter((t) => t.is_overdue).length;
      const stale = allDeptTasks.filter((t) => t.is_stale).length;
      const openIssues = issues.filter((i) => i.department_id === d.id || i.target_department_id === d.id).length;
      const lastUpdated = allDeptTasks.reduce((max, t) => (t.last_updated_at > max ? t.last_updated_at : max), '');
      return {
        ...d,
        main_tasks: deptTasks.length,
        total_tasks: allDeptTasks.length,
        done_tasks: done,
        returned_tasks: returned,
        overdue_tasks: overdue,
        stale_tasks: stale,
        open_issues: openIssues,
        last_updated_at: lastUpdated || null,
      };
    });

    // Cue readiness summary
    const unreadyCues = cues.map((c) => {
      const reqDepts = parseJsonSafe(c.required_departments_json, []);
      const latestResps = cueResps.filter((r) => r.cue_id === c.id && r.cue_version === c.version);
      const respMap = new Map(latestResps.map((r) => [r.department_id, r]));
      const notAcked = reqDepts.filter((dep) => !respMap.get(dep)?.acknowledged);
      const notReady = reqDepts.filter((dep) => respMap.get(dep)?.readiness !== 'ready');
      return {
        id: c.id,
        title: c.title,
        estimated_time: c.estimated_time,
        version: c.version,
        status: c.status,
        required_count: reqDepts.length,
        not_acked_depts: notAcked,
        not_ready_depts: notReady,
      };
    });

    const myTasks = tasks.filter((t) => t.assignee_id === user.id || (user.department_id && t.department_id === user.department_id));
    const myReturned = myTasks.filter((t) => t.status === 'returned');
    const reviewQueue = isLead(user)
      ? tasks.filter((t) => t.status === 'submitted' && (['director', 'president', 'admin_year'].includes(user.role) || t.department_id === user.department_id))
      : [];
    const myPendingTransfers = pendingTransfers.filter((tr) => tr.to_user_id === user.id);

    const standings = computeStandings(db);

    return {
      mode: user.role,
      my_tasks: myTasks.slice(0, 8),
      my_returned: myReturned,
      review_queue: reviewQueue,
      my_pending_transfers: myPendingTransfers,
      all_pending_transfers_count: pendingTransfers.length,
      dept_summary: deptSummary,
      urgent_issues: issues.filter((i) => i.severity === 'urgent'),
      open_issues: issues,
      unready_cues: unreadyCues,
      awaiting_inspections: inspections,
      pending_matches: pendingMatches,
      open_protests: openProtests,
      medical_summary: medicalStations,
      standings_top: standings.medal_table.slice(0, 4),
    };
  });

  // Notifications (strictly scoped to recipient — no action on others' notifications)
  router.post('/api/notifications/:id/read', ({ params, user }) => {
    requireRoles(user, Object.keys(ROLE_LABELS).filter((r) => r !== 'public'));
    const notif = db.prepare('SELECT * FROM notifications WHERE id = ?').get(params.id);
    if (!notif) {
      const err = new Error('ไม่พบการแจ้งเตือนที่ระบุ');
      err.statusCode = 404;
      throw err;
    }
    if (!isNotificationForUser(notif, user)) {
      const err = new Error('ไม่มีสิทธิ์ดำเนินการกับการแจ้งเตือนของผู้อื่น');
      err.statusCode = 403;
      throw err;
    }
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(params.id);
    return { ok: true };
  });

  router.post('/api/notifications/:id/resolve', ({ params, user }) => {
    requireRoles(user, Object.keys(ROLE_LABELS).filter((r) => r !== 'public'));
    const notif = db.prepare('SELECT * FROM notifications WHERE id = ?').get(params.id);
    if (!notif) {
      const err = new Error('ไม่พบการแจ้งเตือนที่ระบุ');
      err.statusCode = 404;
      throw err;
    }
    if (!isNotificationForUser(notif, user)) {
      const err = new Error('ไม่มีสิทธิ์ดำเนินการกับการแจ้งเตือนของผู้อื่น');
      err.statusCode = 403;
      throw err;
    }
    db.prepare('UPDATE notifications SET is_read = 1, is_resolved = 1 WHERE id = ?').run(params.id);
    return { ok: true };
  });

  // Audit logs
  router.get('/api/audit-logs', ({ user }) => {
    requireRoles(user, ['director', 'president', 'admin_year'], 'เฉพาะฝ่ายอำนวยการ นายก อบ.นศ. และผู้ดูแลปีงานเท่านั้นที่เปิดดูประวัติการแก้ไขได้');
    return {
      logs: db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100').all(),
    };
  });

  // ======================== TASKS & ISSUES ========================
  router.get('/api/tasks', ({ user, query }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่เข้าถึงระบบงานภายในได้');
      err.statusCode = 403;
      throw err;
    }
    let list = enrichTasks(db);
    if (query.department_id) list = list.filter((t) => t.department_id === query.department_id);
    if (query.status) list = list.filter((t) => t.status === query.status);
    if (query.mine === '1') list = list.filter((t) => t.assignee_id === user.id);
    return { tasks: list };
  });

  router.post('/api/tasks', ({ user, body }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่สร้างงานได้');
      err.statusCode = 403;
      throw err;
    }
    const title = String(body.title || '').trim();
    if (!title) {
      const err = new Error('กรุณาระบุชื่องานที่ต้องส่งมอบ');
      err.statusCode = 400;
      throw err;
    }
    // Non-leads can only create subtasks inside their own department
    const deptId = body.department_id || user.department_id || 'dept-1';
    if (!isLead(user) && deptId !== user.department_id) {
      const err = new Error('สมาชิกสามารถสร้างงานย่อยได้เฉพาะภายในฝ่ายของตนเอง');
      err.statusCode = 403;
      throw err;
    }

    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const id = `tsk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const now = new Date().toISOString();
    const dueDate = body.due_date ? String(body.due_date).trim() : null;

    db.prepare(`
      INSERT INTO tasks (id, edition_id, parent_task_id, title, description, department_id, assignee_id, reviewer_id, status, due_date, linked_venue_id, linked_activity_id, linked_resolution_id, evidence_doc_id, last_updated_at, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'todo', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      edition.id,
      body.parent_task_id || null,
      title,
      String(body.description || ''),
      deptId,
      body.assignee_id || user.id,
      body.reviewer_id || user.id,
      dueDate || null,
      body.linked_venue_id || null,
      body.linked_activity_id || null,
      body.linked_resolution_id || null,
      body.evidence_doc_id || null,
      now,
      user.id,
      now
    );

    db.prepare('INSERT INTO task_history (task_id, actor_id, actor_name, from_status, to_status, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      id, user.id, user.full_name, null, 'todo', 'สร้างงานใหม่', now
    );
    logAudit(db, user, 'task.create', 'task', id, null, { title, department_id: deptId, due_date: dueDate });
    if (body.assignee_id && body.assignee_id !== user.id) {
      createNotification(db, {
        target_user_id: body.assignee_id,
        severity: 'info',
        title: `ได้รับมอบหมายงานใหม่: ${title}`,
        message: `กำหนดส่ง: ${dueDate || 'รอกำหนด'}`,
        link_module: 'tasks',
        link_entity_id: id,
      });
    }
    broadcast('update', { scope: 'tasks', id });
    return { task: enrichTasks(db).find((t) => t.id === id) };
  });

  router.post('/api/tasks/:id/transition', ({ user, params, body }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่อัปเดตงานได้');
      err.statusCode = 403;
      throw err;
    }
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(params.id);
    if (!task) {
      const err = new Error('ไม่พบงานที่ระบุ');
      err.statusCode = 404;
      throw err;
    }

    const action = String(body.action || '');
    const note = String(body.note ?? body.reason ?? body.return_reason ?? '').trim();
    const now = new Date().toISOString();
    let nextStatus = task.status;

    if (action === 'start' || action === 'submit') {
      const canWorkOnTask =
        task.assignee_id === user.id ||
        Boolean(user.department_id && task.department_id === user.department_id) ||
        user.role === 'director';
      if (!canWorkOnTask) {
        const err = new Error('เฉพาะผู้รับผิดชอบงาน ฝ่ายที่ได้รับมอบหมาย หรือฝ่ายอำนวยการเท่านั้นที่เริ่มหรือส่งงานได้');
        err.statusCode = 403;
        throw err;
      }
      if (task.status === 'done') {
        const err = new Error('งานนี้ตรวจรับเสร็จสมบูรณ์แล้ว ไม่สามารถเริ่มหรือส่งซ้ำได้');
        err.statusCode = 409;
        throw err;
      }
      if (task.status === 'submitted') {
        const err = new Error('งานนี้อยู่ในสถานะส่งรอตรวจรับแล้ว กรุณารอหัวหน้าฝ่ายตรวจรับหรือส่งคืนแก้ไข');
        err.statusCode = 409;
        throw err;
      }
      nextStatus = action === 'start' ? 'in_progress' : 'submitted';
    } else if (action === 'approve' || action === 'return') {
      if (!isLead(user)) {
        const err = new Error('เฉพาะหัวหน้าฝ่ายหรือฝ่ายอำนวยการเท่านั้นที่ตรวจรับหรือส่งคืนงานได้');
        err.statusCode = 403;
        throw err;
      }
      if (!['director', 'president', 'admin_year'].includes(user.role) && task.department_id !== user.department_id) {
        const err = new Error('หัวหน้าฝ่ายสามารถตรวจรับงานเฉพาะในฝ่ายของตนได้');
        err.statusCode = 403;
        throw err;
      }
      if (task.status !== 'submitted') {
        const err = new Error('สามารถตรวจรับหรือส่งคืนได้เฉพาะงานที่มีสถานะส่งรอตรวจรับ (submitted) เท่านั้น');
        err.statusCode = 409;
        throw err;
      }
      if (action === 'return' && !note) {
        const err = new Error('กรุณาระบุเหตุผลเมื่อส่งคืนงานให้แก้ไข');
        err.statusCode = 400;
        throw err;
      }
      // Cannot mark parent task done if subtasks remain unfinished
      if (action === 'approve') {
        const unfinishedSubs = db.prepare("SELECT COUNT(*) AS cnt FROM tasks WHERE parent_task_id = ? AND status != 'done'").get(task.id).cnt;
        if (unfinishedSubs > 0) {
          const err = new Error(`ยังมีงานย่อยที่ยังไม่ผ่านตรวจรับอีก ${unfinishedSubs} รายการ ห้ามปิดงานหลักเป็นเสร็จสมบูรณ์`);
          err.statusCode = 409;
          throw err;
        }
      }
      nextStatus = action === 'approve' ? 'done' : 'returned';
    } else {
      const err = new Error('คำสั่งเปลี่ยนสถานะไม่ถูกต้อง');
      err.statusCode = 400;
      throw err;
    }

    const evidenceDocId = body.evidence_doc_id !== undefined ? (body.evidence_doc_id || null) : task.evidence_doc_id;
    const returnReason = nextStatus === 'returned' ? note : (nextStatus === 'done' ? null : task.return_reason);

    db.prepare('UPDATE tasks SET status = ?, evidence_doc_id = ?, return_reason = ?, last_updated_at = ? WHERE id = ?').run(
      nextStatus, evidenceDocId, returnReason, now, task.id
    );
    db.prepare('INSERT INTO task_history (task_id, actor_id, actor_name, from_status, to_status, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      task.id, user.id, user.full_name, task.status, nextStatus, note || `เปลี่ยนสถานะเป็น ${nextStatus}`, now
    );
    logAudit(db, user, `task.${action}`, 'task', task.id, { status: task.status }, { status: nextStatus, return_reason: returnReason }, note);

    if (nextStatus === 'returned' && task.assignee_id) {
      createNotification(db, {
        target_user_id: task.assignee_id,
        severity: 'warning',
        title: `งานถูกส่งคืนแก้ไข: ${task.title}`,
        message: `เหตุผล: ${note}`,
        link_module: 'tasks',
        link_entity_id: task.id,
      });
    } else if (nextStatus === 'submitted') {
      createNotification(db, {
        target_department_id: task.department_id,
        severity: 'info',
        title: `มีงานส่งรอตรวจรับ: ${task.title}`,
        message: `ส่งตรวจโดย ${user.full_name}`,
        link_module: 'tasks',
        link_entity_id: task.id,
      });
    }

    broadcast('update', { scope: 'tasks', id: task.id });
    return { task: enrichTasks(db).find((t) => t.id === task.id) };
  });

  router.get('/api/issues', ({ user }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่ดูรายการปัญหาภายในได้');
      err.statusCode = 403;
      throw err;
    }
    const issues = db.prepare(`
      SELECT i.*, d1.short_name AS dept_short, d2.short_name AS target_dept_short
      FROM issues i
      LEFT JOIN departments d1 ON d1.id = i.department_id
      LEFT JOIN departments d2 ON d2.id = i.target_department_id
      ORDER BY CASE WHEN i.severity = 'urgent' AND i.status != 'resolved' THEN 0 ELSE 1 END, i.created_at DESC
    `).all();
    return { issues };
  });

  router.post('/api/issues', ({ user, body }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่แจ้งปัญหาได้');
      err.statusCode = 403;
      throw err;
    }
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    if (!title || !description) {
      const err = new Error('กรุณาระบุหัวข้อและรายละเอียดปัญหา/คำขอประสานงาน');
      err.statusCode = 400;
      throw err;
    }
    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const id = `iss-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const severity = body.severity === 'urgent' ? 'urgent' : 'normal';
    const escalated = severity === 'urgent' ? 1 : 0;

    db.prepare(`
      INSERT INTO issues (id, edition_id, title, description, department_id, target_department_id, task_id, severity, issue_type, channel, status, escalated_to_director, contact_name, contact_phone, reported_by, reported_by_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      edition.id,
      title,
      description,
      body.department_id || user.department_id || 'dept-1',
      body.target_department_id || (severity === 'urgent' ? 'dept-1' : null),
      body.task_id || null,
      severity,
      body.issue_type || 'blocker',
      body.channel || 'web',
      escalated,
      body.contact_name || user.full_name,
      body.contact_phone || user.phone || '',
      user.id,
      user.full_name,
      now,
      now
    );

    if (severity === 'urgent') {
      createNotification(db, {
        target_role: 'director',
        severity: 'urgent',
        title: `ปัญหาเร่งด่วน: ${title}`,
        message: `${user.full_name} แจ้งเหตุเร่งด่วน (${body.contact_phone || user.phone || 'ติดต่อทางวิทยุ'})`,
        link_module: 'tasks',
        link_entity_id: id,
      });
    } else if (body.target_department_id) {
      createNotification(db, {
        target_department_id: body.target_department_id,
        severity: 'info',
        title: `คำขอประสานงานข้ามฝ่าย: ${title}`,
        message: `บันทึกโดย ${user.full_name} (${body.channel === 'phone' ? 'ตกลงทางโทรศัพท์' : 'ผ่านเว็บ'})`,
        link_module: 'tasks',
        link_entity_id: id,
      });
    }
    logAudit(db, user, 'issue.create', 'issue', id, null, { title, severity });
    broadcast('update', { scope: 'issues', id });
    return { issue: db.prepare('SELECT * FROM issues WHERE id = ?').get(id) };
  });

  router.post('/api/issues/:id/status', ({ user, params, body }) => {
    if (!isStaff(user)) {
      const err = new Error('ไม่มีสิทธิ์อัปเดตสถานะปัญหา');
      err.statusCode = 403;
      throw err;
    }
    const issue = db.prepare('SELECT * FROM issues WHERE id = ?').get(params.id);
    if (!issue) {
      const err = new Error('ไม่พบรายการปัญหา');
      err.statusCode = 404;
      throw err;
    }
    const now = new Date().toISOString();
    const escalate = body.escalate ? 1 : issue.escalated_to_director;
    const status = body.status || issue.status;
    db.prepare('UPDATE issues SET status = ?, escalated_to_director = ?, resolution_note = ?, updated_at = ? WHERE id = ?').run(
      status, escalate, body.resolution_note || issue.resolution_note, now, issue.id
    );
    if (body.escalate) {
      createNotification(db, {
        target_role: 'director',
        severity: 'urgent',
        title: `ส่งต่อปัญหาถึงฝ่ายอำนวยการ: ${issue.title}`,
        message: `ส่งต่อโดย ${user.full_name}`,
        link_module: 'tasks',
        link_entity_id: issue.id,
      });
    }
    logAudit(db, user, 'issue.update', 'issue', issue.id, { status: issue.status }, { status, escalated_to_director: escalate });
    broadcast('update', { scope: 'issues', id: issue.id });
    return { issue: db.prepare('SELECT * FROM issues WHERE id = ?').get(issue.id) };
  });

  // ======================== MEETINGS & DRIVE DOCUMENTS (TEAM 2) ========================
  router.get('/api/meetings', ({ user }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่ดูบันทึกการประชุมได้');
      err.statusCode = 403;
      throw err;
    }
    const meetings = db.prepare('SELECT * FROM meetings ORDER BY meeting_date DESC, created_at DESC').all();
    const resolutions = db.prepare(`
      SELECT r.*, d.short_name AS department_short, u.full_name AS owner_name, t.status AS linked_task_status, t.title AS linked_task_title
      FROM meeting_resolutions r
      LEFT JOIN departments d ON d.id = r.department_id
      LEFT JOIN users u ON u.id = r.owner_id
      LEFT JOIN tasks t ON t.id = r.linked_task_id
      ORDER BY r.created_at ASC
    `).all();
    const pendingCarryover = db.prepare(`
      SELECT t.id, t.title, t.status, t.due_date, d.short_name AS department_short, u.full_name AS assignee_name
      FROM tasks t
      LEFT JOIN departments d ON d.id = t.department_id
      LEFT JOIN users u ON u.id = t.assignee_id
      WHERE t.linked_resolution_id IS NOT NULL AND t.status != 'done'
    `).all();

    return {
      meetings: meetings.map((m) => ({
        ...m,
        resolutions: resolutions.filter((r) => r.meeting_id === m.id),
      })),
      carryover_tasks: pendingCarryover,
    };
  });

  router.post('/api/meetings', ({ user, body }) => {
    requireRoles(user, ['secretary', 'director', 'president', 'admin_year'], 'เฉพาะฝ่ายเลขานุการและอำนวยการเท่านั้นที่สร้างบันทึกการประชุมได้');
    const title = String(body.title || '').trim();
    if (!title) {
      const err = new Error('กรุณาระบุชื่อการประชุม');
      err.statusCode = 400;
      throw err;
    }
    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const id = `mtg-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO meetings (id, edition_id, title, meeting_no, meeting_date, location, attendees, summary, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      edition.id,
      title,
      String(body.meeting_no || 'ครั้งใหม่/2569'),
      String(body.meeting_date || now.slice(0, 10)),
      String(body.location || 'ห้องประชุมองค์การนักศึกษา'),
      String(body.attendees || 'ตัวแทน 9 ฝ่าย'),
      String(body.summary || ''),
      user.id,
      now
    );
    logAudit(db, user, 'meeting.create', 'meeting', id, null, { title });
    broadcast('update', { scope: 'meetings', id });
    return { meeting: db.prepare('SELECT * FROM meetings WHERE id = ?').get(id) };
  });

  router.post('/api/meetings/:id/resolutions', ({ user, params, body }) => {
    requireRoles(user, ['secretary', 'director', 'president', 'admin_year'], 'เฉพาะฝ่ายเลขานุการและอำนวยการเท่านั้นที่บันทึกมติได้');
    const mtg = db.prepare('SELECT * FROM meetings WHERE id = ?').get(params.id);
    if (!mtg) {
      const err = new Error('ไม่พบการประชุม');
      err.statusCode = 404;
      throw err;
    }
    const title = String(body.title || '').trim();
    if (!title) {
      const err = new Error('กรุณาระบุเนื้อหามติ');
      err.statusCode = 400;
      throw err;
    }
    const id = `res-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO meeting_resolutions (id, meeting_id, kind, title, detail, department_id, owner_id, due_date, linked_task_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `).run(
      id,
      mtg.id,
      body.kind === 'info' ? 'info' : 'action',
      title,
      String(body.detail || ''),
      body.department_id || 'dept-1',
      body.owner_id || null,
      body.due_date || null,
      now
    );
    broadcast('update', { scope: 'meetings', id });
    return { resolution: db.prepare('SELECT * FROM meeting_resolutions WHERE id = ?').get(id) };
  });

  // DOC-01 / T02: Idempotent convert meeting resolution -> task (never creates duplicate!)
  router.post('/api/resolutions/:id/create-task', ({ user, params }) => {
    requireRoles(user, ['secretary', 'director', 'president', 'admin_year'], 'เฉพาะฝ่ายเลขานุการและอำนวยการเท่านั้นที่สร้างงานจากมติได้');
    const res = db.prepare('SELECT * FROM meeting_resolutions WHERE id = ?').get(params.id);
    if (!res) {
      const err = new Error('ไม่พบมติที่ระบุ');
      err.statusCode = 404;
      throw err;
    }
    if (res.kind !== 'action') {
      const err = new Error('มติประเภท "เพื่อทราบ" ไม่สามารถแปลงเป็นงานมอบหมายได้');
      err.statusCode = 400;
      throw err;
    }
    // Strict deduplication: return existing task if already created!
    if (res.linked_task_id) {
      const existingTask = db.prepare('SELECT * FROM tasks WHERE id = ?').get(res.linked_task_id);
      if (existingTask) {
        return {
          created: false,
          deduplicated: true,
          message: 'มตินี้ถูกสร้างเป็นงานแล้ว ระบบป้องกันการสร้างงานซ้ำและเชื่อมโยงงานเดิมให้',
          task: existingTask,
        };
      }
    }

    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const taskId = `tsk-res-${res.id}`;
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO tasks (id, edition_id, parent_task_id, title, description, department_id, assignee_id, reviewer_id, status, due_date, linked_resolution_id, last_updated_at, created_by, created_at)
        VALUES (?, ?, NULL, ?, ?, ?, ?, 'u-director', 'todo', ?, ?, ?, ?, ?)
      `).run(
        taskId,
        edition.id,
        res.title,
        res.detail || `สร้างจากมติประชุม (${res.meeting_id})`,
        res.department_id,
        res.owner_id || 'u-director',
        res.due_date || null,
        res.id,
        now,
        user.id,
        now
      );
      db.prepare('UPDATE meeting_resolutions SET linked_task_id = ? WHERE id = ?').run(taskId, res.id);
      db.prepare('INSERT INTO task_history (task_id, actor_id, actor_name, from_status, to_status, note, created_at) VALUES (?, ?, ?, NULL, ?, ?, ?)').run(
        taskId, user.id, user.full_name, 'todo', `สร้างอัตโนมัติจากมติประชุม ${res.id}`, now
      );
      logAudit(db, user, 'resolution.create_task', 'task', taskId, null, { resolution_id: res.id });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    broadcast('update', { scope: 'meetings', taskId });
    return {
      created: true,
      deduplicated: false,
      task: db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId),
    };
  });

  // Drive Documents Center (Searchable metadata + honest demo fallback + strict access control T02!)
  router.get('/api/documents', ({ user, query }) => {
    const edition = db.prepare('SELECT drive_root_folder_id, drive_root_folder_name, drive_admin_name FROM editions LIMIT 1').get();
    const docs = db.prepare(`
      SELECT doc.*, d.short_name AS department_short, v.name AS venue_name, t.title AS task_title
      FROM documents doc
      LEFT JOIN departments d ON d.id = doc.department_id
      LEFT JOIN venues v ON v.id = doc.linked_venue_id
      LEFT JOIN tasks t ON t.id = doc.linked_task_id
      ORDER BY doc.updated_at DESC
    `).all();

    const q = String(query.q || '').trim().toLowerCase();
    const filtered = docs.filter((doc) => {
      if (!canUserAccessDocument(doc, user)) return false;
      if (query.department_id && doc.department_id !== query.department_id) return false;
      if (query.venue_id && doc.linked_venue_id !== query.venue_id) return false;
      if (q) {
        const hay = `${doc.title} ${doc.category} ${doc.department_short || ''} ${doc.venue_name || ''} ${doc.drive_file_id} ${doc.owner_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const staff = isStaff(user);
    return {
      drive_scope: staff ? edition : null,
      demo_notice: 'โหมดทดลองภายใน: จัดเก็บเฉพาะข้อมูลกำกับและรหัสไฟล์ Google Drive (ไม่เชื่อมบัญชีจริงและไม่สร้างลิงก์สาธารณะอัตโนมัติ)',
      documents: filtered.map((d) => (staff
        ? {
            ...d,
            revoked_user_ids: parseJsonSafe(d.revoked_user_ids, []),
          }
        : sanitizeDocumentForNonStaff(d))),
    };
  });

  // Direct document access check (T02: revoked or unauthorized users get HTTP 403 even by direct URL!)
  router.get('/api/documents/:id', ({ user, params }) => {
    const doc = db.prepare(`
      SELECT doc.*, d.short_name AS department_short, v.name AS venue_name
      FROM documents doc
      LEFT JOIN departments d ON d.id = doc.department_id
      LEFT JOIN venues v ON v.id = doc.linked_venue_id
      WHERE doc.id = ?
    `).get(params.id);
    if (!doc) {
      const err = new Error('ไม่พบเอกสารที่ระบุ');
      err.statusCode = 404;
      throw err;
    }
    const revoked = parseJsonSafe(doc.revoked_user_ids, []);
    if (revoked.includes(user.id)) {
      const err = new Error('สิทธิ์การเข้าถึงไฟล์นี้ถูกถอนแล้ว ไม่สามารถเปิดเอกสารได้ (ระบบไม่สร้างลิงก์สาธารณะทดแทน)');
      err.statusCode = 403;
      throw err;
    }
    if (doc.access_status !== 'accessible' && !['admin_year', 'secretary', 'director'].includes(user.role)) {
      const err = new Error('ไฟล์ต้นทางถูกย้ายหรือสิทธิ์ไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลโฟลเดอร์ Drive เพื่อเชื่อมใหม่');
      err.statusCode = 403;
      throw err;
    }
    if (!canUserAccessDocument(doc, user)) {
      const err = new Error('บทบาทปัจจุบันไม่มีสิทธิ์เปิดเอกสารภายในนี้');
      err.statusCode = 403;
      throw err;
    }
    return {
      document: isStaff(user) ? { ...doc, revoked_user_ids: revoked } : sanitizeDocumentForNonStaff(doc),
      safe_fallback: {
        is_demo: true,
        message: 'นี่คือไฟล์จำลองในสภาพแวดล้อมทดลองภายใน (ไม่มีการเชื่อมต่อ Google Drive OAuth จริง) ลิงก์ Drive แสดงเพื่ออ้างอิงโครงสร้างโฟลเดอร์ปีงานเท่านั้น',
      },
    };
  });

  router.post('/api/documents', ({ user, body }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่ลงทะเบียนเอกสารได้');
      err.statusCode = 403;
      throw err;
    }
    const title = String(body.title || '').trim();
    if (!title) {
      const err = new Error('กรุณาระบุชื่อเอกสาร');
      err.statusCode = 400;
      throw err;
    }
    const edition = db.prepare('SELECT id, drive_root_folder_id FROM editions LIMIT 1').get();
    const id = `doc-${Date.now().toString(36)}`;
    const fileId = String(body.drive_file_id || `1BSRU-DEMO-${Date.now().toString(36).toUpperCase()}`).trim();
    const rawUrl = String(body.drive_url || `https://drive.google.com/file/d/${fileId}/view`).trim();
    if (!/^https:\/\/(drive|docs)\.google\.com\//.test(rawUrl)) {
      const err = new Error('ลิงก์ต้องเป็น URL ปลอดภัยของ Google Drive/Docs เท่านั้น (https://drive.google.com/...)');
      err.statusCode = 400;
      throw err;
    }
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO documents (id, edition_id, title, category, department_id, linked_venue_id, linked_task_id, drive_file_id, drive_folder_id, drive_url, mime_type, owner_name, access_status, visibility, allowed_roles, revoked_user_ids, version_label, uploaded_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'accessible', ?, ?, '[]', ?, ?, ?)
    `).run(
      id,
      edition.id,
      title,
      String(body.category || 'เอกสารทั่วไป'),
      body.department_id || user.department_id || 'dept-2',
      body.linked_venue_id || null,
      body.linked_task_id || null,
      fileId,
      edition.drive_root_folder_id,
      rawUrl,
      String(body.mime_type || 'application/pdf'),
      user.full_name,
      body.visibility === 'public' ? 'public' : 'internal',
      body.visibility === 'public' ? 'all' : 'all_staff',
      String(body.version_label || 'v1'),
      user.id,
      now
    );
    logAudit(db, user, 'document.register', 'document', id, null, { title, drive_file_id: fileId });
    broadcast('update', { scope: 'documents', id });
    return { document: db.prepare('SELECT * FROM documents WHERE id = ?').get(id) };
  });

  router.post('/api/documents/:id/access', ({ user, params, body }) => {
    requireRoles(user, ['admin_year', 'secretary', 'director'], 'เฉพาะผู้ดูแลปีงาน ฝ่ายเลขานุการ และอำนวยการเท่านั้นที่จัดการสิทธิ์ไฟล์ Drive ได้');
    const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(params.id);
    if (!doc) {
      const err = new Error('ไม่พบเอกสาร');
      err.statusCode = 404;
      throw err;
    }
    const revoked = new Set(parseJsonSafe(doc.revoked_user_ids, []));
    if (body.revoke_user_id) revoked.add(body.revoke_user_id);
    if (body.restore_user_id) revoked.delete(body.restore_user_id);
    const accessStatus = ['accessible', 'moved', 'revoked'].includes(body.access_status) ? body.access_status : doc.access_status;
    const newDriveId = body.relink_drive_file_id ? String(body.relink_drive_file_id).trim() : doc.drive_file_id;
    const newUrl = body.relink_drive_file_id ? `https://drive.google.com/file/d/${newDriveId}/view` : doc.drive_url;
    const now = new Date().toISOString();

    db.prepare('UPDATE documents SET access_status = ?, revoked_user_ids = ?, drive_file_id = ?, drive_url = ?, updated_at = ? WHERE id = ?').run(
      accessStatus, JSON.stringify(Array.from(revoked)), newDriveId, newUrl, now, doc.id
    );
    logAudit(db, user, 'document.access_update', 'document', doc.id, { access_status: doc.access_status, revoked: doc.revoked_user_ids }, { access_status: accessStatus, revoked: Array.from(revoked) });
    broadcast('update', { scope: 'documents', id: doc.id });
    return { document: db.prepare('SELECT * FROM documents WHERE id = ?').get(doc.id) };
  });

  // Venue Request Letters (DOC-02)
  router.get('/api/venue-letters', ({ user }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่ดูสถานะหนังสือขอสนามได้');
      err.statusCode = 403;
      throw err;
    }
    const letters = db.prepare(`
      SELECT vl.*, v.name AS venue_name, d.title AS document_title
      FROM venue_letters vl
      LEFT JOIN venues v ON v.id = vl.venue_id
      LEFT JOIN documents d ON d.id = vl.document_id
      ORDER BY vl.updated_at DESC
    `).all();
    return { letters };
  });

  router.post('/api/venue-letters', ({ user, body }) => {
    requireRoles(user, ['secretary', 'venue_lead', 'director', 'admin_year'], 'เฉพาะฝ่ายเลขานุการ สถานที่ และอำนวยการเท่านั้นที่สร้างหนังสือขอใช้สนามได้');
    const title = String(body.title || '').trim();
    if (!title || !body.venue_id) {
      const err = new Error('กรุณาระบุชื่อหนังสือและสนามที่ขอใช้');
      err.statusCode = 400;
      throw err;
    }
    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const id = `vlet-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const status = ['draft', 'sent', 'pending_approval', 'approved', 'rejected'].includes(body.status) ? body.status : 'draft';
    db.prepare(`
      INSERT INTO venue_letters (id, edition_id, doc_no, title, venue_id, use_date, time_range, coordinator_name, coordinator_phone, status, document_id, note, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, edition.id, String(body.doc_no || `อบ.นศ. ${Math.floor(100 + Math.random() * 899)}/2569`), title,
      body.venue_id, String(body.use_date || ''), String(body.time_range || ''),
      String(body.coordinator_name || ''), String(body.coordinator_phone || ''), status,
      body.document_id || null, String(body.note || ''), user.id, now
    );
    syncVenueBookingFromLetter(db, body.venue_id, status, now);
    broadcast('update', { scope: 'venues', id });
    return { letter: db.prepare('SELECT * FROM venue_letters WHERE id = ?').get(id) };
  });

  router.post('/api/venue-letters/:id/status', ({ user, params, body }) => {
    requireRoles(user, ['secretary', 'venue_lead', 'director', 'admin_year'], 'ไม่มีสิทธิ์เปลี่ยนสถานะหนังสือขอใช้สนาม');
    const letter = db.prepare('SELECT * FROM venue_letters WHERE id = ?').get(params.id);
    if (!letter) {
      const err = new Error('ไม่พบหนังสือขอใช้สนาม');
      err.statusCode = 404;
      throw err;
    }
    const status = String(body.status || '');
    if (!['draft', 'sent', 'pending_approval', 'approved', 'rejected'].includes(status)) {
      const err = new Error('สถานะหนังสือไม่ถูกต้อง');
      err.statusCode = 400;
      throw err;
    }
    const now = new Date().toISOString();
    db.prepare('UPDATE venue_letters SET status = ?, note = ?, updated_by = ?, updated_at = ? WHERE id = ?').run(
      status, body.note !== undefined ? String(body.note) : letter.note, user.id, now, letter.id
    );
    syncVenueBookingFromLetter(db, letter.venue_id, status, now);
    logAudit(db, user, 'venue_letter.status', 'venue_letter', letter.id, { status: letter.status }, { status });
    createNotification(db, {
      target_department_id: 'dept-4',
      severity: status === 'rejected' ? 'urgent' : 'info',
      title: `อัปเดตหนังสือขอสนาม (${letter.doc_no}): ${status}`,
      message: `${letter.title}`,
      link_module: 'venues',
      link_entity_id: letter.venue_id,
    });
    broadcast('update', { scope: 'venues', id: letter.id });
    return { letter: db.prepare('SELECT * FROM venue_letters WHERE id = ?').get(letter.id) };
  });
}

function syncVenueBookingFromLetter(db, venueId, letterStatus, now) {
  const map = {
    draft: 'letter_drafting',
    sent: 'pending_approval',
    pending_approval: 'pending_approval',
    approved: 'approved',
    rejected: 'rejected',
  };
  if (map[letterStatus]) {
    db.prepare('UPDATE venues SET booking_status = ?, updated_at = ? WHERE id = ? AND is_online = 0').run(map[letterStatus], now, venueId);
  }
}

module.exports = { registerCoreRoutes, canUserAccessDocument };

})();modules["routes/core"]=module.exports;}

{const module={};(function(){
'use strict';

const { isStaff, requireRoles, logAudit, createNotification } = require('../auth');
const {
  checkScheduleConflicts,
  proposeNextValidSlot,
  generateManualDraw,
  advanceBracket,
  computeStandings,
  computeContestStandings,
} = require('../services/competition');
const {
  ensurePersonForAthlete,
  syncAthletePassEligibility,
  syncRosterAthletesPasses,
  ensureMatchWindow,
  getMatchWindowState,
  syncMatchWindowOnScheduleChange,
  notifyMatchAthletes,
} = require('../services/passes');

function parseJsonSafe(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

function evaluateRosterQuota(db, rosterId) {
  const roster = db.prepare(`
    SELECT r.*, c.sport_id, s.name AS sport_name, s.max_players_per_roster, s.min_players_per_roster,
           s.max_varsity_quota, s.varsity_list_status, s.varsity_list_version
    FROM rosters r
    JOIN categories c ON c.id = r.category_id
    JOIN sports s ON s.id = c.sport_id
    WHERE r.id = ?
  `).get(rosterId);
  if (!roster) return { status: 'pending', note: 'ไม่พบรายชื่อ' };

  const members = db.prepare(`
    SELECT rm.*, a.student_id, a.full_name
    FROM roster_members rm
    JOIN athletes a ON a.id = rm.athlete_id
    WHERE rm.roster_id = ? AND rm.is_active = 1
  `).all(rosterId);

  const notes = [];
  let status = 'passed';

  // Count distinct sports per athlete (separate sport vs categories within same sport!)
  const maxSportsPerStudent = 3;
  for (const m of members) {
    const sportCount = db.prepare(`
      SELECT COUNT(DISTINCT c.sport_id) AS cnt
      FROM roster_members rm
      JOIN rosters r ON r.id = rm.roster_id
      JOIN categories c ON c.id = r.category_id
      WHERE rm.athlete_id = ? AND rm.is_active = 1 AND r.status != 'rejected'
    `).get(m.athlete_id).cnt;
    if (sportCount > maxSportsPerStudent) {
      status = 'failed';
      notes.push(`${m.full_name} (${m.student_id}) ลงเกินเพดาน ${maxSportsPerStudent} ชนิดกีฬา`);
    }
  }

  if (members.length > roster.max_players_per_roster) {
    status = 'failed';
    notes.push(`จำนวนผู้เล่นเกินเกณฑ์ (${members.length}/${roster.max_players_per_roster} คน)`);
  }

  // PRD REG-02 / T04: If varsity reference list is missing or unverified, NEVER auto-pass -> pending_manual_review!
  if (roster.varsity_list_status !== 'verified') {
    if (status !== 'failed') status = 'pending_manual_review';
    notes.push(`รอตรวจสอบด้วยคน: ยังไม่มีรายชื่อตัวแทนมหาวิทยาลัยอ้างอิงสำหรับกีฬา ${roster.sport_name} (ห้ามตีความว่าผ่านสิทธิ์อัตโนมัติ)`);
  } else {
    const varsityIds = new Set(
      db.prepare('SELECT student_id FROM varsity_athletes WHERE sport_id = ?').all(roster.sport_id).map((v) => v.student_id)
    );
    const varsityCount = members.filter((m) => varsityIds.has(m.student_id)).length;
    if (roster.max_varsity_quota !== null && varsityCount > roster.max_varsity_quota) {
      status = 'failed';
      notes.push(`เกินโควตาตัวแทนมหาวิทยาลัย (${varsityCount}/${roster.max_varsity_quota} คน)`);
    } else {
      notes.push(`ตรวจโควตาตัวแทนมหาลัยรุ่น ${roster.varsity_list_version || '-'}: ${varsityCount}/${roster.max_varsity_quota ?? '-'} คน (ผ่านเกณฑ์)`);
    }
  }

  return { status, note: notes.join(' · '), member_count: members.length };
}

function sanitizeContestResultForViewer(result, includeChannels = false) {
  if (!result) return null;
  const c = result.contest || {};
  return {
    contest: {
      id: c.id,
      edition_id: c.edition_id,
      name: c.name,
      round_name: c.round_name,
      status: c.status,
      approved_at: c.status === 'approved' ? c.approved_at : null,
      criteria: c.criteria || parseJsonSafe(c.criteria_json, []),
    },
    published: Boolean(result.published),
    standings: (result.standings || []).map((row) => {
      if (includeChannels) return row;
      const { channels, ...pubRow } = row;
      return { ...pubRow, channels: [] };
    }),
    pending_duplicates: [],
  };
}

function sanitizeMatchForViewer(m) {
  const isConfirmed = m.result_status === 'approved' && !m.is_frozen;
  const isLive = m.status === 'live' && m.result_status === 'live_unverified';
  const showScore = isConfirmed || isLive;
  return {
    id: m.id,
    edition_id: m.edition_id,
    category_id: m.category_id,
    category_name: m.category_name,
    sport_id: m.sport_id,
    sport_name: m.sport_name,
    score_unit: m.score_unit,
    live_mode: m.live_mode,
    is_online: m.is_online,
    match_code: m.match_code,
    round_name: m.round_name,
    round_order: m.round_order,
    slot_index: m.slot_index,
    home_faculty_id: m.home_faculty_id,
    away_faculty_id: m.away_faculty_id,
    home_short: m.home_short,
    home_color_name: m.home_color_name,
    home_color_hex: m.home_color_hex,
    away_short: m.away_short,
    away_color_name: m.away_color_name,
    away_color_hex: m.away_color_hex,
    home_source_match_id: m.home_source_match_id,
    home_source_outcome: m.home_source_outcome,
    away_source_match_id: m.away_source_match_id,
    away_source_outcome: m.away_source_outcome,
    venue_id: m.venue_id,
    venue_name: m.venue_name,
    court_no: m.court_no,
    match_date: m.match_date,
    start_time: m.start_time,
    end_time: m.end_time,
    schedule_status: m.schedule_status,
    status: m.status,
    home_score: showScore ? m.home_score : null,
    away_score: showScore ? m.away_score : null,
    winner_faculty_id: isConfirmed ? m.winner_faculty_id : null,
    loser_faculty_id: isConfirmed ? m.loser_faculty_id : null,
    result_status: isConfirmed ? 'approved' : isLive ? 'live_unverified' : (m.is_frozen ? 'frozen' : 'none'),
    result_version: isConfirmed ? m.result_version : null,
    is_frozen: Boolean(m.is_frozen),
    is_score_verified: isConfirmed,
    score_badge: isConfirmed
      ? 'ผลรับรองทางการ'
      : isLive
        ? 'คะแนนสด · ยังไม่รับรอง'
        : m.is_frozen
          ? 'รอตรวจสอบผล'
          : m.status === 'finished'
            ? 'รอรับรองผลทางการ'
            : 'รอแข่งขัน',
    live_events: showScore ? parseJsonSafe(m.live_events_json, []) : [],
    approved_at: isConfirmed ? m.approved_at : null,
    updated_at: m.updated_at,
  };
}

function assertFieldVenueScope(user, venueId, actionLabel) {
  if (user.role === 'field_staff' && user.venue_scope && venueId && venueId !== user.venue_scope) {
    const err = new Error(`เจ้าหน้าที่ประจำสนามสามารถ${actionLabel}ได้เฉพาะคู่แข่งขันในสนามที่รับผิดชอบเท่านั้น`);
    err.statusCode = 403;
    throw err;
  }
}

function registerCompetitionRoutes(router, { db, broadcast }) {
  // ======================== ATHLETES & ROSTERS (REG-01, REG-02, T03) ========================
  router.get('/api/athletes', ({ user, query }) => {
    requireRoles(user, ['club', 'sports_lead', 'field_staff', 'director', 'president', 'admin_year'], 'บทบาทนี้ไม่มีสิทธิ์เข้าถึงทะเบียนนักกีฬาและข้อมูลส่วนบุคคล');
    let sql = `
      SELECT a.*, f.short_name AS faculty_short, f.color_name, f.color_hex,
             (SELECT COUNT(DISTINCT c.sport_id) FROM roster_members rm JOIN rosters r ON r.id = rm.roster_id JOIN categories c ON c.id = r.category_id WHERE rm.athlete_id = a.id AND rm.is_active = 1) AS distinct_sports_count,
             (SELECT COUNT(DISTINCT r.category_id) FROM roster_members rm JOIN rosters r ON r.id = rm.roster_id WHERE rm.athlete_id = a.id AND rm.is_active = 1) AS distinct_categories_count
      FROM athletes a
      JOIN faculties f ON f.id = a.faculty_id
    `;
    const params = [];
    const where = [];
    if (user.role === 'club') {
      // Strict faculty isolation (T03!)
      if (query.faculty_id && query.faculty_id !== user.faculty_id) {
        const err = new Error('สโมสรคณะไม่สามารถเปิดดูข้อมูลนักกีฬาของคณะอื่นได้');
        err.statusCode = 403;
        throw err;
      }
      where.push('a.faculty_id = ?');
      params.push(user.faculty_id);
    } else if (query.faculty_id) {
      where.push('a.faculty_id = ?');
      params.push(query.faculty_id);
    }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY a.faculty_id, a.student_id';

    const rawAthletes = db.prepare(sql).all(...params);
    const canSeePrivateAthleteContact = ['club', 'sports_lead', 'admin_year'].includes(user.role);
    const athletes = canSeePrivateAthleteContact
      ? rawAthletes
      : rawAthletes.map(({ phone_private, id_card_doc_ref, ...safeAth }) => safeAth);
    return { athletes };
  });

  router.post('/api/athletes', ({ user, body }) => {
    requireRoles(user, ['club', 'sports_lead', 'admin_year'], 'เฉพาะสโมสรคณะหรือฝ่ายกีฬาเท่านั้นที่เพิ่มทะเบียนนักกีฬาได้');
    const facultyId = user.role === 'club' ? user.faculty_id : body.faculty_id;
    if (user.role === 'club' && body.faculty_id && body.faculty_id !== user.faculty_id) {
      const err = new Error('สโมสรคณะสามารถเพิ่มนักกีฬาได้เฉพาะในคณะของตนเท่านั้น');
      err.statusCode = 403;
      throw err;
    }
    const studentId = String(body.student_id || '').trim();
    const fullName = String(body.full_name || '').trim();
    if (!studentId || !fullName || !facultyId) {
      const err = new Error('กรุณาระบุรหัสนักศึกษา ชื่อ-สกุล และคณะให้ครบถ้วน');
      err.statusCode = 400;
      throw err;
    }
    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const dup = db.prepare('SELECT * FROM athletes WHERE edition_id = ? AND student_id = ?').get(edition.id, studentId);
    if (dup) {
      if (dup.faculty_id !== facultyId) {
        const err = new Error('รหัสนักศึกษานี้ถูกลงทะเบียนไว้ในคณะอื่นแล้ว');
        err.statusCode = 409;
        throw err;
      }
      return { athlete: dup, existed: true };
    }
    const id = `ath-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO athletes (id, edition_id, student_id, full_name, faculty_id, year_level, phone_private, id_card_doc_ref, photo_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?)
    `).run(id, edition.id, studentId, fullName, facultyId, Number(body.year_level || 2), String(body.phone_private || ''), String(body.id_card_doc_ref || 'DRV-ID-DEMO'), now);

    const createdAth = db.prepare('SELECT * FROM athletes WHERE id = ?').get(id);
    ensurePersonForAthlete(db, createdAth);
    logAudit(db, user, 'athlete.create', 'athlete', id, null, { student_id: studentId, faculty_id: facultyId });
    broadcast('update', { scope: 'athletes', id });
    return { athlete: createdAth, existed: false };
  });

  router.get('/api/rosters', ({ user, query }) => {
    requireRoles(user, ['club', 'sports_lead', 'field_staff', 'director', 'president', 'admin_year'], 'บทบาทนี้ไม่มีสิทธิ์เปิดดูรายชื่อนักกีฬา');
    if (user.role === 'club' && query.faculty_id && query.faculty_id !== user.faculty_id) {
      const err = new Error('สโมสรคณะไม่สามารถเปิดดูรายชื่อหรือหลักฐานของคณะอื่นได้');
      err.statusCode = 403;
      throw err;
    }
    let sql = `
      SELECT r.*, c.full_name AS category_name, c.sport_id, s.name AS sport_name, s.varsity_list_status, s.varsity_list_version,
             f.short_name AS faculty_short, f.color_name, f.color_hex
      FROM rosters r
      JOIN categories c ON c.id = r.category_id
      JOIN sports s ON s.id = c.sport_id
      JOIN faculties f ON f.id = r.faculty_id
    `;
    const where = [];
    const params = [];
    if (user.role === 'club') {
      where.push('r.faculty_id = ?');
      params.push(user.faculty_id);
    } else if (query.faculty_id) {
      where.push('r.faculty_id = ?');
      params.push(query.faculty_id);
    }
    if (query.category_id) {
      where.push('r.category_id = ?');
      params.push(query.category_id);
    }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY r.updated_at DESC';

    const rosters = db.prepare(sql).all(...params);
    const membersStmt = db.prepare(`
      SELECT rm.*, a.student_id, a.full_name, a.year_level, a.photo_status
      FROM roster_members rm
      JOIN athletes a ON a.id = rm.athlete_id
      WHERE rm.roster_id = ? AND rm.is_active = 1
      ORDER BY rm.id ASC
    `);
    const varsityList = user.role === 'club'
      ? db.prepare('SELECT * FROM varsity_athletes WHERE faculty_id = ?').all(user.faculty_id)
      : db.prepare('SELECT * FROM varsity_athletes').all();

    return {
      rosters: rosters.map((r) => ({
        ...r,
        members: membersStmt.all(r.id),
      })),
      varsity_athletes: varsityList,
    };
  });

  // Direct roster URL check (T03!)
  router.get('/api/rosters/:id', ({ user, params }) => {
    requireRoles(user, ['club', 'sports_lead', 'field_staff', 'director', 'president', 'admin_year'], 'ไม่มีสิทธิ์เข้าถึงรายชื่อนักกีฬา');
    const roster = db.prepare('SELECT * FROM rosters WHERE id = ?').get(params.id);
    if (!roster) {
      const err = new Error('ไม่พบรายชื่อทีมที่ระบุ');
      err.statusCode = 404;
      throw err;
    }
    if (user.role === 'club' && roster.faculty_id !== user.faculty_id) {
      const err = new Error('ไม่อนุญาตให้สโมสรเปิดดูรายชื่อหรือเอกสารส่วนตัวของคณะอื่นผ่านลิงก์ตรง');
      err.statusCode = 403;
      throw err;
    }
    const canSeeEvidenceRef = ['club', 'sports_lead', 'admin_year'].includes(user.role);
    const members = db.prepare(`
      SELECT rm.*, a.student_id, a.full_name, a.year_level, ${canSeeEvidenceRef ? 'a.id_card_doc_ref, ' : ''}a.photo_status
      FROM roster_members rm
      JOIN athletes a ON a.id = rm.athlete_id
      WHERE rm.roster_id = ? AND rm.is_active = 1
    `).all(roster.id);
    return { roster: { ...roster, members } };
  });

  router.post('/api/rosters', ({ user, body }) => {
    requireRoles(user, ['club', 'sports_lead', 'admin_year'], 'เฉพาะสโมสรคณะหรือฝ่ายกีฬาเท่านั้นที่ส่งรายชื่อได้');
    const facultyId = user.role === 'club' ? user.faculty_id : body.faculty_id;
    if (user.role === 'club' && body.faculty_id && body.faculty_id !== user.faculty_id) {
      const err = new Error('สโมสรคณะส่งรายชื่อได้เฉพาะคณะของตนเอง');
      err.statusCode = 403;
      throw err;
    }
    const categoryId = String(body.category_id || '').trim();
    const athleteIds = Array.isArray(body.athlete_ids) ? [...new Set(body.athlete_ids)] : [];
    if (!categoryId || !facultyId || athleteIds.length === 0) {
      const err = new Error('กรุณาเลือกคณะ ประเภทกีฬา และนักกีฬาอย่างน้อย 1 คน');
      err.statusCode = 400;
      throw err;
    }

    // Verify all athletes belong to facultyId
    const athRows = db.prepare(`SELECT * FROM athletes WHERE id IN (${athleteIds.map(() => '?').join(',')})`).all(...athleteIds);
    if (athRows.length !== athleteIds.length || athRows.some((a) => a.faculty_id !== facultyId)) {
      const err = new Error('พบนักกีฬาที่ไม่อยู่ในสังกัดคณะที่เลือก');
      err.statusCode = 400;
      throw err;
    }

    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const cat = db.prepare('SELECT full_name FROM categories WHERE id = ?').get(categoryId);
    const fac = db.prepare('SELECT short_name, color_name FROM faculties WHERE id = ?').get(facultyId);
    const now = new Date().toISOString();
    const status = body.submit ? 'submitted' : 'draft';

    let existing = db.prepare('SELECT * FROM rosters WHERE edition_id = ? AND category_id = ? AND faculty_id = ?').get(edition.id, categoryId, facultyId);
    const previousMembers = existing ? db.prepare('SELECT athlete_id FROM roster_members WHERE roster_id=? AND is_active=1').all(existing.id) : [];
    const rosterId = existing ? existing.id : `ros-${Date.now().toString(36)}`;

    db.exec('BEGIN');
    try {
      if (!existing) {
        db.prepare(`
          INSERT INTO rosters (id, edition_id, category_id, faculty_id, team_label, status, quota_check_status, quota_note, version, submitted_by, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'pending', '', 1, ?, ?)
        `).run(rosterId, edition.id, categoryId, facultyId, `${cat?.full_name || categoryId} ${fac?.short_name || ''} (สี${fac?.color_name || ''})`, status, user.id, now);
      } else {
        db.prepare('UPDATE rosters SET status = ?, version = version + 1, submitted_by = ?, updated_at = ? WHERE id = ?').run(status, user.id, now, rosterId);
        db.prepare('DELETE FROM roster_members WHERE roster_id = ?').run(rosterId);
      }
      const insM = db.prepare('INSERT INTO roster_members (roster_id, athlete_id, jersey_no, role_in_team, is_active) VALUES (?, ?, ?, ?, 1)');
      athleteIds.forEach((aid, idx) => insM.run(rosterId, aid, String(idx + 1), 'starter'));

      const evalRes = evaluateRosterQuota(db, rosterId);
      db.prepare('UPDATE rosters SET quota_check_status = ?, quota_note = ? WHERE id = ?').run(evalRes.status, evalRes.note, rosterId);
      for (const member of previousMembers) syncAthletePassEligibility(db, member.athlete_id, user.id);
      logAudit(db, user, 'roster.save', 'roster', rosterId, null, { status, quota: evalRes.status, count: athleteIds.length });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    if (status === 'submitted') {
      createNotification(db, {
        target_role: 'sports_lead',
        severity: 'info',
        title: `สโมสรส่งรายชื่อใหม่: ${cat?.full_name} (${fac?.short_name})`,
        message: 'รอฝ่ายจัดการแข่งขันกีฬาตรวจสิทธิ์และอนุมัติ',
        link_module: 'athletes',
        link_entity_id: rosterId,
      });
    }
    broadcast('update', { scope: 'rosters', id: rosterId });
    return { roster: db.prepare('SELECT * FROM rosters WHERE id = ?').get(rosterId) };
  });

  router.post('/api/rosters/:id/review', ({ user, params, body }) => {
    requireRoles(user, ['sports_lead'], 'เฉพาะฝ่ายจัดการแข่งขันกีฬาเท่านั้นที่อนุมัติหรือส่งคืนรายชื่อนักกีฬาได้');
    const roster = db.prepare('SELECT * FROM rosters WHERE id = ?').get(params.id);
    if (!roster) {
      const err = new Error('ไม่พบรายชื่อทีม');
      err.statusCode = 404;
      throw err;
    }
    const decision = body.decision === 'approved' ? 'approved' : 'returned';
    const evalRes = evaluateRosterQuota(db, roster.id);
    if (decision === 'approved' && evalRes.status === 'failed') {
      const err = new Error(`ไม่สามารถอนุมัติได้เนื่องจากไม่ผ่านเกณฑ์โควตา: ${evalRes.note}`);
      err.statusCode = 400;
      throw err;
    }
    if (decision === 'approved' && evalRes.status === 'pending_manual_review' && !body.manual_override_note) {
      const err = new Error('กีฬานี้ยังไม่มีรายชื่อตัวแทนมหาวิทยาลัยอ้างอิง กรุณานำเข้ารายชื่ออ้างอิงหรือระบุหมายเหตุการตรวจด้วยคนก่อนอนุมัติ');
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    const reviewNote = String(body.review_note || body.manual_override_note || (decision === 'approved' ? 'อนุมัติพร้อมเช็กอิน' : 'ส่งกลับแก้ไข'));
    db.prepare('UPDATE rosters SET status = ?, quota_check_status = ?, quota_note = ?, review_note = ?, reviewed_by = ?, updated_at = ? WHERE id = ?').run(
      decision, evalRes.status, evalRes.note, reviewNote, user.id, now, roster.id
    );
    // MVP v1.1 PASS-01: Issue or sync persistent single pass per person on roster approval/return
    syncRosterAthletesPasses(db, roster.id, user.id);
    logAudit(db, user, `roster.${decision}`, 'roster', roster.id, { status: roster.status }, { status: decision }, reviewNote);
    createNotification(db, {
      target_faculty_id: roster.faculty_id,
      severity: decision === 'approved' ? 'info' : 'warning',
      title: `ผลตรวจรายชื่อ: ${roster.team_label} — ${decision === 'approved' ? 'อนุมัติแล้ว' : 'ส่งกลับแก้ไข'}`,
      message: reviewNote,
      link_module: 'athletes',
      link_entity_id: roster.id,
    });
    broadcast('update', { scope: 'rosters', id: roster.id });
    return { roster: db.prepare('SELECT * FROM rosters WHERE id = ?').get(roster.id) };
  });

  // Import Varsity Reference List (REG-02)
  router.post('/api/sports/:id/varsity-list', ({ user, params, body }) => {
    requireRoles(user, ['sports_lead'], 'เฉพาะฝ่ายจัดการแข่งขันกีฬาเท่านั้นที่นำเข้ารายชื่อตัวแทนมหาวิทยาลัยได้');
    const sport = db.prepare('SELECT * FROM sports WHERE id = ?').get(params.id);
    if (!sport) {
      const err = new Error('ไม่พบชนิดกีฬา');
      err.statusCode = 404;
      throw err;
    }
    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const version = String(body.version || `VARSITY-2569-${Date.now().toString(36).slice(-3).toUpperCase()}`);
    const source = String(body.source || 'สำนักกิจการนักศึกษา มรภ.บ้านสมเด็จฯ');
    const entries = Array.isArray(body.entries) ? body.entries : [];

    db.exec('BEGIN');
    try {
      const ins = db.prepare(`
        INSERT OR REPLACE INTO varsity_athletes (edition_id, student_id, full_name, sport_id, faculty_id, list_version, source_ref)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const e of entries) {
        if (e.student_id && e.full_name) {
          ins.run(edition.id, String(e.student_id).trim(), String(e.full_name).trim(), sport.id, e.faculty_id || 'fac-eng', version, source);
        }
      }
      db.prepare("UPDATE sports SET varsity_list_status = 'verified', varsity_list_version = ?, varsity_list_source = ? WHERE id = ?").run(version, source, sport.id);

      // Re-evaluate all rosters of this sport
      const sportRosters = db.prepare('SELECT r.id FROM rosters r JOIN categories c ON c.id = r.category_id WHERE c.sport_id = ?').all(sport.id);
      for (const sr of sportRosters) {
        const res = evaluateRosterQuota(db, sr.id);
        db.prepare('UPDATE rosters SET quota_check_status = ?, quota_note = ? WHERE id = ?').run(res.status, res.note, sr.id);
      }
      logAudit(db, user, 'varsity.import', 'sport', sport.id, { status: sport.varsity_list_status }, { version, source, count: entries.length });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    broadcast('update', { scope: 'rosters', sportId: sport.id });
    return { sport: db.prepare('SELECT * FROM sports WHERE id = ?').get(sport.id) };
  });

  // ======================== REPLACEMENTS (REG-03 / T04) ========================
  router.get('/api/replacements', ({ user }) => {
    requireRoles(user, ['club', 'sports_lead', 'field_staff', 'director', 'president', 'admin_year'], 'ไม่มีสิทธิ์ดูคำร้องขอเปลี่ยนตัวนักกีฬา');
    let sql = `
      SELECT rr.*, r.team_label, r.version AS roster_version, c.full_name AS category_name,
             a_out.student_id AS out_student_id, a_out.full_name AS out_full_name,
             a_in.student_id AS in_student_id, a_in.full_name AS in_full_name,
             f.short_name AS faculty_short, f.color_hex
      FROM replacement_requests rr
      JOIN rosters r ON r.id = rr.roster_id
      JOIN categories c ON c.id = rr.category_id
      JOIN athletes a_out ON a_out.id = rr.out_athlete_id
      JOIN athletes a_in ON a_in.id = rr.in_athlete_id
      JOIN faculties f ON f.id = rr.faculty_id
    `;
    const params = [];
    if (user.role === 'club') {
      sql += ' WHERE rr.faculty_id = ?';
      params.push(user.faculty_id);
    }
    sql += ' ORDER BY rr.created_at DESC';
    const rows = db.prepare(sql).all(...params);
    if (user.role === 'field_staff') {
      return { replacements: rows.map(({ evidence_note, ...rest }) => rest) };
    }
    return { replacements: rows };
  });

  router.post('/api/replacements', ({ user, body }) => {
    requireRoles(user, ['club', 'sports_lead', 'field_staff'], 'เฉพาะสโมสรคณะหรือฝ่ายกีฬาเท่านั้นที่ยื่นคำร้องขอเปลี่ยนตัวได้');
    const roster = db.prepare('SELECT * FROM rosters WHERE id = ?').get(body.roster_id);
    if (!roster) {
      const err = new Error('ไม่พบรายชื่อทีม');
      err.statusCode = 404;
      throw err;
    }
    if (user.role === 'club' && roster.faculty_id !== user.faculty_id) {
      const err = new Error('สโมสรคณะยื่นคำร้องเปลี่ยนตัวได้เฉพาะคณะของตน');
      err.statusCode = 403;
      throw err;
    }
    if (!body.out_athlete_id || !body.in_athlete_id || !String(body.reason || '').trim()) {
      const err = new Error('กรุณาเลือกนักกีฬาที่ออก นักกีฬาที่เข้า และระบุเหตุผล');
      err.statusCode = 400;
      throw err;
    }
    const inAth = db.prepare('SELECT * FROM athletes WHERE id = ? AND faculty_id = ?').get(body.in_athlete_id, roster.faculty_id);
    if (!inAth) {
      const err = new Error('นักกีฬาที่เข้าต้องอยู่ในคณะเดียวกัน');
      err.statusCode = 400;
      throw err;
    }

    const cat = db.prepare('SELECT c.*, s.varsity_list_status, s.name AS sport_name FROM categories c JOIN sports s ON s.id = c.sport_id WHERE c.id = ?').get(roster.category_id);
    const quotaWarn = cat.varsity_list_status !== 'verified'
      ? `รอตรวจสอบด้วยคน: ยังไม่มีรายชื่อตัวแทนมหาวิทยาลัยของกีฬา ${cat.sport_name}`
      : 'รอฝ่ายกีฬาตรวจโควตาและตารางชนก่อนอนุมัติ';

    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const id = `rep-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO replacement_requests (id, edition_id, roster_id, category_id, faculty_id, out_athlete_id, in_athlete_id, reason, evidence_note, reported_channel, reported_by_name, status, quota_warning, conflict_warning, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, '', ?)
    `).run(
      id, edition.id, roster.id, roster.category_id, roster.faculty_id,
      body.out_athlete_id, body.in_athlete_id, String(body.reason).trim(),
      String(body.evidence_note || ''), body.reported_channel || 'web',
      String(body.reported_by_name || user.full_name), quotaWarn, now
    );

    createNotification(db, {
      target_role: 'sports_lead',
      severity: 'warning',
      title: `คำร้องขอเปลี่ยนตัวนักกีฬา: ${roster.team_label}`,
      message: `เหตุผล: ${body.reason} (รายชื่อสนามยังเหมือนเดิมจนกว่าจะอนุมัติ)`,
      link_module: 'athletes',
      link_entity_id: id,
    });
    logAudit(db, user, 'replacement.create', 'replacement', id, null, { roster_id: roster.id, out: body.out_athlete_id, in: body.in_athlete_id }, body.reason);
    broadcast('update', { scope: 'rosters', id });
    return { replacement: db.prepare('SELECT * FROM replacement_requests WHERE id = ?').get(id) };
  });

  // PRD REG-03 / T04: Decide replacement — field roster changes ONLY when approved!
  router.post('/api/replacements/:id/decide', ({ user, params, body }) => {
    requireRoles(user, ['sports_lead'], 'เฉพาะฝ่ายจัดการแข่งขันกีฬาเท่านั้นที่อนุมัติหรือปฏิเสธการเปลี่ยนตัวนักกีฬาได้');
    const reqRow = db.prepare('SELECT * FROM replacement_requests WHERE id = ?').get(params.id);
    if (!reqRow) {
      const err = new Error('ไม่พบคำร้องขอเปลี่ยนตัว');
      err.statusCode = 404;
      throw err;
    }
    if (reqRow.status !== 'pending') {
      const err = new Error('คำร้องนี้ถูกพิจารณาแล้ว');
      err.statusCode = 409;
      throw err;
    }

    const decision = body.decision === 'approved' ? 'approved' : 'rejected';
    const note = String(body.decision_note || (decision === 'approved' ? 'ตรวจโควตาและตารางแล้ว อนุมัติเปลี่ยนตัว' : 'ไม่อนุมัติคำร้อง')).trim();
    const now = new Date().toISOString();

    if (decision === 'rejected') {
      db.prepare('UPDATE replacement_requests SET status = ?, decision_note = ?, decided_by = ?, decided_at = ? WHERE id = ?').run(
        'rejected', note, user.id, now, reqRow.id
      );
      logAudit(db, user, 'replacement.reject', 'replacement', reqRow.id, { status: 'pending' }, { status: 'rejected' }, note);
      createNotification(db, {
        target_faculty_id: reqRow.faculty_id,
        severity: 'warning',
        title: 'คำร้องเปลี่ยนตัวไม่ผ่านการอนุมัติ (รายชื่อสนามคงเดิม)',
        message: note,
        link_module: 'athletes',
        link_entity_id: reqRow.id,
      });
      broadcast('update', { scope: 'rosters', id: reqRow.id });
      return { replacement: db.prepare('SELECT * FROM replacement_requests WHERE id = ?').get(reqRow.id), roster_updated: false };
    }

    // Approve: swap member in roster, bump roster version, re-evaluate quota & check schedule conflicts!
    let conflictWarn = '';
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE roster_members SET is_active = 0 WHERE roster_id = ? AND athlete_id = ?').run(reqRow.roster_id, reqRow.out_athlete_id);
      db.prepare(`
        INSERT INTO roster_members (roster_id, athlete_id, jersey_no, role_in_team, is_active)
        VALUES (?, ?, '99', 'sub_approved', 1)
        ON CONFLICT(roster_id, athlete_id) DO UPDATE SET is_active = 1, role_in_team = 'sub_approved'
      `).run(reqRow.roster_id, reqRow.in_athlete_id);

      const evalRes = evaluateRosterQuota(db, reqRow.roster_id);
      if (evalRes.status === 'failed') {
        db.exec('ROLLBACK');
        const err = new Error(`ไม่สามารถอนุมัติเปลี่ยนตัวได้เนื่องจากผิดเงื่อนไขโควตา: ${evalRes.note}`);
        err.statusCode = 400;
        throw err;
      }

      // Check schedule conflicts for all upcoming matches of this category+faculty
      const upcoming = db.prepare(`
        SELECT * FROM matches
        WHERE category_id = ? AND (home_faculty_id = ? OR away_faculty_id = ?) AND status != 'finished'
      `).all(reqRow.category_id, reqRow.faculty_id, reqRow.faculty_id);
      const conflictMsgs = [];
      for (const m of upcoming) {
        const chk = checkScheduleConflicts(db, m);
        for (const c of chk.conflicts) {
          if (c.code === 'ATHLETE_CONFLICT') conflictMsgs.push(`${m.match_code}: ${c.message}`);
        }
      }
      conflictWarn = conflictMsgs.join(' | ');

      db.prepare('UPDATE rosters SET version = version + 1, quota_check_status = ?, quota_note = ?, updated_at = ? WHERE id = ?').run(
        evalRes.status, evalRes.note, now, reqRow.roster_id
      );
      db.prepare('UPDATE replacement_requests SET status = ?, quota_warning = ?, conflict_warning = ?, decision_note = ?, decided_by = ?, decided_at = ? WHERE id = ?').run(
        'approved', evalRes.note, conflictWarn, note, user.id, now, reqRow.id
      );
      // MVP v1.1 PASS-01 #4: Sync passes for both outgoing and incoming athletes!
      // Outgoing keeps pass if still approved in another sport; suspended if 0 approved rosters remain.
      syncAthletePassEligibility(db, reqRow.in_athlete_id, user.id);
      syncAthletePassEligibility(db, reqRow.out_athlete_id, user.id, {
        suspendReason: 'ถูกเปลี่ยนตัวออกจากรายชื่อและไม่มีรายการที่อนุมัติเหลือในงานนี้แล้ว',
      });
      // Invalidate stale reviews even when the removed player was not selected.
      db.prepare(`UPDATE match_lineups SET lineup_version = lineup_version + 1, status = 'draft', updated_by = ?, updated_at = ?
        WHERE faculty_id = ? AND status != 'locked'
        AND match_id IN (SELECT id FROM matches WHERE category_id = ? AND status != 'finished')`)
        .run(user.id, now, reqRow.faculty_id, reqRow.category_id);
      // Remove outgoing athlete from unlocked future lineups of this category
      db.prepare(`
        DELETE FROM match_lineup_entries
        WHERE athlete_id = ? AND lineup_id IN (
          SELECT ml.id FROM match_lineups ml
          JOIN matches m ON m.id = ml.match_id
          WHERE m.category_id = ? AND ml.faculty_id = ? AND ml.status != 'locked' AND m.status != 'finished'
        )
      `).run(reqRow.out_athlete_id, reqRow.category_id, reqRow.faculty_id);
      logAudit(db, user, 'replacement.approve', 'roster', reqRow.roster_id, { out_athlete_id: reqRow.out_athlete_id }, { in_athlete_id: reqRow.in_athlete_id, conflict_warning: conflictWarn }, note);
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }

    const updatedRoster = db.prepare('SELECT * FROM rosters WHERE id = ?').get(reqRow.roster_id);
    createNotification(db, {
      target_role: 'field_staff',
      severity: 'warning',
      title: `อัปเดตรายชื่อสนามรุ่นใหม่ (v${updatedRoster.version}): ${updatedRoster.team_label}`,
      message: `ฝ่ายกีฬาอนุมัติเปลี่ยนตัวแล้ว กรุณาใช้รายชื่อรุ่น v${updatedRoster.version} ที่จุดเช็กอิน`,
      link_module: 'matches',
      link_entity_id: updatedRoster.id,
    });
    createNotification(db, {
      target_faculty_id: reqRow.faculty_id,
      severity: 'info',
      title: `อนุมัติคำร้องเปลี่ยนตัวแล้ว (รายชื่อรุ่น v${updatedRoster.version})`,
      message: conflictWarn ? `อนุมัติแล้ว แต่พบคำเตือนตารางชน: ${conflictWarn}` : note,
      link_module: 'athletes',
      link_entity_id: reqRow.id,
    });
    broadcast('update', { scope: 'rosters', id: reqRow.id });
    return {
      replacement: db.prepare('SELECT * FROM replacement_requests WHERE id = ?').get(reqRow.id),
      roster: updatedRoster,
      roster_updated: true,
    };
  });

  // ======================== DRAW, SCHEDULE & CONFLICTS (DRAW-01, TIME-01/02, T05/T06/T07) ========================
  router.get('/api/matches', ({ user, query }) => {
    let sql = `
      SELECT m.*, c.full_name AS category_name, c.sport_id, s.name AS sport_name, s.score_unit, s.live_mode, s.is_online,
             v.name AS venue_name,
             fh.short_name AS home_short, fh.color_name AS home_color_name, fh.color_hex AS home_color_hex,
             fa.short_name AS away_short, fa.color_name AS away_color_name, fa.color_hex AS away_color_hex
      FROM matches m
      JOIN categories c ON c.id = m.category_id
      JOIN sports s ON s.id = c.sport_id
      LEFT JOIN venues v ON v.id = m.venue_id
      LEFT JOIN faculties fh ON fh.id = m.home_faculty_id
      LEFT JOIN faculties fa ON fa.id = m.away_faculty_id
    `;
    const where = [];
    const params = [];
    const canSeeMatchInternalRole = ['sports_lead', 'field_staff', 'director', 'president'].includes(user.role);
    const canSeeDraftSchedule = canSeeMatchInternalRole || ['venue_lead', 'ceremony_lead', 'admin_year'].includes(user.role);
    if (!canSeeDraftSchedule) {
      where.push("m.schedule_status = 'published'");
    }
    if (query.category_id) {
      where.push('m.category_id = ?');
      params.push(query.category_id);
    }
    if (query.date) {
      where.push('m.match_date = ?');
      params.push(query.date);
    }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY m.match_date ASC, m.start_time ASC, m.round_order ASC, m.slot_index ASC';

    const rows = db.prepare(sql).all(...params);
    const enriched = rows.map((m) => {
      const canSeeThisMatchInternal =
        canSeeMatchInternalRole &&
        !(user.role === 'field_staff' && user.venue_scope && m.venue_id && m.venue_id !== user.venue_scope);
      if (!canSeeThisMatchInternal) {
        return sanitizeMatchForViewer(m);
      }
      const check = m.status !== 'finished' ? checkScheduleConflicts(db, m) : { conflicts: [], warnings: [] };
      const homeRoster = m.home_faculty_id ? db.prepare("SELECT id, version, status FROM rosters WHERE category_id = ? AND faculty_id = ?").get(m.category_id, m.home_faculty_id) : null;
      const awayRoster = m.away_faculty_id ? db.prepare("SELECT id, version, status FROM rosters WHERE category_id = ? AND faculty_id = ?").get(m.category_id, m.away_faculty_id) : null;
      const isConfirmed = m.result_status === 'approved' && !m.is_frozen;
      const winState = getMatchWindowState(db, m);
      const individualCount = db.prepare('SELECT COUNT(*) AS cnt FROM match_checkins WHERE match_id = ?').get(m.id).cnt;
      return {
        ...m,
        is_score_verified: isConfirmed,
        score_badge: isConfirmed
          ? 'ผลรับรองทางการ'
          : m.result_status === 'live_unverified'
            ? 'คะแนนสด · ยังไม่รับรอง'
            : m.result_status === 'submitted'
              ? 'รอรับรองผลทางการ'
              : 'รอแข่งขัน',
        live_events: parseJsonSafe(m.live_events_json, []),
        checkin: parseJsonSafe(m.checkin_json, {}),
        checkin_window: winState,
        individual_checkin_count: individualCount,
        home_roster_version: homeRoster?.version || null,
        away_roster_version: awayRoster?.version || null,
        conflicts: check.conflicts,
        warnings: check.warnings,
      };
    });
    return { matches: enriched };
  });

  // DRAW-01 / T05: Manual Draw
  router.post('/api/categories/:id/draw', ({ user, params, body }) => {
    requireRoles(user, ['sports_lead', 'director'], 'เฉพาะฝ่ายจัดการแข่งขันกีฬาเท่านั้นที่บันทึกผลจับสลากสายแข่งได้');
    const facultyIds = Array.isArray(body.faculty_ids) ? body.faculty_ids : [];
    const result = generateManualDraw(db, params.id, facultyIds, body.bye_faculty_id || null, body.venue_id || null, body.base_date || '2027-01-21');
    for (const mid of (result.match_ids || [])) {
      const mRow = db.prepare('SELECT * FROM matches WHERE id = ?').get(mid);
      if (mRow) ensureMatchWindow(db, mRow);
    }
    logAudit(db, user, 'draw.confirm', 'category', params.id, null, result);
    broadcast('update', { scope: 'matches', category_id: params.id });
    return result;
  });

  // Check conflicts + propose next valid slot (TIME-01 / T06 / T07)
  router.post('/api/matches/check-conflicts', ({ user, body }) => {
    requireRoles(user, ['sports_lead', 'director', 'ceremony_lead', 'venue_lead'], 'ไม่มีสิทธิ์ตรวจตารางชน');
    const check = checkScheduleConflicts(db, body);
    const proposal = check.conflicts.length > 0 ? proposeNextValidSlot(db, body) : null;
    if (['sports_lead', 'director'].includes(user.role)) {
      return { ...check, proposed_slot: proposal };
    }
    const redactAthleteConflict = (item) => {
      if (item.code === 'ATHLETE_CONFLICT' || item.code === 'POTENTIAL_ATHLETE_CONFLICT') {
        return {
          code: item.code,
          other_match_code: item.other_match_code,
          message: `พบนักกีฬาลงแข่งชนเวลากับคู่ ${item.other_match_code || '-'} (สงวนชื่อ-รหัสนักศึกษาเฉพาะฝ่ายกีฬา)`,
        };
      }
      return item;
    };
    return {
      conflicts: check.conflicts.map(redactAthleteConflict),
      warnings: check.warnings.map(redactAthleteConflict),
      proposed_slot: proposal
        ? { ...proposal, warnings: (proposal.warnings || []).map(redactAthleteConflict) }
        : null,
    };
  });

  // Create ad-hoc match (e.g. testing 5th badminton court or volleyball clash in T06!)
  router.post('/api/matches', ({ user, body }) => {
    requireRoles(user, ['sports_lead', 'director'], 'เฉพาะฝ่ายจัดการแข่งขันกีฬาเท่านั้นที่เพิ่มคู่แข่งขันได้');
    const category = db.prepare('SELECT c.*, s.match_duration_min, s.venue_group FROM categories c JOIN sports s ON s.id = c.sport_id WHERE c.id = ?').get(body.category_id);
    if (!category) {
      const err = new Error('ไม่พบประเภทกีฬา');
      err.statusCode = 404;
      throw err;
    }
    const venueId = body.venue_id || db.prepare('SELECT id FROM venues WHERE venue_group = ? LIMIT 1').get(category.venue_group)?.id || null;
    const candidate = {
      id: `m-new-${Date.now().toString(36)}`,
      category_id: category.id,
      round_order: Number(body.round_order || 1),
      home_faculty_id: body.home_faculty_id || null,
      away_faculty_id: body.away_faculty_id || null,
      venue_id: venueId,
      court_no: Number(body.court_no || 1),
      match_date: body.match_date,
      start_time: body.start_time,
      end_time: body.end_time,
    };

    const check = checkScheduleConflicts(db, candidate);
    const scheduleStatus = body.publish ? 'published' : 'draft';
    if (scheduleStatus === 'published' && (check.conflicts.length > 0 || check.warnings.some((w) => w.code === 'VENUE_UNAPPROVED'))) {
      const proposal = proposeNextValidSlot(db, candidate);
      const err = new Error(check.conflicts[0]?.message || check.warnings[0]?.message || 'พบตารางชน ห้ามประกาศ');
      err.statusCode = 409;
      err.details = { conflicts: check.conflicts, warnings: check.warnings, proposed_slot: proposal };
      throw err;
    }

    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const now = new Date().toISOString();
    const code = String(body.match_code || `${category.id.replace('cat-', '').toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`);
    db.prepare(`
      INSERT INTO matches (id, edition_id, category_id, match_code, round_name, round_order, slot_index, home_faculty_id, away_faculty_id, venue_id, court_no, match_date, start_time, end_time, schedule_status, status, live_events_json, checkin_json, result_status, result_version, is_frozen, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', '[]', '{}', 'none', 1, 0, ?)
    `).run(
      candidate.id, edition.id, category.id, code, String(body.round_name || 'รอบแรก'), candidate.round_order,
      candidate.home_faculty_id, candidate.away_faculty_id, venueId, candidate.court_no,
      candidate.match_date, candidate.start_time, candidate.end_time, scheduleStatus, now
    );
    const createdMatch = db.prepare('SELECT * FROM matches WHERE id = ?').get(candidate.id);
    ensureMatchWindow(db, createdMatch);
    logAudit(db, user, 'match.create', 'match', candidate.id, null, candidate);
    broadcast('update', { scope: 'matches', id: candidate.id });
    return {
      match: createdMatch,
      conflicts: check.conflicts,
      warnings: check.warnings,
      proposed_slot: check.conflicts.length > 0 ? proposeNextValidSlot(db, candidate) : null,
    };
  });

  // Update schedule / publish / reschedule (TIME-01, TIME-02, T06, T07)
  router.post('/api/matches/:id/schedule', ({ user, params, body }) => {
    requireRoles(user, ['sports_lead', 'director'], 'เฉพาะฝ่ายจัดการแข่งขันกีฬาเท่านั้นที่ปรับหรือประกาศตารางได้');
    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(params.id);
    if (!match) {
      const err = new Error('ไม่พบคู่แข่งขัน');
      err.statusCode = 404;
      throw err;
    }

    const candidate = {
      ...match,
      match_date: body.match_date ?? match.match_date,
      start_time: body.start_time ?? match.start_time,
      end_time: body.end_time ?? match.end_time,
      venue_id: body.venue_id ?? match.venue_id,
      court_no: body.court_no !== undefined ? Number(body.court_no) : match.court_no,
    };
    const nextScheduleStatus = body.schedule_status || match.schedule_status;
    const check = checkScheduleConflicts(db, candidate);

    if (nextScheduleStatus === 'published' && (check.conflicts.length > 0 || check.warnings.some((w) => w.code === 'VENUE_UNAPPROVED'))) {
      const proposal = proposeNextValidSlot(db, candidate);
      const err = new Error(check.conflicts[0]?.message || check.warnings[0]?.message || 'ไม่สามารถประกาศตารางที่มีเวลาชนกันได้');
      err.statusCode = 409;
      err.details = { conflicts: check.conflicts, warnings: check.warnings, proposed_slot: proposal };
      throw err;
    }

    const now = new Date().toISOString();
    const changedTime = candidate.match_date !== match.match_date || candidate.start_time !== match.start_time;
    const changedVenue = candidate.venue_id !== match.venue_id || Number(candidate.court_no || 1) !== Number(match.court_no || 1);
    const reason = String(body.reason || (changedTime ? 'ปรับตารางแข่งขัน' : 'อัปเดตสถานะตาราง'));

    db.prepare(`
      UPDATE matches SET match_date = ?, start_time = ?, end_time = ?, venue_id = ?, court_no = ?, schedule_status = ?, reschedule_note = ?, updated_at = ?
      WHERE id = ?
    `).run(
      candidate.match_date, candidate.start_time, candidate.end_time, candidate.venue_id, candidate.court_no,
      nextScheduleStatus, changedTime ? `${match.match_date} ${match.start_time} -> ${candidate.match_date} ${candidate.start_time} (${reason})` : match.reschedule_note,
      now, match.id
    );

    // MVP v1.1 WINDOW-01: Recalculate default check-in window OR preserve override + flag recheck!
    let updatedWindow = null;
    if (changedTime) {
      updatedWindow = syncMatchWindowOnScheduleChange(db, match.id, user, reason);
    } else {
      updatedWindow = ensureMatchWindow(db, db.prepare('SELECT * FROM matches WHERE id = ?').get(match.id));
    }

    if ((changedTime || changedVenue || match.schedule_status !== 'published') && nextScheduleStatus === 'published') {
      const venueName = candidate.venue_id ? (db.prepare('SELECT name FROM venues WHERE id = ?').get(candidate.venue_id)?.name || '-') : '-';
      notifyMatchAthletes(
        db,
        match.id,
        'schedule_changed',
        `ปรับเวลา/สนามแข่งขัน: คู่ ${match.match_code}`,
        `เปลี่ยนเป็น ${candidate.match_date} เวลา ${candidate.start_time} น. สนาม ${venueName} (${reason})`
      );
    }

    if (changedTime && match.schedule_status === 'published') {
      // Flag affected PR posts & notify faculties
      db.prepare("UPDATE pr_posts SET needs_update = 1, stale_reason = ? WHERE linked_match_id = ? AND status = 'published'").run(
        `ตารางคู่ ${match.match_code} เปลี่ยนเวลาเป็น ${candidate.match_date} ${candidate.start_time} น.`, match.id
      );
      createNotification(db, {
        target_department_id: 'dept-6',
        severity: 'warning',
        title: `เลื่อนเวลาแข่งขันคู่ ${match.match_code}`,
        message: `เปลี่ยนเป็น ${candidate.match_date} ${candidate.start_time} น. (${reason}) — กรุณาตรวจสื่อที่เผยแพร่แล้ว`,
        link_module: 'pr',
        link_entity_id: match.id,
      });
    }

    logAudit(db, user, 'match.schedule', 'match', match.id, { match_date: match.match_date, start_time: match.start_time, schedule_status: match.schedule_status }, { match_date: candidate.match_date, start_time: candidate.start_time, schedule_status: nextScheduleStatus }, reason);
    broadcast('update', { scope: 'matches', id: match.id });
    const latestMatch = db.prepare('SELECT * FROM matches WHERE id = ?').get(match.id);
    return {
      match: latestMatch,
      checkin_window: getMatchWindowState(db, latestMatch),
      conflicts: check.conflicts,
      warnings: check.warnings,
      proposed_slot: check.conflicts.length > 0 ? proposeNextValidSlot(db, candidate) : null,
    };
  });

  // ======================== MATCH CHECK-IN (LEGACY BYPASS BLOCKED IN v1.1), LIVE SCORE & OFFICIAL APPROVAL (MATCH-01) ========================
  router.post('/api/matches/:id/checkin', ({ user }) => {
    requireRoles(user, ['field_staff', 'sports_lead'], 'เฉพาะเจ้าหน้าที่ประจำสนามหรือฝ่ายกีฬาเท่านั้นที่บันทึกเช็กอินได้');
    const err = new Error('ระบบอัปเกรดเป็นเช็กอินรายบุคคลผ่านบัตร QR หรือรหัสนักศึกษาแล้ว (ห้ามข้ามขั้นตอนด้วยเช็กอินเหมาทีมเดิม) กรุณาใช้จุดรายงานตัวรายบุคคล');
    err.statusCode = 410;
    err.details = { replacement_endpoint: '/api/matches/:id/checkin-confirm' };
    throw err;
  });

  router.post('/api/matches/:id/score', ({ user, params, body }) => {
    requireRoles(user, ['field_staff', 'sports_lead'], 'เฉพาะเจ้าหน้าที่ประจำสนามหรือฝ่ายกีฬาเท่านั้นที่บันทึกคะแนนได้');
    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(params.id);
    if (!match) {
      const err = new Error('ไม่พบคู่แข่งขัน');
      err.statusCode = 404;
      throw err;
    }
    assertFieldVenueScope(user, match.venue_id, 'บันทึกคะแนน');
    if (match.is_frozen) {
      const err = new Error(`คู่นี้ถูกสั่งพักการรับรองผล (${match.freeze_reason || 'อยู่ระหว่างพิจารณาข้อประท้วง'}) ไม่สามารถแก้ไขคะแนนได้`);
      err.statusCode = 409;
      throw err;
    }
    if (match.result_status === 'approved') {
      const err = new Error('คู่นี้รับรองผลทางการแล้ว การแก้ไขผลต้องทำโดยฝ่ายกีฬาพร้อมเหตุผลและบันทึกประวัติ');
      err.statusCode = 409;
      throw err;
    }

    const mode = body.mode === 'submit_final' ? 'submit_final' : 'live';
    const homeScore = Number(body.home_score ?? 0);
    const awayScore = Number(body.away_score ?? 0);
    if (Number.isNaN(homeScore) || Number.isNaN(awayScore) || homeScore < 0 || awayScore < 0) {
      const err = new Error('คะแนนต้องเป็นตัวเลขไม่ติดลบ');
      err.statusCode = 400;
      throw err;
    }
    if (mode === 'submit_final' && homeScore === awayScore && !body.winner_faculty_id) {
      const err = new Error('การแข่งแพ้คัดออกเมื่อคะแนนเสมอ กรุณาระบุคณะผู้ชนะ (เช่น ดวลจุดโทษ)');
      err.statusCode = 400;
      throw err;
    }

    const events = parseJsonSafe(match.live_events_json, []);
    if (body.event_text) {
      events.push({
        minute: body.event_minute || '',
        team: body.event_team || 'info',
        text: String(body.event_text).trim(),
        at: new Date().toISOString(),
      });
    }

    let winner = null;
    let loser = null;
    if (mode === 'submit_final') {
      winner = body.winner_faculty_id || (homeScore > awayScore ? match.home_faculty_id : match.away_faculty_id);
      loser = winner === match.home_faculty_id ? match.away_faculty_id : match.home_faculty_id;
    }

    const now = new Date().toISOString();
    const nextStatus = mode === 'submit_final' ? 'finished' : 'live';
    const nextResultStatus = mode === 'submit_final' ? 'submitted' : 'live_unverified';

    db.prepare(`
      UPDATE matches SET status = ?, home_score = ?, away_score = ?, live_events_json = ?, winner_faculty_id = ?, loser_faculty_id = ?, result_sheet_note = ?, result_status = ?, submitted_by = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextStatus, homeScore, awayScore, JSON.stringify(events), winner, loser,
      String(body.result_sheet_note || match.result_sheet_note || ''), nextResultStatus, user.id, now, match.id
    );

    if (mode === 'submit_final') {
      createNotification(db, {
        target_role: 'sports_lead',
        severity: 'info',
        title: `สนามส่งผลรอรับรอง: ${match.match_code} (${homeScore}-${awayScore})`,
        message: `ส่งโดย ${user.full_name} — ยังไม่ถือเป็นผลทางการจนกว่าฝ่ายกีฬาจะยืนยัน`,
        link_module: 'matches',
        link_entity_id: match.id,
      });
    }
    logAudit(db, user, `match.${mode}`, 'match', match.id, { home_score: match.home_score, away_score: match.away_score }, { home_score: homeScore, away_score: awayScore, result_status: nextResultStatus });
    broadcast('update', { scope: 'matches', id: match.id });
    return { match: db.prepare('SELECT * FROM matches WHERE id = ?').get(match.id) };
  });

  // Official Result Approval (Sports Lead ONLY — blocks when frozen by protest T08!)
  router.post('/api/matches/:id/approve', ({ user, params, body }) => {
    requireRoles(user, ['sports_lead'], 'เฉพาะหัวหน้าฝ่ายจัดการแข่งขันกีฬาเท่านั้นที่รับรองหรือแก้ไขผลทางการได้ (ผู้ดูแลปีงานไม่มีสิทธิ์รับรองผล)');
    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(params.id);
    if (!match) {
      const err = new Error('ไม่พบคู่แข่งขัน');
      err.statusCode = 404;
      throw err;
    }
    if (match.is_frozen) {
      const err = new Error(`คู่นี้ถูกสั่งพักการรับรองผล (${match.freeze_reason || 'อยู่ระหว่างพิจารณาข้อประท้วง'}) ไม่สามารถรับรองหรือเลื่อนสายได้`);
      err.statusCode = 409;
      throw err;
    }

    const action = body.action === 'return' ? 'return' : 'approve';
    const reason = String(body.reason || '').trim();
    const now = new Date().toISOString();

    if (action === 'return') {
      if (match.result_status !== 'submitted') {
        const err = new Error('สามารถส่งคืนผลได้เฉพาะคู่ที่สนามส่งผลรอรับรองแล้วเท่านั้น');
        err.statusCode = 409;
        throw err;
      }
      if (!reason) {
        const err = new Error('กรุณาระบุเหตุผลเมื่อส่งคืนผลให้สนามตรวจสอบใหม่');
        err.statusCode = 400;
        throw err;
      }
      db.prepare("UPDATE matches SET result_status = 'returned', result_sheet_note = ?, updated_at = ? WHERE id = ?").run(reason, now, match.id);
      logAudit(db, user, 'match.return_result', 'match', match.id, { result_status: match.result_status }, { result_status: 'returned' }, reason);
      broadcast('update', { scope: 'matches', id: match.id });
      return { match: db.prepare('SELECT * FROM matches WHERE id = ?').get(match.id) };
    }

    const isRevision = match.result_status === 'approved';
    if (isRevision && !reason) {
      const err = new Error('กรุณาระบุเหตุผลเมื่อแก้ไขผลทางการที่รับรองแล้ว');
      err.statusCode = 400;
      throw err;
    }
    const homeScore = body.home_score !== undefined ? Number(body.home_score) : match.home_score;
    const awayScore = body.away_score !== undefined ? Number(body.away_score) : match.away_score;
    const winner = body.winner_faculty_id || (homeScore > awayScore ? match.home_faculty_id : match.away_faculty_id);
    const loser = winner === match.home_faculty_id ? match.away_faculty_id : match.home_faculty_id;
    const nextVersion = isRevision ? match.result_version + 1 : match.result_version;

    db.prepare(`
      UPDATE matches SET status = 'finished', home_score = ?, away_score = ?, winner_faculty_id = ?, loser_faculty_id = ?, result_status = 'approved', result_version = ?, approved_by = ?, approved_at = ?, updated_at = ?
      WHERE id = ?
    `).run(homeScore, awayScore, winner, loser, nextVersion, user.id, now, now, match.id);

    const advanced = advanceBracket(db, match.id);

    // MVP v1.1 PORTAL-02: Notify participating athletes of official approved result & next round advancement!
    notifyMatchAthletes(
      db,
      match.id,
      'result_approved',
      `รับรองผลทางการแล้ว: คู่ ${match.match_code} (${homeScore}-${awayScore})`,
      isRevision
        ? `ฝ่ายจัดการแข่งขันกีฬาปรับปรุงผลทางการเป็นรุ่น v${nextVersion} (${homeScore}-${awayScore})`
        : `ฝ่ายจัดการแข่งขันกีฬารับรองผลอย่างเป็นทางการแล้ว (${homeScore}-${awayScore})`
    );
    for (const nextMatchId of advanced) {
      const nextMatch = db.prepare('SELECT * FROM matches WHERE id = ?').get(nextMatchId);
      if (nextMatch) {
        notifyMatchAthletes(
          db,
          nextMatch.id,
          'next_round',
          `อัปเดตคู่แข่งรอบถัดไป: ${nextMatch.match_code} (${nextMatch.round_name})`,
          `กำหนดแข่งวันที่ ${nextMatch.match_date || '-'} เวลา ${nextMatch.start_time || '-'} น. (ต้องเช็กอินใหม่สำหรับรอบนี้)`
        );
      }
    }

    if (isRevision) {
      db.prepare("UPDATE pr_posts SET needs_update = 1, stale_reason = ? WHERE linked_match_id = ? AND status = 'published'").run(
        `ผลทางการคู่ ${match.match_code} ถูกแก้ไขเป็นรุ่น v${nextVersion} (${homeScore}-${awayScore}) — กรุณาอัปเดตสื่อที่เผยแพร่ไปแล้ว`, match.id
      );
      createNotification(db, {
        target_department_id: 'dept-6',
        severity: 'urgent',
        title: `ผลทางการถูกแก้ไข (v${nextVersion}): ${match.match_code}`,
        message: 'ระบบทำเครื่องหมายสื่อเดิมที่เผยแพร่แล้วให้ตรวจสอบแก้ไข',
        link_module: 'pr',
        link_entity_id: match.id,
      });
    } else {
      createNotification(db, {
        target_department_id: 'dept-6',
        severity: 'info',
        title: `รับรองผลทางการแล้ว: ${match.match_code} (${homeScore}-${awayScore})`,
        message: 'พร้อมนำไปจัดทำภาพและประกาศบนหน้าสาธารณะ',
        link_module: 'pr',
        link_entity_id: match.id,
      });
    }

    logAudit(db, user, isRevision ? 'match.revise_approved' : 'match.approve', 'match', match.id, { home_score: match.home_score, away_score: match.away_score, result_version: match.result_version }, { home_score: homeScore, away_score: awayScore, winner, result_version: nextVersion }, reason);
    broadcast('update', { scope: 'matches', id: match.id });
    return {
      match: db.prepare('SELECT * FROM matches WHERE id = ?').get(match.id),
      advanced_matches: advanced,
      standings: computeStandings(db),
    };
  });

  // ======================== PROTESTS (CASE-01 / T08) ========================
  router.get('/api/protests', ({ user }) => {
    requireRoles(user, ['president', 'director', 'sports_lead', 'field_staff', 'club', 'admin_year'], 'บทบาทนี้ไม่มีสิทธิ์เปิดดูข้อร้องเรียนหรือการประท้วง');
    let sql = `
      SELECT p.*, m.match_code, m.home_score, m.away_score, m.result_status AS match_result_status, m.venue_id AS match_venue_id, m.is_frozen, f.short_name AS faculty_short
      FROM protests p
      LEFT JOIN matches m ON m.id = p.match_id
      LEFT JOIN faculties f ON f.id = p.filed_by_faculty_id
    `;
    const params = [];
    if (user.role === 'club') {
      // Club sees ONLY protests filed by their own faculty
      sql += ' WHERE p.filed_by_faculty_id = ?';
      params.push(user.faculty_id);
    } else if (user.role === 'field_staff' && user.venue_scope) {
      sql += ' WHERE (m.venue_id = ? OR p.received_by = ?)';
      params.push(user.venue_scope, user.id);
    }
    sql += ' ORDER BY p.created_at DESC';
    const rows = db.prepare(sql).all(...params);
    const canSeeRawEvidence = ['president', 'director', 'sports_lead', 'admin_year'].includes(user.role);
    const protests = rows.map(({ match_result_status, match_venue_id, ...p }) => {
      const showScore = canSeeRawEvidence || (match_result_status === 'approved' && !p.is_frozen);
      const out = {
        ...p,
        home_score: showScore ? p.home_score : null,
        away_score: showScore ? p.away_score : null,
      };
      if (!canSeeRawEvidence) {
        delete out.evidence_note;
      }
      return out;
    });
    return { protests };
  });

  router.post('/api/protests', ({ user, body }) => {
    requireRoles(user, ['field_staff', 'sports_lead', 'club', 'director', 'president'], 'ไม่มีสิทธิ์ยื่นหรือรับเรื่องประท้วง');
    const description = String(body.description || '').trim();
    if (!description) {
      const err = new Error('กรุณาระบุรายละเอียดข้อประท้วง');
      err.statusCode = 400;
      throw err;
    }
    if (user.role === 'club' && body.filed_by_faculty_id && body.filed_by_faculty_id !== user.faculty_id) {
      const err = new Error('สโมสรคณะสามารถยื่นคำร้องประท้วงได้เฉพาะในนามคณะของตนเอง');
      err.statusCode = 403;
      throw err;
    }
    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const id = `prt-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const severity = body.severity === 'severe' ? 'severe' : 'normal';
    const hold = user.role === 'club' ? 0 : (body.hold_result ? 1 : 0);

    let categoryLabel = String(body.category_label || 'รายการแข่งขัน');
    if (body.match_id) {
      const m = db.prepare('SELECT m.match_code, m.venue_id, c.full_name FROM matches m JOIN categories c ON c.id = m.category_id WHERE m.id = ?').get(body.match_id);
      if (m) {
        assertFieldVenueScope(user, m.venue_id, 'รับเรื่องประท้วง');
        categoryLabel = `${m.full_name} (${m.match_code})`;
      }
    }

    const filedByFacultyId = user.role === 'club' ? user.faculty_id : (body.filed_by_faculty_id || user.faculty_id || null);

    db.prepare(`
      INSERT INTO protests (id, edition_id, match_id, contest_id, category_label, protest_type, severity, filed_by_faculty_id, filed_by_name, received_by, received_by_name, description, evidence_note, status, is_holding_result, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'under_review', ?, ?, ?)
    `).run(
      id, edition.id, body.match_id || null, body.contest_id || null, categoryLabel,
      String(body.protest_type || 'quota'), severity,
      filedByFacultyId,
      String(body.filed_by_name || user.full_name),
      user.id, user.full_name, description, String(body.evidence_note || ''), hold, now, now
    );

    if (hold && body.match_id) {
      db.prepare('UPDATE matches SET is_frozen = 1, freeze_reason = ?, updated_at = ? WHERE id = ?').run(
        `พักการรับรองผลตามคำร้องประท้วง ${id} (${severity === 'severe' ? 'เรื่องร้ายแรง' : 'เรื่องทั่วไป'})`, now, body.match_id
      );
    }

    if (severity === 'severe') {
      createNotification(db, {
        target_role: 'president',
        severity: 'urgent',
        title: `คำร้องประท้วงร้ายแรงรอชี้ขาด: ${categoryLabel}`,
        message: `${description.slice(0, 120)}`,
        link_module: 'matches',
        link_entity_id: id,
      });
    } else {
      createNotification(db, {
        target_role: 'sports_lead',
        severity: 'warning',
        title: `รับเรื่องประท้วงทั่วไป: ${categoryLabel}`,
        message: `${description.slice(0, 120)}`,
        link_module: 'matches',
        link_entity_id: id,
      });
    }

    logAudit(db, user, 'protest.create', 'protest', id, null, { severity, hold, match_id: body.match_id });
    broadcast('update', { scope: 'protests', id });
    return { protest: db.prepare('SELECT * FROM protests WHERE id = ?').get(id) };
  });

  // Rule on protest (T08: severe protests strictly President ONLY!)
  router.post('/api/protests/:id/rule', ({ user, params, body }) => {
    const protest = db.prepare('SELECT * FROM protests WHERE id = ?').get(params.id);
    if (!protest) {
      const err = new Error('ไม่พบคำร้องประท้วง');
      err.statusCode = 404;
      throw err;
    }
    if (protest.severity === 'severe') {
      requireRoles(user, ['president'], 'เรื่องประท้วงร้ายแรงต้องให้นายกองค์การนักศึกษาเป็นผู้พิจารณาชี้ขาดเท่านั้น');
    } else {
      requireRoles(user, ['sports_lead', 'president'], 'เฉพาะฝ่ายกีฬาหรือนายกองค์การนักศึกษาเท่านั้นที่ชี้ขาดข้อประท้วงทั่วไปได้');
    }

    const rulingNote = String(body.ruling_note || '').trim();
    if (!rulingNote) {
      const err = new Error('กรุณาระบุคำตัดสินและเหตุผล');
      err.statusCode = 400;
      throw err;
    }
    const status = body.decision === 'dismissed' ? 'dismissed' : 'resolved';
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE protests SET status = ?, is_holding_result = 0, ruling_note = ?, decided_by = ?, decided_by_name = ?, decided_at = ?, updated_at = ?
      WHERE id = ?
    `).run(status, rulingNote, user.id, user.full_name, now, now, protest.id);

    // Unfreeze match & optionally adjust match result cleanly without double-counting
    if (protest.match_id) {
      const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(protest.match_id);
      if (match) {
        db.prepare('UPDATE matches SET is_frozen = 0, freeze_reason = NULL, updated_at = ? WHERE id = ?').run(now, match.id);
        if (body.revise_winner_faculty_id) {
          const newWinner = body.revise_winner_faculty_id;
          const newLoser = newWinner === match.home_faculty_id ? match.away_faculty_id : match.home_faculty_id;
          const hScore = body.home_score !== undefined ? Number(body.home_score) : match.home_score;
          const aScore = body.away_score !== undefined ? Number(body.away_score) : match.away_score;
          const nextVer = match.result_version + 1;
          db.prepare(`
            UPDATE matches SET status = 'finished', home_score = ?, away_score = ?, winner_faculty_id = ?, loser_faculty_id = ?, result_status = 'approved', result_version = ?, approved_by = ?, approved_at = ?, updated_at = ?
            WHERE id = ?
          `).run(hScore, aScore, newWinner, newLoser, nextVer, user.id, now, now, match.id);
          advanceBracket(db, match.id);
          db.prepare("UPDATE pr_posts SET needs_update = 1, stale_reason = ? WHERE linked_match_id = ? AND status = 'published'").run(
            `คำตัดสินประท้วง ${protest.id} เปลี่ยนผลคู่ ${match.match_code} เป็นรุ่น v${nextVer}`, match.id
          );
        }
      }
    }

    if (protest.filed_by_faculty_id) {
      createNotification(db, {
        target_faculty_id: protest.filed_by_faculty_id,
        severity: 'info',
        title: `แจ้งผลการพิจารณาประท้วง (${protest.category_label})`,
        message: `คำตัดสินโดย ${user.full_name}: ${rulingNote}`,
        link_module: 'matches',
        link_entity_id: protest.id,
      });
    }
    logAudit(db, user, 'protest.rule', 'protest', protest.id, { status: protest.status }, { status, ruling_note: rulingNote }, rulingNote);
    broadcast('update', { scope: 'protests', id: protest.id });
    return {
      protest: db.prepare('SELECT * FROM protests WHERE id = ?').get(protest.id),
      standings: computeStandings(db),
    };
  });

  // ======================== STANDINGS & HYBRID JUDGING (AWARD-01, JUDGE-01 / T09) ========================
  router.get('/api/standings', () => {
    return computeStandings(db);
  });

  router.post('/api/edition/points-formula', ({ user, body }) => {
    requireRoles(user, ['sports_lead', 'director'], 'เฉพาะฝ่ายกีฬาหรืออำนวยการเท่านั้นที่ตั้งสูตรคะแนนถ้วยรวมได้');
    const enabled = body.points_formula_enabled ? 1 : 0;
    const g = Number(body.gold_points ?? 5);
    const s = Number(body.silver_points ?? 3);
    const b = Number(body.bronze_points ?? 1);
    const ver = String(body.formula_version || 'ระเบียบ-2569-ปรับปรุง');
    db.prepare('UPDATE editions SET points_formula_enabled = ?, gold_points = ?, silver_points = ?, bronze_points = ?, formula_version = ?').run(enabled, g, s, b, ver);
    logAudit(db, user, 'edition.points_formula', 'edition', 'ed-2569', null, { enabled, g, s, b, ver });
    broadcast('update', { scope: 'standings' });
    return computeStandings(db);
  });

  router.get('/api/contests', ({ user }) => {
    const isContestAdmin = ['ceremony_lead', 'director', 'president', 'sports_lead'].includes(user.role);
    const isJudge = user.role === 'judge';
    const contests = user.role === 'public'
      ? db.prepare("SELECT * FROM contests WHERE status = 'approved' ORDER BY id").all()
      : db.prepare('SELECT * FROM contests ORDER BY id').all();
    const allScores = isContestAdmin
      ? db.prepare(`
          SELECT cs.*, f.short_name AS faculty_short, f.color_name, f.color_hex
          FROM contest_scores cs
          JOIN faculties f ON f.id = cs.faculty_id
          ORDER BY cs.updated_at DESC
        `).all()
      : isJudge
        ? db.prepare(`
            SELECT cs.id, cs.contest_id, cs.judge_user_id, cs.judge_name, cs.faculty_id, cs.channel,
                   cs.scores_json, cs.total_score, cs.status, cs.updated_at,
                   f.short_name AS faculty_short, f.color_name, f.color_hex
            FROM contest_scores cs
            JOIN faculties f ON f.id = cs.faculty_id
            WHERE cs.judge_user_id = ?
            ORDER BY cs.updated_at DESC
          `).all(user.id)
        : [];

    return {
      contests: contests.map((c) => {
        const rawResult = computeContestStandings(db, c.id, isContestAdmin);
        const result = isContestAdmin ? rawResult : sanitizeContestResultForViewer(rawResult, false);
        const visibleScores = isContestAdmin || isJudge
          ? allScores.filter((s) => s.contest_id === c.id)
          : [];
        return {
          ...result,
          scores: visibleScores.map((s) => ({ ...s, criteria_scores: parseJsonSafe(s.scores_json, {}) })),
        };
      }),
    };
  });

  // JUDGE-01 / T09: Digital judge ballot OR Paper key-in with duplicate cross-channel detection!
  router.post('/api/contests/:id/scores', ({ user, params, body }) => {
    requireRoles(user, ['judge', 'ceremony_lead', 'sports_lead', 'director'], 'เฉพาะกรรมการประกวดหรือเจ้าหน้าที่ผู้คีย์ใบคะแนนเท่านั้นที่บันทึกคะแนนประกวดได้');
    const contest = db.prepare('SELECT * FROM contests WHERE id = ?').get(params.id);
    if (!contest) {
      const err = new Error('ไม่พบรายการประกวด');
      err.statusCode = 404;
      throw err;
    }
    if (contest.status === 'approved') {
      if (user.role === 'judge') {
        const err = new Error('รายการประกวดนี้รับรองผลแล้ว กรรมการไม่สามารถแก้ไขคะแนนได้');
        err.statusCode = 409;
        throw err;
      }
      if (!String(body.revision_note || '').trim()) {
        const err = new Error('รายการประกวดนี้ล็อกผลแล้ว หากต้องการแก้ไขต้องระบุเหตุผล');
        err.statusCode = 409;
        throw err;
      }
    }

    const criteria = parseJsonSafe(contest.criteria_json, []);
    const channel = user.role === 'judge' ? 'digital' : (body.channel === 'digital' ? 'digital' : 'paper');
    const judgeUserId = user.role === 'judge' ? user.id : String(body.judge_user_id || '');
    const facultyId = String(body.faculty_id || '');
    if (!judgeUserId || !facultyId) {
      const err = new Error('กรุณาเลือกกรรมการและคณะที่ถูกประเมิน');
      err.statusCode = 400;
      throw err;
    }
    const judgeUser = db.prepare('SELECT full_name FROM users WHERE id = ?').get(judgeUserId);
    const scoresObj = body.scores || {};

    // PRD: Blank scores must NOT be counted as zero!
    let hasBlank = false;
    let total = 0;
    const cleanScores = {};
    for (const cr of criteria) {
      const raw = scoresObj[cr.key];
      if (raw === '' || raw === null || raw === undefined) {
        hasBlank = true;
        cleanScores[cr.key] = null;
      } else {
        const val = Number(raw);
        if (Number.isNaN(val) || val < 0 || val > cr.max) {
          const err = new Error(`คะแนนหัวข้อ "${cr.label}" ต้องอยู่ระหว่าง 0 ถึง ${cr.max}`);
          err.statusCode = 400;
          throw err;
        }
        cleanScores[cr.key] = val;
        total += val;
      }
    }

    const submitStatus = body.submit ? 'submitted' : 'draft';
    if (submitStatus === 'submitted' && hasBlank) {
      const err = new Error('ยังมีหัวข้อคะแนนที่เว้นว่างอยู่ ระบบไม่นับช่องว่างเป็นศูนย์ กรุณากรอกให้ครบก่อนยืนยันส่ง');
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    // Check if an existing score for SAME (contest, judge, faculty) exists via ANOTHER channel (T09!)
    const existingOtherChannel = db.prepare(`
      SELECT * FROM contest_scores
      WHERE contest_id = ? AND judge_user_id = ? AND faculty_id = ? AND channel != ?
    `).get(contest.id, judgeUserId, facultyId, channel);

    const existingSameChannel = db.prepare(`
      SELECT * FROM contest_scores
      WHERE contest_id = ? AND judge_user_id = ? AND faculty_id = ? AND channel = ?
    `).get(contest.id, judgeUserId, facultyId, channel);

    let scoreId;
    let reconcileStatus = 'ok';
    let isCanonical = 1;

    if (existingOtherChannel && submitStatus === 'submitted') {
      // Cross-channel duplicate detected! Count ONCE (keep existing canonical until human reconciles!)
      reconcileStatus = 'duplicate_pending';
      isCanonical = 0;
      db.prepare("UPDATE contest_scores SET reconcile_status = 'duplicate_pending' WHERE id = ?").run(existingOtherChannel.id);
    }

    if (existingSameChannel) {
      scoreId = existingSameChannel.id;
      db.prepare(`
        UPDATE contest_scores SET scores_json = ?, total_score = ?, evidence_ref = ?, entered_by = ?, entered_by_name = ?, status = ?, reconcile_status = ?, is_canonical = ?, revision_note = ?, updated_at = ?
        WHERE id = ?
      `).run(
        JSON.stringify(cleanScores), hasBlank ? null : total, String(body.evidence_ref || existingSameChannel.evidence_ref || ''),
        user.id, user.full_name, submitStatus, reconcileStatus, isCanonical, body.revision_note || null, now, scoreId
      );
    } else {
      scoreId = `cs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`;
      db.prepare(`
        INSERT INTO contest_scores (id, contest_id, judge_user_id, judge_name, faculty_id, channel, scores_json, total_score, evidence_ref, entered_by, entered_by_name, status, reconcile_status, is_canonical, revision_note, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        scoreId, contest.id, judgeUserId, judgeUser?.full_name || judgeUserId, facultyId, channel,
        JSON.stringify(cleanScores), hasBlank ? null : total, String(body.evidence_ref || (channel === 'paper' ? 'ใบคะแนนกระดาษ' : 'ส่งผ่านระบบดิจิทัล')),
        user.id, user.full_name, submitStatus, reconcileStatus, isCanonical, body.revision_note || null, now
      );
    }

    logAudit(db, user, 'contest.score', 'contest_score', scoreId, null, { channel, total: hasBlank ? null : total, reconcile_status: reconcileStatus });
    broadcast('update', { scope: 'contests', id: contest.id });
    const isContestAdmin = ['ceremony_lead', 'director', 'president', 'sports_lead'].includes(user.role);
    const savedScore = db.prepare('SELECT * FROM contest_scores WHERE id = ?').get(scoreId);
    const standingsResult = isContestAdmin
      ? computeContestStandings(db, contest.id, true)
      : sanitizeContestResultForViewer(computeContestStandings(db, contest.id, false), false);
    return {
      score: isContestAdmin
        ? savedScore
        : {
            id: savedScore.id,
            contest_id: savedScore.contest_id,
            judge_user_id: savedScore.judge_user_id,
            judge_name: savedScore.judge_name,
            faculty_id: savedScore.faculty_id,
            channel: savedScore.channel,
            scores_json: savedScore.scores_json,
            total_score: savedScore.total_score,
            status: savedScore.status,
            updated_at: savedScore.updated_at,
          },
      duplicate_detected: reconcileStatus === 'duplicate_pending',
      standings: standingsResult,
    };
  });

  // Reconcile cross-channel duplicate score (T09!)
  router.post('/api/contests/:id/reconcile', ({ user, params, body }) => {
    requireRoles(user, ['ceremony_lead', 'director', 'sports_lead'], 'เฉพาะฝ่ายพิธีการหรืออำนวยการเท่านั้นที่ตรวจทานใบคะแนนซ้ำได้');
    const canonicalId = String(body.canonical_score_id || '');
    const target = db.prepare('SELECT * FROM contest_scores WHERE id = ? AND contest_id = ?').get(canonicalId, params.id);
    if (!target) {
      const err = new Error('ไม่พบใบคะแนนที่ต้องการเลือกเป็นฉบับจริง');
      err.statusCode = 404;
      throw err;
    }
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE contest_scores SET is_canonical = 0, reconcile_status = 'superseded', revision_note = ?, updated_at = ?
      WHERE contest_id = ? AND judge_user_id = ? AND faculty_id = ? AND id != ?
    `).run(`แทนที่ด้วยฉบับ ${target.channel} (${canonicalId})`, now, params.id, target.judge_user_id, target.faculty_id, canonicalId);

    db.prepare("UPDATE contest_scores SET is_canonical = 1, reconcile_status = 'reconciled', updated_at = ? WHERE id = ?").run(now, canonicalId);
    logAudit(db, user, 'contest.reconcile', 'contest_score', canonicalId, null, { canonical_channel: target.channel });
    broadcast('update', { scope: 'contests', id: params.id });
    return computeContestStandings(db, params.id, true);
  });

  router.post('/api/contests/:id/approve', ({ user, params }) => {
    requireRoles(user, ['ceremony_lead', 'director', 'president'], 'เฉพาะฝ่ายพิธีการ อำนวยการ หรือนายก อบ.นศ. เท่านั้นที่รับรองผลประกวดได้');
    const pendingDup = db.prepare("SELECT COUNT(*) AS cnt FROM contest_scores WHERE contest_id = ? AND reconcile_status = 'duplicate_pending'").get(params.id).cnt;
    if (pendingDup > 0) {
      const err = new Error(`ยังมีใบคะแนนซ้ำต่างช่องทางที่รอตรวจทาน ${pendingDup} รายการ กรุณาเลือกฉบับจริงก่อนรับรองผล`);
      err.statusCode = 409;
      throw err;
    }
    const now = new Date().toISOString();
    db.prepare("UPDATE contests SET status = 'approved', approved_by = ?, approved_at = ? WHERE id = ?").run(user.id, now, params.id);
    logAudit(db, user, 'contest.approve', 'contest', params.id, null, { status: 'approved' });
    broadcast('update', { scope: 'contests', id: params.id });
    return computeContestStandings(db, params.id, true);
  });
}

module.exports = { registerCompetitionRoutes };

})();modules["routes/competition"]=module.exports;}

{const module={};(function(){
'use strict';

const crypto = require('node:crypto');
const { isStaff, requireRoles, logAudit, createNotification } = require('../auth');
const { addMinutesToTime, computeStandings, computeContestStandings } = require('../services/competition');

function parseJsonSafe(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

function getBangkokTimeHHMM(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hh = parts.find((p) => p.type === 'hour')?.value || '00';
  const mm = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${hh === '24' ? '00' : hh}:${mm}`;
}

function flagStaleShowAnnouncements(db, cueIds, cueDate, reason, nowIso) {
  const now = nowIso || new Date().toISOString();
  for (const cid of cueIds) {
    db.prepare(
      "UPDATE pr_posts SET needs_update = 1, stale_reason = ?, updated_at = ? WHERE linked_cue_id = ? AND status = 'published'"
    ).run(reason, now, cid);
  }
  if (cueDate) {
    db.prepare(`
      UPDATE pr_posts
      SET needs_update = 1, stale_reason = ?, updated_at = ?
      WHERE status = 'published'
        AND post_type = 'schedule'
        AND linked_cue_id IN (SELECT id FROM show_cues WHERE cue_date = ?)
    `).run(reason, now, cueDate);
  }
}

function registerOperationsRoutes(router, { db, broadcast }) {
  // ======================== VENUES & FIELD INSPECTION HANDOFF (VEN-01, VEN-02 / T10) ========================
  router.get('/api/venues', ({ user }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่จัดการข้อมูลสนามได้');
      err.statusCode = 403;
      throw err;
    }
    const venues = db.prepare('SELECT * FROM venues ORDER BY is_online ASC, id ASC').all();
    const inspections = db.prepare('SELECT * FROM venue_inspections ORDER BY inspection_date DESC, updated_at DESC').all();
    const letters = db.prepare('SELECT * FROM venue_letters ORDER BY updated_at DESC').all();
    const today = new Date().toISOString().slice(0, 10);

    return {
      today,
      venues: venues.map((v) => {
        const vInsps = inspections
          .filter((i) => i.venue_id === v.id)
          .map((i) => ({ ...i, items: parseJsonSafe(i.items_json, []) }));
        const todayAccepted = v.is_online === 1 || vInsps.some((i) => i.inspection_date === today && i.status === 'accepted');
        return {
          ...v,
          today_accepted: todayAccepted,
          inspections: vInsps,
          letters: letters.filter((l) => l.venue_id === v.id),
        };
      }),
    };
  });

  router.post('/api/venues/:id/booking', ({ user, params, body }) => {
    requireRoles(user, ['venue_lead', 'secretary', 'director'], 'เฉพาะฝ่ายสถานที่ เลขานุการ หรืออำนวยการเท่านั้นที่อัปเดตสถานะการจองสนามได้');
    const venue = db.prepare('SELECT * FROM venues WHERE id = ?').get(params.id);
    if (!venue) {
      const err = new Error('ไม่พบสนาม');
      err.statusCode = 404;
      throw err;
    }
    const allowed = ['unasked', 'tentative_free', 'letter_drafting', 'pending_approval', 'approved', 'rejected', 'not_required'];
    const status = allowed.includes(body.booking_status) ? body.booking_status : venue.booking_status;
    const now = new Date().toISOString();
    db.prepare('UPDATE venues SET booking_status = ?, call_note = ?, approved_window = ?, updated_at = ? WHERE id = ?').run(
      status, body.call_note ?? venue.call_note, body.approved_window ?? venue.approved_window, now, venue.id
    );
    if (status === 'rejected') {
      createNotification(db, {
        target_role: 'sports_lead',
        severity: 'urgent',
        title: `สนามไม่ได้รับอนุมัติ/ถูกยกเลิก: ${venue.name}`,
        message: body.call_note || 'กรุณาตรวจสอบคู่แข่งขันและคิวที่ใช้สนามนี้ทั้งหมด',
        link_module: 'schedule',
        link_entity_id: venue.id,
      });
    }
    logAudit(db, user, 'venue.booking', 'venue', venue.id, { booking_status: venue.booking_status }, { booking_status: status });
    broadcast('update', { scope: 'venues', id: venue.id });
    return { venue: db.prepare('SELECT * FROM venues WHERE id = ?').get(venue.id) };
  });

  // VEN-02 / T10: Venue team submits checklist -> stays awaiting_acceptance until Sports reviews!
  router.post('/api/venues/:id/inspections', ({ user, params, body }) => {
    requireRoles(user, ['venue_lead', 'member', 'director'], 'เฉพาะฝ่ายสถานที่เท่านั้นที่ส่งรายการตรวจเตรียมสนามได้');
    if (user.role === 'member' && user.department_id !== 'dept-4') {
      const err = new Error('เฉพาะสมาชิกฝ่ายสถานที่เท่านั้นที่บันทึกการเตรียมสนามได้');
      err.statusCode = 403;
      throw err;
    }
    const venue = db.prepare('SELECT * FROM venues WHERE id = ?').get(params.id);
    if (!venue) {
      const err = new Error('ไม่พบสนาม');
      err.statusCode = 404;
      throw err;
    }
    const now = new Date().toISOString();
    const inspDate = String(body.inspection_date || now.slice(0, 10));
    const items = Array.isArray(body.items) && body.items.length > 0 ? body.items : [
      { key: 'surface', label: 'สภาพพื้นสนามและความปลอดภัย', venue_checked: true, sports_passed: null, note: '' },
      { key: 'equipment', label: 'อุปกรณ์มาตรฐานประจำสนามครบตามยอดส่งมอบ', venue_checked: true, sports_passed: null, note: '' },
      { key: 'station', label: 'โต๊ะกรรมการและจุดเช็กอินนักกีฬา', venue_checked: true, sports_passed: null, note: '' },
    ];
    const allVenueChecked = items.every((it) => Boolean(it.venue_checked));
    // PRD T10: Even if ALL items checked by Venue team, status is 'awaiting_acceptance' — NEVER 'accepted'!
    const status = body.submit && allVenueChecked ? 'awaiting_acceptance' : 'preparing';

    const existing = body.inspection_id
      ? db.prepare('SELECT * FROM venue_inspections WHERE id = ?').get(body.inspection_id)
      : null;

    let id;
    if (existing) {
      id = existing.id;
      db.prepare(`
        UPDATE venue_inspections SET items_json = ?, status = ?, venue_submitted_by = ?, venue_submitted_at = ?, review_note = ?, updated_at = ?
        WHERE id = ?
      `).run(JSON.stringify(items), status, status === 'awaiting_acceptance' ? user.id : existing.venue_submitted_by, status === 'awaiting_acceptance' ? now : existing.venue_submitted_at, String(body.review_note || existing.review_note || ''), now, id);
    } else {
      id = `vinsp-${Date.now().toString(36)}`;
      db.prepare(`
        INSERT INTO venue_inspections (id, venue_id, inspection_date, sport_label, items_json, status, venue_submitted_by, venue_submitted_at, review_note, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, venue.id, inspDate, String(body.sport_label || 'รอบแข่งขันประจำวัน'), JSON.stringify(items), status, status === 'awaiting_acceptance' ? user.id : null, status === 'awaiting_acceptance' ? now : null, String(body.review_note || ''), now);
    }

    db.prepare('UPDATE venues SET readiness_status = ?, updated_at = ? WHERE id = ?').run(status, now, venue.id);
    if (status === 'awaiting_acceptance') {
      createNotification(db, {
        target_role: 'sports_lead',
        severity: 'warning',
        title: `สนามพร้อมส่งตรวจรับ: ${venue.name} (${inspDate})`,
        message: 'ฝ่ายสถานที่เช็กครบแล้ว รอฝ่ายกีฬาเดินตรวจและยืนยันรับมอบพื้นที่',
        link_module: 'venues',
        link_entity_id: id,
      });
    }
    logAudit(db, user, 'venue.inspection_submit', 'venue_inspection', id, null, { status, venue_id: venue.id });
    broadcast('update', { scope: 'venues', id });
    return { inspection: db.prepare('SELECT * FROM venue_inspections WHERE id = ?').get(id) };
  });

  // VEN-02 / T10: Sports team ONLY accepts or returns field inspection!
  router.post('/api/inspections/:id/review', ({ user, params, body }) => {
    requireRoles(user, ['sports_lead', 'field_staff'], 'ผู้เตรียมสนามไม่สามารถตรวจรับแทนได้ — เฉพาะฝ่ายจัดการแข่งขันกีฬาเท่านั้นที่ตรวจรับสนามได้');
    const insp = db.prepare('SELECT * FROM venue_inspections WHERE id = ?').get(params.id);
    if (!insp) {
      const err = new Error('ไม่พบรายการตรวจรับสนาม');
      err.statusCode = 404;
      throw err;
    }
    if (user.role === 'field_staff' && user.venue_scope && insp.venue_id !== user.venue_scope) {
      const err = new Error('เจ้าหน้าที่ประจำสนามสามารถตรวจรับได้เฉพาะสนามที่รับผิดชอบเท่านั้น');
      err.statusCode = 403;
      throw err;
    }
    const decision = body.decision === 'accepted' ? 'accepted' : 'returned';
    const note = String(body.review_note || (decision === 'accepted' ? 'ฝ่ายกีฬาเดินตรวจรับครบทุกข้อ พร้อมแข่งขัน' : 'ส่งกลับแก้ไขจุดที่ยังไม่ผ่าน')).trim();
    const items = Array.isArray(body.items) ? body.items : parseJsonSafe(insp.items_json, []).map((it) => ({
      ...it,
      sports_passed: decision === 'accepted' ? true : (it.sports_passed ?? false),
    }));
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE venue_inspections SET items_json = ?, status = ?, sports_reviewed_by = ?, sports_reviewed_at = ?, review_note = ?, updated_at = ?
      WHERE id = ?
    `).run(JSON.stringify(items), decision, user.id, now, note, now, insp.id);

    db.prepare('UPDATE venues SET readiness_status = ?, accepted_date = ?, accepted_by = ?, updated_at = ? WHERE id = ?').run(
      decision, decision === 'accepted' ? insp.inspection_date : null, decision === 'accepted' ? user.id : null, now, insp.venue_id
    );

    createNotification(db, {
      target_department_id: 'dept-4',
      severity: decision === 'accepted' ? 'info' : 'warning',
      title: `ผลตรวจรับสนาม: ${decision === 'accepted' ? 'ผ่านพร้อมใช้' : 'ส่งกลับแก้ไข'}`,
      message: `${note} (ตรวจโดย ${user.full_name})`,
      link_module: 'venues',
      link_entity_id: insp.id,
    });
    logAudit(db, user, `venue.inspection_${decision}`, 'venue_inspection', insp.id, { status: insp.status }, { status: decision }, note);
    broadcast('update', { scope: 'venues', id: insp.id });
    return { inspection: db.prepare('SELECT * FROM venue_inspections WHERE id = ?').get(insp.id) };
  });

  // ======================== EQUIPMENT & PARTIAL TRANSFERS (EQ-01 / T11) ========================
  router.get('/api/equipment', ({ user }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่จัดการทะเบียนอุปกรณ์ได้');
      err.statusCode = 403;
      throw err;
    }
    const lots = db.prepare(`
      SELECT l.*, u.full_name AS custodian_name, u.phone AS custodian_phone
      FROM equipment_lots l
      LEFT JOIN users u ON u.id = l.custodian_user_id
      ORDER BY (l.total_qty - l.returned_owner_qty) DESC, l.return_due_date ASC
    `).all();
    const holdings = db.prepare('SELECT * FROM equipment_holdings ORDER BY lot_id, qty_held DESC').all();
    const transfers = db.prepare(`
      SELECT t.*, l.name AS lot_name, l.unit
      FROM equipment_transfers t
      JOIN equipment_lots l ON l.id = t.lot_id
      ORDER BY CASE WHEN t.status = 'pending' THEN 0 ELSE 1 END, t.created_at DESC
    `).all();

    return {
      lots: lots.map((l) => {
        const lotHoldings = holdings.filter((h) => h.lot_id === l.id && (h.qty_held > 0 || h.qty_discrepancy > 0));
        const unreturnedQty = Math.max(0, l.total_qty - l.returned_owner_qty);
        return {
          ...l,
          unreturned_qty: unreturnedQty,
          holdings: lotHoldings.map((h) => ({
            ...h,
            qty_available: Math.max(0, h.qty_held - h.qty_pending_out),
          })),
        };
      }),
      transfers,
    };
  });

  router.post('/api/equipment/lots', ({ user, body }) => {
    requireRoles(user, ['venue_lead', 'director', 'welfare_lead', 'av_lead', 'admin_year'], 'ไม่มีสิทธิ์ลงทะเบียนชุดอุปกรณ์');
    const name = String(body.name || '').trim();
    const totalQty = Number(body.total_qty || 0);
    if (!name || totalQty <= 0) {
      const err = new Error('กรุณาระบุชื่ออุปกรณ์และจำนวนที่มากกว่า 0');
      err.statusCode = 400;
      throw err;
    }
    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const id = `eq-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const custodianId = body.custodian_user_id || user.id;
    const custodian = db.prepare('SELECT full_name FROM users WHERE id = ?').get(custodianId);

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO equipment_lots (id, edition_id, name, category, owner_org, is_borrowed, unit, total_qty, pickup_point, return_due_date, custodian_user_id, serial_prefix, status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
      `).run(
        id, edition.id, name, String(body.category || 'อุปกรณ์ทั่วไป'), String(body.owner_org || 'องค์การนักศึกษา BSRU'),
        body.is_borrowed ? 1 : 0, String(body.unit || 'ชิ้น'), totalQty,
        String(body.pickup_point || 'คลังส่วนกลาง'), String(body.return_due_date || '2027-01-26'),
        custodianId, body.serial_prefix || null, now
      );
      db.prepare('INSERT INTO equipment_holdings (lot_id, holder_user_id, holder_name, location, qty_held, qty_pending_out, qty_discrepancy) VALUES (?, ?, ?, ?, ?, 0, 0)').run(
        id, custodianId, custodian?.full_name || user.full_name, String(body.pickup_point || 'คลังส่วนกลาง'), totalQty
      );
      logAudit(db, user, 'equipment.register', 'equipment_lot', id, null, { name, total_qty: totalQty });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    broadcast('update', { scope: 'equipment', id });
    return { lot: db.prepare('SELECT * FROM equipment_lots WHERE id = ?').get(id) };
  });

  // Initiate transfer: reserves qty_pending_out from sender's holding without changing total!
  router.post('/api/equipment/transfers', ({ user, body }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่ส่งมอบอุปกรณ์ได้');
      err.statusCode = 403;
      throw err;
    }
    const lotId = String(body.lot_id || '');
    const toUserId = String(body.to_user_id || '');
    const toLocation = String(body.to_location || '').trim();
    const sentQty = Number(body.sent_qty || 0);
    if (!lotId || !toUserId || !toLocation || sentQty <= 0) {
      const err = new Error('กรุณาระบุชุดอุปกรณ์ ผู้รับ จุดปลายทาง และจำนวนที่ส่งมอบให้ครบถ้วน');
      err.statusCode = 400;
      throw err;
    }
    if (toUserId === user.id) {
      const err = new Error('ไม่สามารถส่งมอบอุปกรณ์ให้ตนเองได้');
      err.statusCode = 400;
      throw err;
    }

    const holding = body.from_location
      ? db.prepare('SELECT * FROM equipment_holdings WHERE lot_id = ? AND holder_user_id = ? AND location = ?').get(lotId, user.id, body.from_location)
      : db.prepare('SELECT * FROM equipment_holdings WHERE lot_id = ? AND holder_user_id = ? ORDER BY (qty_held - qty_pending_out) DESC LIMIT 1').get(lotId, user.id);

    if (!holding) {
      const err = new Error('ไม่พบยอดอุปกรณ์ในความรับผิดชอบของผู้ส่ง');
      err.statusCode = 400;
      throw err;
    }
    const available = holding.qty_held - holding.qty_pending_out;
    if (sentQty > available) {
      const err = new Error(`ห้ามส่งเกินยอดที่ใช้ได้ (ถือครอง ${holding.qty_held}, กันรอรับ ${holding.qty_pending_out}, ส่งได้สูงสุด ${available})`);
      err.statusCode = 400;
      throw err;
    }

    const toUser = db.prepare('SELECT full_name FROM users WHERE id = ?').get(toUserId);
    const id = `trf-${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE equipment_holdings SET qty_pending_out = qty_pending_out + ? WHERE id = ?').run(sentQty, holding.id);
      db.prepare(`
        INSERT INTO equipment_transfers (id, lot_id, from_user_id, from_name, from_location, to_user_id, to_name, to_location, sent_qty, status, note, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
      `).run(id, lotId, user.id, user.full_name, holding.location, toUserId, toUser?.full_name || toUserId, toLocation, sentQty, String(body.note || ''), now);
      logAudit(db, user, 'equipment.transfer_send', 'equipment_transfer', id, null, { lot_id: lotId, sent_qty: sentQty, to_user_id: toUserId });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    createNotification(db, {
      target_user_id: toUserId,
      severity: 'info',
      title: `รอตรวจรับอุปกรณ์: จำนวน ${sentQty}`,
      message: `${user.full_name} ส่งของมาที่ ${toLocation} กรุณานับยอดจริงและกดยืนยันจากบัญชีของคุณ`,
      link_module: 'equipment',
      link_entity_id: id,
    });
    broadcast('update', { scope: 'equipment', id });
    return { transfer: db.prepare('SELECT * FROM equipment_transfers WHERE id = ?').get(id) };
  });

  // EQ-01 / T11: Recipient confirms (full, partial with reason, or reject) — strictly recipient ONLY & idempotent!
  router.post('/api/equipment/transfers/:id/confirm', ({ user, params, body }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่ยืนยันรับมอบอุปกรณ์ได้');
      err.statusCode = 403;
      throw err;
    }
    const trf = db.prepare('SELECT * FROM equipment_transfers WHERE id = ?').get(params.id);
    if (!trf) {
      const err = new Error('ไม่พบรายการส่งมอบอุปกรณ์');
      err.statusCode = 404;
      throw err;
    }
    if (trf.to_user_id !== user.id) {
      const err = new Error('ผู้ส่งไม่สามารถกดยืนยันรับแทนผู้รับได้ — เฉพาะผู้รับปลายทางเท่านั้นที่ต้องกดยืนยันจากบัญชีของตนเอง');
      err.statusCode = 403;
      throw err;
    }
    // PRD T11: Idempotent — confirming an already-confirmed transfer MUST NOT change balances again!
    if (trf.status !== 'pending') {
      return {
        transfer: trf,
        already_confirmed: true,
        message: 'รายการนี้ถูกยืนยันไปแล้ว ยอดคงเหลือไม่เปลี่ยนแปลงซ้ำ',
      };
    }

    const action = body.action === 'reject' ? 'reject' : 'receive';
    const receivedQty = action === 'reject' ? 0 : Number(body.received_qty ?? trf.sent_qty);
    const reason = String(body.recipient_note || '').trim();
    if (Number.isNaN(receivedQty) || receivedQty < 0 || receivedQty > trf.sent_qty) {
      const err = new Error(`จำนวนรับจริงต้องอยู่ระหว่าง 0 ถึง ${trf.sent_qty}`);
      err.statusCode = 400;
      throw err;
    }
    if (receivedQty < trf.sent_qty && !reason) {
      const err = new Error('กรุณาระบุเหตุผลเมื่อรับของไม่ครบตามจำนวนที่ส่งหรือปฏิเสธรับ');
      err.statusCode = 400;
      throw err;
    }

    const discrepancy = action === 'reject' ? 0 : trf.sent_qty - receivedQty;
    const nextStatus = action === 'reject' ? 'rejected' : (receivedQty === trf.sent_qty ? 'received' : 'partial');
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      const senderHolding = db.prepare('SELECT * FROM equipment_holdings WHERE lot_id = ? AND holder_user_id = ? AND location = ?').get(trf.lot_id, trf.from_user_id, trf.from_location);
      if (!senderHolding) throw new Error('ไม่พบยอดถือครองฝั่งผู้ส่ง');

      // Release reserved pending_out; subtract ONLY receivedQty from sender; track discrepancy on sender!
      db.prepare(`
        UPDATE equipment_holdings
        SET qty_pending_out = MAX(0, qty_pending_out - ?),
            qty_held = qty_held - ?,
            qty_discrepancy = qty_discrepancy + ?
        WHERE id = ?
      `).run(trf.sent_qty, receivedQty, discrepancy, senderHolding.id);

      if (receivedQty > 0) {
        db.prepare(`
          INSERT INTO equipment_holdings (lot_id, holder_user_id, holder_name, location, qty_held, qty_pending_out, qty_discrepancy)
          VALUES (?, ?, ?, ?, ?, 0, 0)
          ON CONFLICT(lot_id, holder_user_id, location) DO UPDATE SET qty_held = qty_held + excluded.qty_held
        `).run(trf.lot_id, trf.to_user_id, trf.to_name, trf.to_location, receivedQty);
      }

      db.prepare(`
        UPDATE equipment_transfers
        SET received_qty = ?, discrepancy_qty = ?, status = ?, recipient_note = ?, confirmed_by = ?, confirmed_at = ?
        WHERE id = ?
      `).run(receivedQty, discrepancy, nextStatus, reason, user.id, now, trf.id);

      logAudit(db, user, `equipment.transfer_${nextStatus}`, 'equipment_transfer', trf.id, { status: 'pending', sent_qty: trf.sent_qty }, { status: nextStatus, received_qty: receivedQty, discrepancy_qty: discrepancy }, reason);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    if (discrepancy > 0 || action === 'reject') {
      createNotification(db, {
        target_user_id: trf.from_user_id,
        severity: 'warning',
        title: `รับอุปกรณ์ไม่ครบ/ปฏิเสธ (${receivedQty}/${trf.sent_qty})`,
        message: `${user.full_name} แจ้งส่วนต่าง ${discrepancy} — เหตุผล: ${reason}`,
        link_module: 'equipment',
        link_entity_id: trf.id,
      });
    }
    broadcast('update', { scope: 'equipment', id: trf.id });
    return {
      transfer: db.prepare('SELECT * FROM equipment_transfers WHERE id = ?').get(trf.id),
      already_confirmed: false,
    };
  });

  // Return & Loss/Damage tracking (separates central collection vs owner return vs damaged/lost!)
  router.post('/api/equipment/lots/:id/return', ({ user, params, body }) => {
    requireRoles(user, ['venue_lead', 'director', 'welfare_lead', 'av_lead'], 'เฉพาะผู้ดูแลอุปกรณ์หรือฝ่ายสถานที่เท่านั้นที่บันทึกการรับคืนได้');
    const lot = db.prepare('SELECT * FROM equipment_lots WHERE id = ?').get(params.id);
    if (!lot) {
      const err = new Error('ไม่พบชุดอุปกรณ์');
      err.statusCode = 404;
      throw err;
    }
    const collected = body.collected_central_qty !== undefined ? Number(body.collected_central_qty) : lot.collected_central_qty;
    const returnedOwner = body.returned_owner_qty !== undefined ? Number(body.returned_owner_qty) : lot.returned_owner_qty;
    const damagedLost = body.damaged_lost_qty !== undefined ? Number(body.damaged_lost_qty) : lot.damaged_lost_qty;
    if (returnedOwner > lot.total_qty || collected > lot.total_qty || damagedLost < 0 || returnedOwner < 0) {
      const err = new Error('ยอดรับคืนหรือสูญหายไม่ถูกต้อง');
      err.statusCode = 400;
      throw err;
    }
    // PRD: Damaged/lost items are tracked separately and NEVER automatically count as returned_owner!
    if (returnedOwner + damagedLost > lot.total_qty) {
      const err = new Error('ผลรวมของที่คืนเจ้าของแล้วกับของชำรุด/สูญหายต้องไม่เกินยอดทั้งหมด');
      err.statusCode = 400;
      throw err;
    }
    const status = returnedOwner === lot.total_qty ? 'closed' : 'active';
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE equipment_lots SET collected_central_qty = ?, returned_owner_qty = ?, damaged_lost_qty = ?, return_evidence = ?, status = ?, updated_at = ?
      WHERE id = ?
    `).run(collected, returnedOwner, damagedLost, String(body.return_evidence || lot.return_evidence || ''), status, now, lot.id);
    logAudit(db, user, 'equipment.return_update', 'equipment_lot', lot.id, { returned_owner_qty: lot.returned_owner_qty, damaged_lost_qty: lot.damaged_lost_qty }, { collected_central_qty: collected, returned_owner_qty: returnedOwner, damaged_lost_qty: damagedLost });
    broadcast('update', { scope: 'equipment', id: lot.id });
    return { lot: db.prepare('SELECT * FROM equipment_lots WHERE id = ?').get(lot.id) };
  });

  // ======================== SHOW CUES, MC SCRIPTS, AWARDS & AV (TEAMS 5 & 9 / T12) ========================
  router.get('/api/show', ({ user }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่เข้าถึงคิวควบคุมวันงานได้');
      err.statusCode = 403;
      throw err;
    }
    const cues = db.prepare(`
      SELECT sc.*, d.short_name AS owner_dept_short, v.name AS venue_name
      FROM show_cues sc
      LEFT JOIN departments d ON d.id = sc.owner_department_id
      LEFT JOIN venues v ON v.id = sc.venue_id
      ORDER BY sc.order_no ASC
    `).all();
    const responses = db.prepare('SELECT * FROM cue_responses ORDER BY updated_at DESC').all();
    const scripts = db.prepare('SELECT * FROM mc_scripts').all();
    const avCues = db.prepare(`
      SELECT av.*, doc.title AS doc_title, doc.access_status AS doc_access_status, doc.drive_url AS doc_drive_url
      FROM av_cues av
      LEFT JOIN documents doc ON doc.id = av.document_id
    `).all();
    const awards = db.prepare('SELECT * FROM award_lineups ORDER BY order_no ASC').all();
    const venues = db.prepare('SELECT id, name FROM venues ORDER BY is_online ASC, id ASC').all();
    const depts = db.prepare('SELECT id, short_name FROM departments').all();
    const deptMap = new Map(depts.map((d) => [d.id, d.short_name]));
    const scriptMap = new Map(scripts.map((s) => [s.activity_id, s]));
    const avMap = new Map(avCues.map((a) => [a.activity_id, a]));

    // Check if any award has a frozen match or unapproved contest
    const frozenCategories = new Set(db.prepare('SELECT DISTINCT category_id FROM matches WHERE is_frozen = 1').all().map((r) => r.category_id));

    return {
      venues,
      cues: cues.map((c) => {
        const reqDepts = parseJsonSafe(c.required_departments_json, []);
        const currentResponses = responses.filter((r) => r.cue_id === c.id && r.cue_version === c.version);
        const pastResponses = responses.filter((r) => r.cue_id === c.id && r.cue_version < c.version);
        const respByDept = new Map(currentResponses.map((r) => [r.department_id, r]));
        const matrix = reqDepts.map((depId) => {
          const r = respByDept.get(depId);
          return {
            department_id: depId,
            department_short: deptMap.get(depId) || depId,
            acknowledged: Boolean(r?.acknowledged),
            ack_by_name: r?.ack_by_name || null,
            ack_at: r?.ack_at || null,
            readiness: r?.readiness || 'pending',
            issue_reason: r?.issue_reason || '',
            channel: r?.channel || 'web',
            reported_by_name: r?.reported_by_name || null,
            recorded_by_name: r?.recorded_by_name || null,
          };
        });
        return {
          ...c,
          required_departments: reqDepts,
          response_matrix: matrix,
          not_acked_count: matrix.filter((m) => !m.acknowledged).length,
          not_ready_count: matrix.filter((m) => m.readiness !== 'ready').length,
          history_responses: pastResponses,
          mc_script: scriptMap.get(c.activity_id) || null,
          av_cue: avMap.get(c.activity_id) || null,
        };
      }),
      awards: awards.map((a) => ({
        ...a,
        is_held: Boolean(a.category_id && frozenCategories.has(a.category_id)),
      })),
    };
  });

  // Create new show cue with matching editable MC script & AV cue rows (bound via activity_id)
  router.post('/api/show/cues', ({ user, body }) => {
    requireRoles(user, ['ceremony_lead', 'director'], 'เฉพาะฝ่ายพิธีการหรือฝ่ายอำนวยการเท่านั้นที่เพิ่มคิววันงานได้');
    const title = String(body.title || '').trim();
    if (!title || title.length > 200) {
      const err = new Error('กรุณาระบุชื่อคิววันงาน (ไม่เกิน 200 ตัวอักษร)');
      err.statusCode = 400;
      throw err;
    }

    const ownerDeptId = String(body.owner_department_id || '').trim();
    const validDepts = new Set(db.prepare('SELECT id FROM departments').all().map((d) => d.id));
    if (!ownerDeptId || !validDepts.has(ownerDeptId)) {
      const err = new Error('กรุณาเลือกฝ่ายผู้รับผิดชอบหลักให้ถูกต้อง');
      err.statusCode = 400;
      throw err;
    }

    const rawReqDepts = Array.isArray(body.required_departments) ? body.required_departments : [];
    const reqDepts = [];
    for (const rawId of rawReqDepts) {
      const depId = String(rawId || '').trim();
      if (!validDepts.has(depId)) {
        const err = new Error(`ไม่พบรหัสฝ่ายที่เกี่ยวข้อง: ${depId}`);
        err.statusCode = 400;
        throw err;
      }
      if (!reqDepts.includes(depId)) reqDepts.push(depId);
    }
    if (reqDepts.length === 0) {
      const err = new Error('กรุณาเลือกฝ่ายที่เกี่ยวข้องอย่างน้อย 1 ฝ่าย');
      err.statusCode = 400;
      throw err;
    }

    const edition = db.prepare('SELECT id, final_day FROM editions LIMIT 1').get();
    const cueDate = String(body.cue_date || edition?.final_day || '2027-01-24').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cueDate)) {
      const err = new Error('รูปแบบวันที่คิวต้องเป็น YYYY-MM-DD');
      err.statusCode = 400;
      throw err;
    }

    const originalTime = String(body.original_time || body.time || '').trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(originalTime)) {
      const err = new Error('กรุณาระบุเวลาเริ่มคิวในรูปแบบ 24 ชั่วโมง (เช่น 16:30)');
      err.statusCode = 400;
      throw err;
    }

    const durationMin = body.duration_min === undefined || body.duration_min === '' ? 30 : Number(body.duration_min);
    if (!Number.isInteger(durationMin) || durationMin < 1 || durationMin > 600) {
      const err = new Error('ระยะเวลาคิวต้องเป็นจำนวนเต็มระหว่าง 1 ถึง 600 นาที');
      err.statusCode = 400;
      throw err;
    }

    let venueId = body.venue_id ? String(body.venue_id).trim() : null;
    if (venueId) {
      const venueExists = db.prepare('SELECT id FROM venues WHERE id = ?').get(venueId);
      if (!venueExists) {
        const err = new Error('ไม่พบสถานที่ที่เลือก');
        err.statusCode = 400;
        throw err;
      }
    } else {
      venueId = null;
    }

    const mcIn = body.mc_script && typeof body.mc_script === 'object' ? body.mc_script : body;
    const avIn = body.av_cue && typeof body.av_cue === 'object' ? body.av_cue : body;

    let documentId = avIn.document_id ? String(avIn.document_id).trim() : null;
    if (documentId) {
      const docExists = db.prepare('SELECT id FROM documents WHERE id = ?').get(documentId);
      if (!docExists) {
        const err = new Error('ไม่พบเอกสารสื่อที่อ้างอิง');
        err.statusCode = 400;
        throw err;
      }
    } else {
      documentId = null;
    }

    const spokenText = String(mcIn.spoken_text || '').trim() || `กำลังเตรียมบทอ่านพิธีกรสำหรับกิจกรรม "${title}"`;
    const backstageCue = String(mcIn.backstage_cue || '').trim() || 'รอสัญญาณจากผู้ควบคุมคิวก่อนเริ่มกิจกรรม';
    const vipPronunciation = String(mcIn.vip_pronunciation || '').trim();
    const scriptStage = mcIn.script_stage === 'live' ? 'live' : 'rehearsal';
    const controllerNote = String(mcIn.controller_note || '').trim();

    const mediaTitle = String(avIn.media_title || '').trim() || `สื่อเสียง/ภาพสำหรับ ${title}`;
    const fileVersion = String(avIn.file_version || '').trim() || 'v1';
    const operatorName = String(avIn.operator_name || '').trim() || 'ฝ่ายโสตทัศนูปกรณ์';
    const startTrigger = String(avIn.start_trigger || '').trim() || 'เปิดเมื่อผู้ควบคุมคิวให้สัญญาณ';
    const stopTrigger = String(avIn.stop_trigger || '').trim() || 'หยุดเมื่อจบกิจกรรม';
    const backupPlan = String(avIn.backup_plan || '').trim() || 'ใช้ไฟล์สำรอง Offline ประจำเครื่องคุมเสียง';
    const dependencyNote = String(body.dependency_note || '').trim();

    const suffix = `${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
    const cueId = `cue-${suffix}`;
    const activityId = `act-${suffix}`;
    const scriptId = `mcs-${suffix}`;
    const avId = `av-${suffix}`;
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      const nextOrder = (db.prepare('SELECT COALESCE(MAX(order_no), 0) AS max_order FROM show_cues').get()?.max_order || 0) + 1;

      db.prepare(`
        INSERT INTO show_cues (
          id, edition_id, activity_id, order_no, title, cue_date, original_time, estimated_time, duration_min,
          actual_start, actual_end, owner_department_id, required_departments_json, venue_id, linked_match_id,
          dependency_note, status, version, last_change_reason, last_announced_by, radio_text, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, NULL, ?, 'upcoming', 1, ?, ?, '', ?)
      `).run(
        cueId, edition.id, activityId, nextOrder, title, cueDate, originalTime, originalTime, durationMin,
        ownerDeptId, JSON.stringify(reqDepts), venueId, dependencyNote,
        'เพิ่มคิวใหม่ในกำหนดการ', user.full_name, now
      );

      db.prepare(`
        INSERT INTO mc_scripts (id, activity_id, spoken_text, backstage_cue, vip_pronunciation, script_stage, controller_note, version, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(scriptId, activityId, spokenText, backstageCue, vipPronunciation, scriptStage, controllerNote, now);

      db.prepare(`
        INSERT INTO av_cues (id, activity_id, media_title, document_id, file_version, operator_name, start_trigger, stop_trigger, mic_tested, screen_tested, backup_plan, using_backup, status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, 'pending', ?)
      `).run(avId, activityId, mediaTitle, documentId, fileVersion, operatorName, startTrigger, stopTrigger, backupPlan, now);

      flagStaleShowAnnouncements(db, [], cueDate, `เพิ่มคิวใหม่ "${title}" เวลา ${originalTime} น.`, now);

      for (const depId of reqDepts) {
        createNotification(db, {
          target_department_id: depId,
          severity: 'info',
          title: `เพิ่มคิววันงานใหม่ (#${nextOrder}): ${title}`,
          message: `กำหนดเวลา ${originalTime} น. (${durationMin} นาที) กรุณากดรับทราบและยืนยันความพร้อม`,
          link_module: 'show',
          link_entity_id: cueId,
        });
      }

      logAudit(db, user, 'show.cue_create', 'show_cue', cueId, null, {
        title,
        activity_id: activityId,
        order_no: nextOrder,
        cue_date: cueDate,
        original_time: originalTime,
        duration_min: durationMin,
        owner_department_id: ownerDeptId,
        required_departments: reqDepts,
      });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    broadcast('update', { scope: 'show', id: cueId });
    const createdCue = db.prepare(`
      SELECT sc.*, d.short_name AS owner_dept_short, v.name AS venue_name
      FROM show_cues sc
      LEFT JOIN departments d ON d.id = sc.owner_department_id
      LEFT JOIN venues v ON v.id = sc.venue_id
      WHERE sc.id = ?
    `).get(cueId);
    const createdScript = db.prepare('SELECT * FROM mc_scripts WHERE activity_id = ?').get(activityId);
    const createdAv = db.prepare('SELECT * FROM av_cues WHERE activity_id = ?').get(activityId);
    return {
      cue: {
        ...createdCue,
        required_departments: reqDepts,
        mc_script: createdScript,
        av_cue: createdAv,
      },
      mc_script: createdScript,
      av_cue: createdAv,
    };
  });

  // SHOW-02 / T12: Shift cue time (with cascade option + optimistic version check + re-request ACK/readiness!)
  router.post('/api/show/cues/:id/shift', ({ user, params, body }) => {
    requireRoles(user, ['ceremony_lead', 'director', 'president'], 'เฉพาะฝ่ายพิธีการและฝ่ายอำนวยการที่ร่วมคุมคิวเท่านั้นที่ประกาศเลื่อนคิวได้');
    const cue = db.prepare('SELECT * FROM show_cues WHERE id = ?').get(params.id);
    if (!cue) {
      const err = new Error('ไม่พบคิววันงาน');
      err.statusCode = 404;
      throw err;
    }
    if (body.expected_version !== undefined && Number(body.expected_version) !== cue.version) {
      const err = new Error(`คิวนี้ถูกปรับเป็นรุ่น v${cue.version} แล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึก (ป้องกันการเขียนทับกันเงียบ ๆ)`);
      err.statusCode = 409;
      throw err;
    }
    const deltaMin = Number(body.delta_minutes || 0);
    const reason = String(body.reason || '').trim();
    if (!reason) {
      const err = new Error('กรุณาระบุเหตุผลการปรับเวลาคิว');
      err.statusCode = 400;
      throw err;
    }
    const cascade = Boolean(body.cascade);
    const affected = cascade
      ? db.prepare('SELECT * FROM show_cues WHERE order_no >= ? ORDER BY order_no ASC').all(cue.order_no)
      : [cue];
    const now = new Date().toISOString();
    const lines = [];

    db.exec('BEGIN');
    try {
      for (const item of affected) {
        const oldTime = item.estimated_time;
        const newTime = body.new_time && item.id === cue.id ? String(body.new_time) : addMinutesToTime(oldTime, deltaMin);
        const nextVer = item.version + 1;
        const radioLine = `[คิว v${nextVer}] ${item.title}: เลื่อนจาก ${oldTime} น. → ${newTime} น. (${reason}) — กรุณากดรับทราบและแจ้งความพร้อมใหม่`;
        lines.push(radioLine);

        db.prepare(`
          UPDATE show_cues SET estimated_time = ?, version = ?, last_change_reason = ?, last_announced_by = ?, radio_text = ?, updated_at = ?
          WHERE id = ?
        `).run(newTime, nextVer, reason, user.full_name, radioLine, now, item.id);

        // Flag stale PR posts referencing this cue or the day's schedule
        flagStaleShowAnnouncements(
          db,
          [item.id],
          item.cue_date,
          `คิว "${item.title}" เปลี่ยนเวลาเป็น ${newTime} น. (v${nextVer})`,
          now
        );

        // Notify required departments to re-ACK & re-confirm readiness for new version!
        const reqDepts = parseJsonSafe(item.required_departments_json, []);
        for (const depId of reqDepts) {
          createNotification(db, {
            target_department_id: depId,
            severity: 'warning',
            title: `คิวเปลี่ยนเวลา (v${nextVer}): ${item.title}`,
            message: `${oldTime} น. → ${newTime} น. (${reason}) กรุณากดรับทราบและยืนยันความพร้อมฉบับใหม่`,
            link_module: 'show',
            link_entity_id: item.id,
          });
        }
      }
      logAudit(db, user, 'show.shift', 'show_cue', cue.id, { estimated_time: cue.estimated_time, version: cue.version }, { delta_minutes: deltaMin, cascade, affected_count: affected.length }, reason);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    broadcast('update', { scope: 'show', id: cue.id });
    return {
      affected_count: affected.length,
      broadcast_text: `แจ้งปรับคิววันงานชงโคเกมส์ (ประกาศโดย ${user.full_name})\nเหตุผล: ${reason}\n` + lines.join('\n'),
    };
  });

  // Reorder cues — MC Scripts & AV Cues follow activity_id automatically (T12!)
  router.post('/api/show/cues/reorder', ({ user, body }) => {
    requireRoles(user, ['ceremony_lead', 'director'], 'เฉพาะฝ่ายพิธีการและอำนวยการเท่านั้นที่จัดลำดับคิวได้');
    const orderedIds = Array.isArray(body.cue_ids) ? body.cue_ids.map((id) => String(id || '').trim()).filter(Boolean) : [];
    if (orderedIds.length < 2) {
      const err = new Error('กรุณาระบุลำดับคิวอย่างน้อย 2 รายการ');
      err.statusCode = 400;
      throw err;
    }

    const existingCues = db.prepare('SELECT * FROM show_cues ORDER BY order_no ASC').all();
    const cueById = new Map(existingCues.map((c) => [c.id, c]));
    const uniqueIds = new Set(orderedIds);
    if (uniqueIds.size !== orderedIds.length || orderedIds.length !== existingCues.length || orderedIds.some((id) => !cueById.has(id))) {
      const err = new Error('รายการลำดับคิวไม่ครบถ้วนหรือมีรายการซ้ำ กรุณาโหลดข้อมูลล่าสุดแล้วลองใหม่');
      err.statusCode = 400;
      throw err;
    }

    if (body.expected_versions && typeof body.expected_versions === 'object') {
      for (const c of existingCues) {
        if (body.expected_versions[c.id] !== undefined && Number(body.expected_versions[c.id]) !== c.version) {
          const err = new Error(`คิว "${c.title}" ถูกปรับเป็นรุ่น v${c.version} แล้ว กรุณาโหลดข้อมูลล่าสุดก่อนจัดลำดับใหม่`);
          err.statusCode = 409;
          throw err;
        }
      }
    }

    const customReason = String(body.reason || '').trim();
    const now = new Date().toISOString();
    const movedCues = [];
    const lines = [];
    const affectedDates = new Set();

    db.exec('BEGIN');
    try {
      orderedIds.forEach((cid, idx) => {
        const nextOrder = idx + 1;
        const cue = cueById.get(cid);
        if (cue.order_no !== nextOrder) {
          const nextVer = cue.version + 1;
          const changeReason = customReason || `ปรับลำดับคิวจาก #${cue.order_no} → #${nextOrder}`;
          const radioLine = `[คิว v${nextVer}] ${cue.title}: เปลี่ยนเป็นคิว #${nextOrder} (${cue.estimated_time} น.) — ${changeReason} (สคริปต์และไฟล์โสตฯ ย้ายตามกิจกรรมแล้ว กรุณากดรับทราบใหม่)`;
          db.prepare(`
            UPDATE show_cues
            SET order_no = ?, version = ?, last_change_reason = ?, last_announced_by = ?, radio_text = ?, updated_at = ?
            WHERE id = ?
          `).run(nextOrder, nextVer, changeReason, user.full_name, radioLine, now, cid);
          movedCues.push({ id: cid, title: cue.title, from: cue.order_no, to: nextOrder, version: nextVer });
          lines.push(radioLine);
          if (cue.cue_date) affectedDates.add(cue.cue_date);

          const reqDepts = parseJsonSafe(cue.required_departments_json, []);
          for (const depId of reqDepts) {
            createNotification(db, {
              target_department_id: depId,
              severity: 'warning',
              title: `เปลี่ยนลำดับคิว (v${nextVer}): ${cue.title}`,
              message: `เปลี่ยนจากคิว #${cue.order_no} เป็นคิว #${nextOrder} (${changeReason}) กรุณากดรับทราบและยืนยันความพร้อมฉบับใหม่`,
              link_module: 'show',
              link_entity_id: cid,
            });
          }
        }
      });

      if (movedCues.length > 0) {
        const summaryReason = customReason || `ปรับลำดับคิววันงาน (${movedCues.map((m) => `${m.title} #${m.from}→#${m.to}`).join(', ')})`;
        const movedIds = movedCues.map((m) => m.id);
        for (const d of affectedDates) {
          flagStaleShowAnnouncements(db, movedIds, d, summaryReason, now);
        }
        if (affectedDates.size === 0) {
          flagStaleShowAnnouncements(db, movedIds, null, summaryReason, now);
        }
        logAudit(
          db,
          user,
          'show.reorder',
          'show_cue',
          movedCues[0].id,
          { ordered_ids: existingCues.map((c) => c.id) },
          { ordered_ids: orderedIds, moved: movedCues },
          customReason
        );
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    if (movedCues.length > 0) {
      broadcast('update', { scope: 'show' });
    }
    return {
      ok: true,
      ordered_ids: orderedIds,
      changed_count: movedCues.length,
      broadcast_text: movedCues.length > 0
        ? `แจ้งปรับลำดับคิววันงานชงโคเกมส์ (ประกาศโดย ${user.full_name})\n` + lines.join('\n')
        : '',
    };
  });

  // Separate ACK vs Readiness response (+ radio logging with caller & recorder!)
  router.post('/api/show/cues/:id/respond', ({ user, params, body }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่ตอบรับคิวได้');
      err.statusCode = 403;
      throw err;
    }
    const cue = db.prepare('SELECT * FROM show_cues WHERE id = ?').get(params.id);
    if (!cue) {
      const err = new Error('ไม่พบคิววันงาน');
      err.statusCode = 404;
      throw err;
    }
    if (body.expected_version !== undefined && Number(body.expected_version) !== cue.version) {
      const err = new Error(`คิวนี้ถูกปรับเป็นรุ่น v${cue.version} แล้ว กรุณาโหลดข้อมูลล่าสุดก่อนกดรับทราบหรือยืนยันความพร้อม`);
      err.statusCode = 409;
      throw err;
    }

    const isRadioLog = body.channel === 'radio' && ['ceremony_lead', 'director', 'president'].includes(user.role);
    const deptId = isRadioLog && body.department_id ? body.department_id : user.department_id;
    if (!deptId) {
      const err = new Error('ไม่พบฝ่ายที่ต้องการตอบรับคิว');
      err.statusCode = 400;
      throw err;
    }

    const existing = db.prepare('SELECT * FROM cue_responses WHERE cue_id = ? AND cue_version = ? AND department_id = ?').get(cue.id, cue.version, deptId);
    const ack = body.acknowledged !== undefined ? (body.acknowledged ? 1 : 0) : (existing?.acknowledged || 0);
    const readiness = ['pending', 'preparing', 'ready', 'issue'].includes(body.readiness) ? body.readiness : (existing?.readiness || 'pending');
    const issueReason = String(body.issue_reason ?? existing?.issue_reason ?? '').trim();
    if (readiness === 'issue' && !issueReason) {
      const err = new Error('กรุณาระบุสาเหตุเมื่อเลือกสถานะ "ติดปัญหา"');
      err.statusCode = 400;
      throw err;
    }
    // PRD: ACK != Ready — allow ACK alone (readiness stays pending), or Readiness (implies ACK)
    const finalAck = readiness !== 'pending' ? 1 : ack;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO cue_responses (cue_id, cue_version, department_id, acknowledged, ack_at, ack_by_name, readiness, issue_reason, channel, reported_by_name, recorded_by_name, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(cue_id, cue_version, department_id) DO UPDATE SET
        acknowledged = excluded.acknowledged,
        ack_at = COALESCE(cue_responses.ack_at, excluded.ack_at),
        ack_by_name = COALESCE(cue_responses.ack_by_name, excluded.ack_by_name),
        readiness = excluded.readiness,
        issue_reason = excluded.issue_reason,
        channel = excluded.channel,
        reported_by_name = excluded.reported_by_name,
        recorded_by_name = excluded.recorded_by_name,
        updated_at = excluded.updated_at
    `).run(
      cue.id, cue.version, deptId, finalAck, finalAck ? now : null, finalAck ? (body.reported_by_name || user.full_name) : null,
      readiness, issueReason, isRadioLog ? 'radio' : 'web',
      String(body.reported_by_name || user.full_name), user.full_name, now
    );

    logAudit(db, user, 'show.respond', 'show_cue', cue.id, null, { version: cue.version, deptId, acknowledged: finalAck, readiness, channel: isRadioLog ? 'radio' : 'web' }, issueReason);
    broadcast('update', { scope: 'show', id: cue.id });
    return { ok: true, cue_version: cue.version, acknowledged: Boolean(finalAck), readiness };
  });

  router.post('/api/show/cues/:id/status', ({ user, params, body }) => {
    requireRoles(user, ['ceremony_lead', 'director'], 'เฉพาะฝ่ายพิธีการหรืออำนวยการเท่านั้นที่เปลี่ยนสถานะคิวได้');
    const cue = db.prepare('SELECT * FROM show_cues WHERE id = ?').get(params.id);
    if (!cue) {
      const err = new Error('ไม่พบคิว');
      err.statusCode = 404;
      throw err;
    }
    if (!['upcoming', 'live', 'done'].includes(body.status)) {
      const err = new Error('สถานะคิวไม่ถูกต้อง');
      err.statusCode = 400;
      throw err;
    }
    if (body.expected_version !== undefined && Number(body.expected_version) !== cue.version) {
      const err = new Error(`คิวนี้ถูกปรับเป็นรุ่น v${cue.version} แล้ว กรุณาโหลดข้อมูลล่าสุดก่อนเปลี่ยนสถานะ`);
      err.statusCode = 409;
      throw err;
    }

    const status = body.status;
    const nowTime = getBangkokTimeHHMM();
    const nowIso = new Date().toISOString();
    let endedCue = null;

    db.exec('BEGIN');
    try {
      if (status === 'live') {
        const otherLive = db.prepare("SELECT * FROM show_cues WHERE status = 'live' AND id != ?").get(cue.id);
        if (otherLive) {
          if (!body.end_active_cue) {
            const err = new Error(`มีคิวกำลังดำเนินการอยู่แล้ว (คิว #${otherLive.order_no} ${otherLive.title}) กรุณาจบคิวเดิมก่อนเริ่มคิวใหม่`);
            err.statusCode = 409;
            err.details = {
              active_live_cue: {
                id: otherLive.id,
                order_no: otherLive.order_no,
                title: otherLive.title,
                version: otherLive.version,
              },
            };
            throw err;
          }
          const otherActualEnd = otherLive.actual_end || nowTime;
          db.prepare("UPDATE show_cues SET status = 'done', actual_end = ?, updated_at = ? WHERE id = ?").run(
            otherActualEnd, nowIso, otherLive.id
          );
          logAudit(
            db,
            user,
            'show.status',
            'show_cue',
            otherLive.id,
            { status: otherLive.status, actual_end: otherLive.actual_end },
            { status: 'done', actual_end: otherActualEnd },
            `จบคิวอัตโนมัติเมื่อเริ่มคิว #${cue.order_no} ${cue.title}`
          );
          endedCue = db.prepare('SELECT * FROM show_cues WHERE id = ?').get(otherLive.id);
        }
      }

      const actualStart = status === 'live' ? (cue.actual_start || nowTime) : cue.actual_start;
      const actualEnd = status === 'done'
        ? (cue.actual_end || nowTime)
        : (status === 'live' ? null : cue.actual_end);

      db.prepare('UPDATE show_cues SET status = ?, actual_start = ?, actual_end = ?, updated_at = ? WHERE id = ?').run(
        status, actualStart, actualEnd, nowIso, cue.id
      );

      logAudit(
        db,
        user,
        'show.status',
        'show_cue',
        cue.id,
        { status: cue.status, actual_start: cue.actual_start, actual_end: cue.actual_end },
        { status, actual_start: actualStart, actual_end: actualEnd },
        String(body.reason || '')
      );
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    broadcast('update', { scope: 'show', id: cue.id });
    return {
      cue: db.prepare('SELECT * FROM show_cues WHERE id = ?').get(cue.id),
      ended_cue: endedCue,
      recorded_time_bkk: nowTime,
    };
  });

  router.post('/api/show/scripts/:activityId', ({ user, params, body }) => {
    requireRoles(user, ['ceremony_lead', 'director'], 'เฉพาะฝ่ายพิธีการหรืออำนวยการเท่านั้นที่แก้สคริปต์พิธีกรได้');
    const existing = db.prepare('SELECT * FROM mc_scripts WHERE activity_id = ?').get(params.activityId);
    const now = new Date().toISOString();
    if (!existing) {
      const err = new Error('ไม่พบสคริปต์ของกิจกรรมนี้');
      err.statusCode = 404;
      throw err;
    }
    db.prepare(`
      UPDATE mc_scripts SET spoken_text = ?, backstage_cue = ?, vip_pronunciation = ?, script_stage = ?, controller_note = ?, version = version + 1, updated_at = ?
      WHERE activity_id = ?
    `).run(
      body.spoken_text ?? existing.spoken_text,
      body.backstage_cue ?? existing.backstage_cue,
      body.vip_pronunciation ?? existing.vip_pronunciation,
      body.script_stage ?? existing.script_stage,
      body.controller_note ?? existing.controller_note,
      now,
      params.activityId
    );
    broadcast('update', { scope: 'show', activityId: params.activityId });
    return { script: db.prepare('SELECT * FROM mc_scripts WHERE activity_id = ?').get(params.activityId) };
  });

  router.post('/api/show/awards/:id/status', ({ user, params, body }) => {
    requireRoles(user, ['ceremony_lead', 'welfare_lead', 'director', 'sports_lead'], 'ไม่มีสิทธิ์อัปเดตสถานะผู้รับรางวัล');
    const awd = db.prepare('SELECT * FROM award_lineups WHERE id = ?').get(params.id);
    if (!awd) {
      const err = new Error('ไม่พบลำดับรับรางวัล');
      err.statusCode = 404;
      throw err;
    }
    const arrivedStatus = body.arrived_status === 'arrived' ? 'arrived' : 'waiting';
    db.prepare('UPDATE award_lineups SET arrived_status = ?, updated_at = ? WHERE id = ?').run(arrivedStatus, new Date().toISOString(), awd.id);
    broadcast('update', { scope: 'show', awardId: awd.id });
    return { award: db.prepare('SELECT * FROM award_lineups WHERE id = ?').get(awd.id) };
  });

  router.post('/api/show/av/:activityId', ({ user, params, body }) => {
    requireRoles(user, ['av_lead', 'director', 'ceremony_lead'], 'เฉพาะฝ่ายโสตทัศนูปกรณ์หรือผู้ควบคุมคิวเท่านั้นที่อัปเดตคิวเสียงและภาพได้');
    const existing = db.prepare('SELECT * FROM av_cues WHERE activity_id = ?').get(params.activityId);
    if (!existing) {
      const err = new Error('ไม่พบคิว AV ของกิจกรรมนี้');
      err.statusCode = 404;
      throw err;
    }
    const now = new Date().toISOString();
    const nextMediaTitle = body.media_title !== undefined ? (String(body.media_title).trim() || existing.media_title) : existing.media_title;
    const nextFileVersion = body.file_version !== undefined ? (String(body.file_version).trim() || existing.file_version) : existing.file_version;
    const nextOperatorName = body.operator_name !== undefined ? (String(body.operator_name).trim() || existing.operator_name) : existing.operator_name;
    const nextStartTrigger = body.start_trigger !== undefined ? (String(body.start_trigger).trim() || existing.start_trigger) : existing.start_trigger;
    const nextStopTrigger = body.stop_trigger !== undefined ? (String(body.stop_trigger).trim() || existing.stop_trigger) : existing.stop_trigger;
    const nextBackupPlan = body.backup_plan !== undefined ? (String(body.backup_plan).trim() || existing.backup_plan) : existing.backup_plan;
    db.prepare(`
      UPDATE av_cues
      SET media_title = ?, file_version = ?, operator_name = ?, start_trigger = ?, stop_trigger = ?,
          mic_tested = ?, screen_tested = ?, using_backup = ?, backup_plan = ?, status = ?, updated_at = ?
      WHERE activity_id = ?
    `).run(
      nextMediaTitle,
      nextFileVersion,
      nextOperatorName,
      nextStartTrigger,
      nextStopTrigger,
      body.mic_tested !== undefined ? (body.mic_tested ? 1 : 0) : existing.mic_tested,
      body.screen_tested !== undefined ? (body.screen_tested ? 1 : 0) : existing.screen_tested,
      body.using_backup !== undefined ? (body.using_backup ? 1 : 0) : existing.using_backup,
      nextBackupPlan,
      body.status ?? existing.status,
      now,
      params.activityId
    );
    logAudit(db, user, 'show.av_update', 'av_cue', existing.id, null, { activity_id: params.activityId, media_title: nextMediaTitle, using_backup: body.using_backup });
    broadcast('update', { scope: 'show', activityId: params.activityId });
    return { av_cue: db.prepare('SELECT * FROM av_cues WHERE activity_id = ?').get(params.activityId) };
  });

  // ======================== WELFARE (TEAM 8 — WEL-01) ========================
  router.get('/api/welfare', ({ user }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงาน 9 ฝ่ายเท่านั้นที่จัดการจุดบริการสวัสดิการได้');
      err.statusCode = 403;
      throw err;
    }
    const items = db.prepare('SELECT * FROM welfare_items ORDER BY is_consumable DESC, id ASC').all();
    return {
      items: items.map((it) => {
        const pendingDispatch = Math.max(0, it.requested_qty - it.dispatched_qty);
        const transitDiscrepancy = Math.max(0, it.dispatched_qty - it.received_qty);
        const pointShortage = Math.max(0, it.requested_qty - it.received_qty);
        return {
          ...it,
          pending_dispatch: pendingDispatch,
          transit_discrepancy: transitDiscrepancy,
          point_shortage: pointShortage,
        };
      }),
    };
  });

  router.post('/api/welfare', ({ user, body }) => {
    requireRoles(user, ['welfare_lead', 'director'], 'เฉพาะฝ่ายสวัสดิการหรืออำนวยการเท่านั้นที่เพิ่มรายการจุดบริการได้');
    const servicePoint = String(body.service_point || '').trim();
    const itemName = String(body.item_name || '').trim();
    const requested = Number(body.requested_qty || 0);
    if (!servicePoint || !itemName || requested <= 0) {
      const err = new Error('กรุณาระบุจุดบริการ รายการของ และจำนวนที่ต้องการ');
      err.statusCode = 400;
      throw err;
    }
    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const id = `wel-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO welfare_items (id, edition_id, service_point, activity_round, item_name, unit, is_consumable, requested_qty, dispatched_qty, received_qty, remaining_qty, coordinator_name, note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, edition.id, servicePoint, String(body.activity_round || 'วันแข่งขัน'), itemName, String(body.unit || 'ชุด'),
      body.is_consumable === false ? 0 : 1, requested, Number(body.dispatched_qty || 0),
      Number(body.received_qty || 0), Number(body.remaining_qty || 0), String(body.coordinator_name || user.full_name), String(body.note || ''), now
    );
    broadcast('update', { scope: 'welfare', id });
    return { item: db.prepare('SELECT * FROM welfare_items WHERE id = ?').get(id) };
  });

  router.post('/api/welfare/:id/update', ({ user, params, body }) => {
    requireRoles(user, ['welfare_lead', 'director', 'member', 'ceremony_lead'], 'ไม่มีสิทธิ์อัปเดตยอดสวัสดิการ');
    if (user.role === 'member' && user.department_id !== 'dept-8') {
      const err = new Error('เฉพาะสมาชิกฝ่ายสวัสดิการเท่านั้นที่อัปเดตยอดจุดบริการได้');
      err.statusCode = 403;
      throw err;
    }
    const item = db.prepare('SELECT * FROM welfare_items WHERE id = ?').get(params.id);
    if (!item) {
      const err = new Error('ไม่พบรายการสวัสดิการ');
      err.statusCode = 404;
      throw err;
    }
    const reqQty = body.requested_qty !== undefined ? Number(body.requested_qty) : item.requested_qty;
    const dispQty = body.dispatched_qty !== undefined ? Number(body.dispatched_qty) : item.dispatched_qty;
    const recQty = body.received_qty !== undefined ? Number(body.received_qty) : item.received_qty;
    const remQty = body.remaining_qty !== undefined ? Number(body.remaining_qty) : item.remaining_qty;
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE welfare_items SET requested_qty = ?, dispatched_qty = ?, received_qty = ?, remaining_qty = ?, note = ?, updated_at = ?
      WHERE id = ?
    `).run(reqQty, dispQty, recQty, remQty, body.note ?? item.note, now, item.id);
    broadcast('update', { scope: 'welfare', id: item.id });
    const updated = db.prepare('SELECT * FROM welfare_items WHERE id = ?').get(item.id);
    return {
      item: {
        ...updated,
        pending_dispatch: Math.max(0, updated.requested_qty - updated.dispatched_qty),
        transit_discrepancy: Math.max(0, updated.dispatched_qty - updated.received_qty),
        point_shortage: Math.max(0, updated.requested_qty - updated.received_qty),
      },
    };
  });

  // ======================== MEDICAL (TEAM 7 — MED-01, PRIVACY ENFORCED!) ========================
  router.get('/api/medical', ({ user }) => {
    if (!isStaff(user)) {
      const err = new Error('ข้อมูลจุดปฐมพยาบาลและการประสานงานใช้สำหรับทีมงานภายในเท่านั้น');
      err.statusCode = 403;
      throw err;
    }
    const stations = db.prepare(`
      SELECT ms.*, v.name AS venue_name
      FROM medical_stations ms
      LEFT JOIN venues v ON v.id = ms.venue_id
      ORDER BY ms.id ASC
    `).all();

    // PRD MED-01: General organizers see ONLY station readiness & backup need — dispatch incident log restricted to medical/director/president!
    const canSeeDispatches = ['medical_lead', 'director', 'president'].includes(user.role);
    const dispatches = canSeeDispatches
      ? db.prepare(`
          SELECT md.*, ms.name AS station_name
          FROM medical_dispatches md
          JOIN medical_stations ms ON ms.id = md.station_id
          ORDER BY md.updated_at DESC
        `).all()
      : [];

    return {
      privacy_notice: 'ระบบนี้ใช้เพื่อประสานจุดและกำลังคนเท่านั้น ห้ามบันทึกประวัติการรักษา ภาพผู้บาดเจ็บ หรือคำวินิจฉัยทางการแพทย์ (กรณีฉุกเฉินโทรหรือแจ้งวิทยุ CH-07 ได้ทันที)',
      stations,
      can_view_dispatches: canSeeDispatches,
      dispatches,
    };
  });

  router.post('/api/medical/stations/:id', ({ user, params, body }) => {
    requireRoles(user, ['medical_lead', 'director'], 'เฉพาะฝ่ายพยาบาลหรืออำนวยการเท่านั้นที่ปรับสถานะจุดพยาบาลได้');
    const st = db.prepare('SELECT * FROM medical_stations WHERE id = ?').get(params.id);
    if (!st) {
      const err = new Error('ไม่พบจุดปฐมพยาบาล');
      err.statusCode = 404;
      throw err;
    }
    const readiness = ['ready', 'busy', 'needs_support'].includes(body.readiness_status) ? body.readiness_status : st.readiness_status;
    const needsBackup = body.needs_backup !== undefined ? (body.needs_backup ? 1 : 0) : (readiness === 'needs_support' ? 1 : 0);
    const staffCount = body.staff_count !== undefined ? Number(body.staff_count) : st.staff_count;
    db.prepare('UPDATE medical_stations SET readiness_status = ?, needs_backup = ?, staff_count = ?, updated_at = ? WHERE id = ?').run(
      readiness, needsBackup, staffCount, new Date().toISOString(), st.id
    );
    broadcast('update', { scope: 'medical', id: st.id });
    return { station: db.prepare('SELECT * FROM medical_stations WHERE id = ?').get(st.id) };
  });

  router.post('/api/medical/dispatches', ({ user, body }) => {
    if (!isStaff(user)) {
      const err = new Error('เฉพาะทีมงานภายในเท่านั้นที่แจ้งประสานเหตุปฐมพยาบาลผ่านระบบได้');
      err.statusCode = 403;
      throw err;
    }
    const location = String(body.location_text || '').trim();
    const summaryOps = String(body.summary_ops || '').trim();
    if (!location || !summaryOps) {
      const err = new Error('กรุณาระบุสถานที่เกิดเหตุและรายละเอียดประสานงานที่จำเป็น');
      err.statusCode = 400;
      throw err;
    }
    const id = `med-d-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO medical_dispatches (id, station_id, location_text, reported_time, summary_ops, urgency, status, responder_name, reported_by_name, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'received', ?, ?, ?)
    `).run(
      id, body.station_id || 'med-st-1', location, String(body.reported_time || now.slice(11, 16)),
      summaryOps, body.urgency === 'urgent' ? 'urgent' : 'normal', '', user.full_name, now
    );
    createNotification(db, {
      target_role: 'medical_lead',
      severity: body.urgency === 'urgent' ? 'urgent' : 'warning',
      title: `แจ้งประสานปฐมพยาบาล: ${location}`,
      message: `${summaryOps} (ผู้แจ้ง: ${user.full_name})`,
      link_module: 'medical',
      link_entity_id: id,
    });
    logAudit(db, user, 'medical.dispatch_create', 'medical_dispatch', id, null, { location, urgency: body.urgency || 'normal' });
    broadcast('update', { scope: 'medical', id });
    return { dispatch: db.prepare('SELECT * FROM medical_dispatches WHERE id = ?').get(id) };
  });

  router.post('/api/medical/dispatches/:id/status', ({ user, params, body }) => {
    requireRoles(user, ['medical_lead'], 'เฉพาะฝ่ายพยาบาลเท่านั้นที่อัปเดตสถานะการเข้าช่วยเหลือได้');
    const d = db.prepare('SELECT * FROM medical_dispatches WHERE id = ?').get(params.id);
    if (!d) {
      const err = new Error('ไม่พบรายการประสานเหตุ');
      err.statusCode = 404;
      throw err;
    }
    const status = ['received', 'on_site', 'transferred', 'closed'].includes(body.status) ? body.status : d.status;
    db.prepare('UPDATE medical_dispatches SET status = ?, responder_name = ?, updated_at = ? WHERE id = ?').run(
      status, String(body.responder_name || user.full_name), new Date().toISOString(), d.id
    );
    broadcast('update', { scope: 'medical', id: d.id });
    return { dispatch: db.prepare('SELECT * FROM medical_dispatches WHERE id = ?').get(d.id) };
  });

  // ======================== PR & PUBLIC VIEW (TEAM 6 — PR-01 / T14) ========================
  router.get('/api/pr/posts', ({ user }) => {
    const isPrStaff = isStaff(user);
    const posts = isPrStaff
      ? db.prepare('SELECT * FROM pr_posts ORDER BY needs_update DESC, updated_at DESC').all()
      : db.prepare("SELECT id, title, channel, post_type, body_text, published_by, published_at FROM pr_posts WHERE status = 'published' ORDER BY published_at DESC").all();
    return { posts };
  });

  router.post('/api/pr/posts', ({ user, body }) => {
    requireRoles(user, ['pr_lead', 'director'], 'เฉพาะฝ่ายประชาสัมพันธ์หรืออำนวยการเท่านั้นที่สร้างหรือเผยแพร่ข่าวได้');
    const title = String(body.title || '').trim();
    const bodyText = String(body.body_text || '').trim();
    if (!title || !bodyText) {
      const err = new Error('กรุณาระบุหัวข้อและข้อความประกาศ');
      err.statusCode = 400;
      throw err;
    }
    const edition = db.prepare('SELECT id FROM editions LIMIT 1').get();
    const id = `pr-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const status = body.publish ? 'published' : 'draft';
    let matchVersion = null;
    if (body.linked_match_id) {
      const m = db.prepare('SELECT result_version FROM matches WHERE id = ?').get(body.linked_match_id);
      matchVersion = m?.result_version || 1;
    }
    let cueVersion = null;
    if (body.linked_cue_id) {
      const c = db.prepare('SELECT version FROM show_cues WHERE id = ?').get(body.linked_cue_id);
      cueVersion = c?.version || 1;
    }

    db.prepare(`
      INSERT INTO pr_posts (id, edition_id, title, channel, post_type, body_text, linked_match_id, linked_match_version, linked_cue_id, linked_cue_version, status, needs_update, stale_reason, published_by, published_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', ?, ?, ?)
    `).run(
      id, edition.id, title, String(body.channel || 'หน้าเว็บสาธารณะ / Canva'), String(body.post_type || 'announcement'),
      bodyText, body.linked_match_id || null, matchVersion, body.linked_cue_id || null, cueVersion,
      status, status === 'published' ? user.full_name : null, status === 'published' ? now : null, now
    );
    logAudit(db, user, 'pr.create', 'pr_post', id, null, { title, status });
    broadcast('update', { scope: 'pr', id });
    return { post: db.prepare('SELECT * FROM pr_posts WHERE id = ?').get(id) };
  });

  router.post('/api/pr/posts/:id/publish', ({ user, params, body }) => {
    requireRoles(user, ['pr_lead', 'director'], 'เฉพาะฝ่ายประชาสัมพันธ์หรืออำนวยการเท่านั้นที่เผยแพร่หรือแก้ไขสื่อได้');
    const post = db.prepare('SELECT * FROM pr_posts WHERE id = ?').get(params.id);
    if (!post) {
      const err = new Error('ไม่พบข่าวประชาสัมพันธ์');
      err.statusCode = 404;
      throw err;
    }
    const now = new Date().toISOString();
    const newBody = body.body_text !== undefined ? String(body.body_text) : post.body_text;
    const newTitle = body.title !== undefined ? String(body.title) : post.title;
    db.prepare(`
      UPDATE pr_posts SET title = ?, body_text = ?, status = 'published', needs_update = 0, stale_reason = '', published_by = ?, published_at = ?, updated_at = ?
      WHERE id = ?
    `).run(newTitle, newBody, user.full_name, now, now, post.id);
    logAudit(db, user, 'pr.publish', 'pr_post', post.id, { status: post.status, needs_update: post.needs_update }, { status: 'published', needs_update: 0 });
    broadcast('update', { scope: 'pr', id: post.id });
    return { post: db.prepare('SELECT * FROM pr_posts WHERE id = ?').get(post.id) };
  });

  // PUBLIC OVERVIEW (T14: ZERO PII, ZERO student_id, ZERO private phones, ZERO protests, ZERO medical incidents!)
  router.get('/api/public/overview', () => {
    const edition = db.prepare('SELECT id, year_be, name, final_day, points_formula_enabled, formula_version FROM editions LIMIT 1').get();
    const standings = computeStandings(db);

    // Strictly ONLY published schedule & approved/live matches (no internal notes, no check-in PII, no unapproved winners!)
    const matches = db.prepare(`
      SELECT m.id, m.match_code, m.category_id, c.full_name AS category_name, s.name AS sport_name, s.score_unit,
             m.round_name, m.round_order, m.match_date, m.start_time, m.end_time, m.court_no,
             v.name AS venue_name, m.status, m.result_status, m.result_version, m.is_frozen,
             CASE WHEN (m.result_status = 'approved' AND m.is_frozen = 0) OR (m.status = 'live' AND m.result_status = 'live_unverified') THEN m.home_score ELSE NULL END AS home_score,
             CASE WHEN (m.result_status = 'approved' AND m.is_frozen = 0) OR (m.status = 'live' AND m.result_status = 'live_unverified') THEN m.away_score ELSE NULL END AS away_score,
             fh.short_name AS home_short, fh.color_name AS home_color_name, fh.color_hex AS home_color_hex,
             fa.short_name AS away_short, fa.color_name AS away_color_name, fa.color_hex AS away_color_hex,
             CASE WHEN m.result_status = 'approved' AND m.is_frozen = 0 THEN fw.short_name ELSE NULL END AS winner_short
      FROM matches m
      JOIN categories c ON c.id = m.category_id
      JOIN sports s ON s.id = c.sport_id
      LEFT JOIN venues v ON v.id = m.venue_id
      LEFT JOIN faculties fh ON fh.id = m.home_faculty_id
      LEFT JOIN faculties fa ON fa.id = m.away_faculty_id
      LEFT JOIN faculties fw ON fw.id = m.winner_faculty_id
      WHERE m.schedule_status = 'published'
      ORDER BY m.match_date ASC, m.start_time ASC
    `).all();

    // ONLY approved contests (sanitized — no internal approved_by, channels, or pending_duplicates)!
    const approvedContests = db.prepare("SELECT id FROM contests WHERE status = 'approved'").all()
      .map((c) => computeContestStandings(db, c.id, false))
      .filter((r) => r && r.published)
      .map((r) => ({
        contest: {
          id: r.contest.id,
          edition_id: r.contest.edition_id,
          name: r.contest.name,
          round_name: r.contest.round_name,
          status: r.contest.status,
          approved_at: r.contest.approved_at,
          criteria: r.contest.criteria,
        },
        published: true,
        standings: (r.standings || []).map(({ channels, ...pubRow }) => pubRow),
      }));

    // ONLY published PR posts!
    const posts = db.prepare(`
      SELECT id, title, channel, post_type, body_text, published_by, published_at
      FROM pr_posts
      WHERE status = 'published'
      ORDER BY published_at DESC
    `).all();

    // Public documents only
    const publicDocs = db.prepare(`
      SELECT id, title, category, version_label, drive_url, updated_at
      FROM documents
      WHERE visibility = 'public' AND access_status = 'accessible'
    `).all();

    return {
      edition,
      standings,
      matches: matches.map((m) => {
        const isConfirmed = m.result_status === 'approved' && !m.is_frozen;
        const isLive = m.status === 'live' && m.result_status === 'live_unverified';
        return {
          ...m,
          result_status: isConfirmed ? 'approved' : isLive ? 'live_unverified' : (m.is_frozen ? 'frozen' : 'none'),
          result_version: isConfirmed ? m.result_version : null,
          is_score_verified: isConfirmed,
          score_badge: isConfirmed
            ? 'ผลรับรองทางการ'
            : isLive
              ? 'คะแนนสด · ยังไม่รับรอง'
              : m.is_frozen
                ? 'รอตรวจสอบผล'
                : m.status === 'finished'
                  ? 'รอรับรองผลทางการ'
                  : 'รอแข่งขัน',
        };
      }),
      approved_contests: approvedContests,
      posts,
      public_documents: publicDocs,
      updated_at: new Date().toISOString(),
    };
  });
}

module.exports = { registerOperationsRoutes };

})();modules["routes/operations"]=module.exports;}

{const module={};(function(){
'use strict';

const crypto = require('node:crypto');
const { requireRoles, logAudit, createNotification } = require('../auth');
const {
  PASS_CODE_MAX_ATTEMPTS,
  PASS_CODE_TTL_MS,
  toBangkokIso,
  parseTimestampMs,
  normalizeBangkokTimestamp,
  computeDefaultPassExpiry,
  generateQrToken,
  generatePortalToken,
  generateAccessCode6,
  hashAccessCode,
  createAthleteNotification,
  ensurePersonForAthlete,
  countApprovedRostersForAthlete,
  getApprovedCategoriesForAthlete,
  computeDefaultWindowForMatch,
  ensureMatchWindow,
  getMatchWindowState,
  notifyMatchAthletes,
  evaluateAthleteMatchEligibility,
  updateMatchCheckinSummaryJson,
} = require('../services/passes');

function assertFieldVenueScope(user, venueId, actionLabel) {
  if (user.role === 'field_staff' && user.venue_scope && venueId !== user.venue_scope) {
    const err = new Error(`เจ้าหน้าที่ประจำสนามสามารถ${actionLabel}ได้เฉพาะคู่แข่งขันในสนามที่รับผิดชอบเท่านั้น`);
    err.statusCode = 403;
    throw err;
  }
}

function getLatestPassForRow(db, passId) {
  return db.prepare(`
    SELECT p.*, a.student_id, a.full_name, a.faculty_id, a.year_level, a.photo_status,
           f.short_name AS faculty_short, f.name AS faculty_name, f.color_name, f.color_hex
    FROM passes p
    JOIN athletes a ON a.id = p.athlete_id
    JOIN faculties f ON f.id = a.faculty_id
    WHERE p.id = ?
  `).get(passId);
}

function assertPassFacultyScope(user, passRow, actionLabel) {
  if (user.role === 'club' && passRow.faculty_id !== user.faculty_id) {
    const err = new Error(`สโมสรคณะสามารถ${actionLabel}ได้เฉพาะนักกีฬาในคณะของตนเองเท่านั้น`);
    err.statusCode = 403;
    throw err;
  }
}

function issueFreshAccessCode(db, passRow, actor) {
  const now = new Date().toISOString();
  const expiresAt = toBangkokIso(new Date(Date.now() + PASS_CODE_TTL_MS));
  const rawCode = generateAccessCode6();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashAccessCode(rawCode, salt);
  const codeId = `pac-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

  // Invalidate prior unused codes & revoke all active sessions for this pass/person (device switch security!)
  db.prepare('UPDATE pass_access_codes SET invalidated_at = ? WHERE pass_id = ? AND used_at IS NULL AND invalidated_at IS NULL').run(
    now, passRow.id
  );
  const revSess = db.prepare('UPDATE athlete_sessions SET revoked_at = ? WHERE person_id = ? AND revoked_at IS NULL').run(
    now, passRow.person_id
  );

  db.prepare(`
    INSERT INTO pass_access_codes (id, pass_id, person_id, code_hash, code_salt, attempts, max_attempts, issued_by, expires_at, used_at, invalidated_at, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, NULL, NULL, ?)
  `).run(codeId, passRow.id, passRow.person_id, hash, salt, PASS_CODE_MAX_ATTEMPTS, actor.id, expiresAt, now);

  return {
    code_id: codeId,
    access_code: rawCode,
    expires_at: expiresAt,
    revoked_sessions_count: Number(revSess?.changes || 0),
  };
}

function buildSideLineupAndCheckin(db, match, facultyId) {
  if (!facultyId) return null;
  const fac = db.prepare('SELECT id, code, name, short_name, color_name, color_hex FROM faculties WHERE id = ?').get(facultyId);
  const roster = db.prepare(`
    SELECT r.*, c.format AS category_format, s.min_players_per_roster, s.max_players_per_roster
    FROM rosters r
    JOIN categories c ON c.id = r.category_id
    JOIN sports s ON s.id = c.sport_id
    WHERE r.edition_id = ? AND r.category_id = ? AND r.faculty_id = ?
  `).get(match.edition_id, match.category_id, facultyId);

  const rosterMembers = roster && roster.status === 'approved'
    ? db.prepare(`
        SELECT rm.athlete_id, rm.jersey_no, rm.role_in_team, a.student_id, a.full_name, a.year_level, a.photo_status,
               (SELECT status FROM passes p WHERE p.athlete_id = a.id AND p.edition_id = a.edition_id ORDER BY p.pass_version DESC LIMIT 1) AS pass_status
        FROM roster_members rm
        JOIN athletes a ON a.id = rm.athlete_id
        WHERE rm.roster_id = ? AND rm.is_active = 1
        ORDER BY rm.id ASC
      `).all(roster.id)
    : [];

  const lineup = db.prepare('SELECT * FROM match_lineups WHERE match_id = ? AND faculty_id = ?').get(match.id, facultyId);
  const lineupEntries = lineup
    ? db.prepare(`
        SELECT mle.*, a.student_id, a.full_name, a.year_level, a.photo_status,
               (SELECT status FROM passes p WHERE p.athlete_id = a.id AND p.edition_id = a.edition_id ORDER BY p.pass_version DESC LIMIT 1) AS pass_status
        FROM match_lineup_entries mle
        JOIN athletes a ON a.id = mle.athlete_id
        WHERE mle.lineup_id = ?
        ORDER BY CASE WHEN mle.role_type = 'starter' THEN 0 ELSE 1 END, mle.position_order ASC, mle.id ASC
      `).all(lineup.id)
    : [];

  const checkins = db.prepare(`
    SELECT mc.*, a.student_id, a.full_name
    FROM match_checkins mc
    JOIN athletes a ON a.id = mc.athlete_id
    WHERE mc.match_id = ? AND mc.faculty_id = ?
    ORDER BY mc.checked_in_at ASC
  `).all(match.id, facultyId);

  const checkinByAth = new Map(checkins.map((c) => [c.athlete_id, c]));

  // Active target list: lineup entries if prepared, else approved roster members
  const targetList = lineupEntries.length > 0
    ? lineupEntries.map((e) => ({
        athlete_id: e.athlete_id,
        student_id: e.student_id,
        full_name: e.full_name,
        jersey_no: e.jersey_no || '',
        role_type: e.role_type,
        pass_status: e.pass_status || 'none',
        checked_in: checkinByAth.has(e.athlete_id),
        checkin: checkinByAth.get(e.athlete_id) || null,
      }))
    : rosterMembers.map((m) => ({
        athlete_id: m.athlete_id,
        student_id: m.student_id,
        full_name: m.full_name,
        jersey_no: m.jersey_no || '',
        role_type: m.role_in_team === 'substitute' ? 'substitute' : 'starter',
        pass_status: m.pass_status || 'none',
        checked_in: checkinByAth.has(m.athlete_id),
        checkin: checkinByAth.get(m.athlete_id) || null,
      }));

  const starters = targetList.filter((p) => p.role_type === 'starter');
  const substitutes = targetList.filter((p) => p.role_type === 'substitute');
  const checkedInPlayers = targetList.filter((p) => p.checked_in);
  const missingPlayers = targetList.filter((p) => !p.checked_in);
  const startersCheckedIn = starters.filter((p) => p.checked_in).length;

  return {
    faculty: fac,
    roster_id: roster?.id || null,
    roster_status: roster?.status || 'none',
    roster_version: roster?.version || 0,
    category_format: roster?.category_format || 'team',
    max_starters: roster?.category_format === 'single' ? 1 : roster?.category_format === 'double' ? 2 : (roster?.min_players_per_roster || 11),
    max_players: roster?.max_players_per_roster || 18,
    lineup_id: lineup?.id || null,
    lineup_version: lineup?.lineup_version || 0,
    lineup_status: lineup?.status || 'not_prepared',
    locked_by_name: lineup?.locked_by_name || null,
    locked_at: lineup?.locked_at || null,
    lock_note: lineup?.lock_note || null,
    updated_at: lineup?.updated_at || null,
    approved_roster_members: rosterMembers.map((m) => ({
      ...m,
      checked_in: checkinByAth.has(m.athlete_id),
      checkin: checkinByAth.get(m.athlete_id) || null,
    })),
    entries: targetList,
    has_explicit_lineup: lineupEntries.length > 0,
    summary: {
      total_players: targetList.length,
      checked_in_count: checkedInPlayers.length,
      missing_count: missingPlayers.length,
      starters_total: starters.length,
      starters_checked_in: startersCheckedIn,
      substitutes_total: substitutes.length,
      substitutes_checked_in: substitutes.filter((p) => p.checked_in).length,
      starters_ready: starters.length > 0 && startersCheckedIn === starters.length,
    },
    missing_athletes: missingPlayers.map((p) => ({
      athlete_id: p.athlete_id,
      student_id: p.student_id,
      full_name: p.full_name,
      role_type: p.role_type,
      jersey_no: p.jersey_no,
    })),
    checked_in_athletes: checkins.map((c) => ({
      id: c.id,
      athlete_id: c.athlete_id,
      student_id: c.student_id,
      full_name: c.full_name,
      lineup_role: c.lineup_role,
      method: c.method,
      checked_in_at: c.checked_in_at,
      checked_in_by_name: c.checked_in_by_name,
      roster_version: c.roster_version,
      lineup_version: c.lineup_version,
    })),
  };
}

function buildClubCopyMessage(match, windowState, mySide) {
  const winOpen = windowState?.open_at ? windowState.open_at.slice(11, 16) : '-';
  const winClose = windowState?.close_at ? windowState.close_at.slice(11, 16) : '-';
  const missingNames = mySide.missing_athletes.length
    ? mySide.missing_athletes.map((a, idx) => `${idx + 1}. ${a.full_name} (${a.role_type === 'starter' ? 'ตัวจริง' : 'สำรอง'})`).join('\n')
    : 'ครบทุกคนแล้ว!';
  return [
    `[แจ้งรายงานตัว ชงโคเกมส์ 2569] คณะ${mySide.faculty?.short_name || ''}`,
    `คู่ ${match.match_code} · ${match.category_name} (${match.round_name})`,
    `วันเวลา: ${match.match_date || '-'} เวลา ${match.start_time || '-'} น. · สนาม: ${match.venue_name || '-'}`,
    `ช่วงเช็กอิน: ${windowState?.status_label || '-'} (${winOpen}–${winClose} น.)`,
    `สถานะทีม: มาแล้ว ${mySide.summary.checked_in_count}/${mySide.summary.total_players} คน (ตัวจริง ${mySide.summary.starters_checked_in}/${mySide.summary.starters_total})`,
    mySide.missing_athletes.length ? `รายชื่อที่ยังไม่รายงานตัว:\n${missingNames}` : 'นักกีฬารายงานตัวครบทุกคนแล้ว',
    'กรุณาเปิดบัตรนักกีฬา QR หรือเตรียมรูป PNG บัตรที่จุดรายงานตัว',
  ].join('\n');
}

function registerPassRoutes(router, { db, broadcast }) {
  // ======================== 1. ATHLETE PASSES (PASS-01 / PORTAL-01) ========================
  router.get('/api/passes', ({ user, query }) => {
    requireRoles(user, ['club', 'sports_lead', 'director', 'president', 'admin_year'], 'บทบาทนี้ไม่มีสิทธิ์จัดการบัตรนักกีฬา');
    if (user.role === 'club' && query.faculty_id && query.faculty_id !== user.faculty_id) {
      const err = new Error('สโมสรคณะไม่สามารถดูรายการบัตรนักกีฬาของคณะอื่นได้');
      err.statusCode = 403;
      throw err;
    }

    const where = [];
    const params = [];
    if (user.role === 'club') {
      where.push('a.faculty_id = ?');
      params.push(user.faculty_id);
    } else if (query.faculty_id) {
      where.push('a.faculty_id = ?');
      params.push(query.faculty_id);
    }

    // Fetch latest pass per person in this edition
    const sql = `
      SELECT p.id, p.edition_id, p.person_id, p.athlete_id, p.pass_type, p.status, p.portal_token,
             p.pass_version, p.expires_at, p.issued_by, p.issued_at, p.revoked_at, p.revoked_reason, p.updated_at,
             a.student_id, a.full_name, a.faculty_id, a.year_level, a.photo_status,
             f.short_name AS faculty_short, f.name AS faculty_name, f.color_name, f.color_hex
      FROM passes p
      JOIN athletes a ON a.id = p.athlete_id
      JOIN faculties f ON f.id = a.faculty_id
      WHERE p.id = (
        SELECT p2.id FROM passes p2
        WHERE p2.edition_id = p.edition_id AND p2.person_id = p.person_id AND p2.pass_type = p.pass_type
        ORDER BY p2.pass_version DESC, p2.issued_at DESC
        LIMIT 1
      )
      ${where.length ? ' AND ' + where.join(' AND ') : ''}
      ORDER BY a.faculty_id ASC, a.student_id ASC
    `;
    const rows = db.prepare(sql).all(...params);
    const nowIso = new Date().toISOString();
    const canSeePortalLink = ['club', 'sports_lead', 'admin_year'].includes(user.role);

    const activeSessStmt = db.prepare('SELECT COUNT(*) AS cnt FROM athlete_sessions WHERE pass_id = ? AND revoked_at IS NULL AND expires_at > ?');
    const unusedCodeStmt = db.prepare('SELECT id, expires_at, attempts, max_attempts, created_at FROM pass_access_codes WHERE pass_id = ? AND used_at IS NULL AND invalidated_at IS NULL ORDER BY created_at DESC LIMIT 1');
    const checkinCountStmt = db.prepare('SELECT COUNT(*) AS cnt FROM match_checkins WHERE person_id = ?');

    const passes = rows.map((row) => {
      const cats = getApprovedCategoriesForAthlete(db, row.athlete_id);
      const distinctSports = new Set(cats.map((c) => c.sport_id)).size;
      const activeSessions = activeSessStmt.get(row.id, nowIso).cnt;
      const latestUnusedCode = unusedCodeStmt.get(row.id);
      const checkinCount = checkinCountStmt.get(row.person_id).cnt;

      return {
        id: row.id,
        edition_id: row.edition_id,
        person_id: row.person_id,
        athlete_id: row.athlete_id,
        student_id: row.student_id,
        full_name: row.full_name,
        faculty_id: row.faculty_id,
        faculty_short: row.faculty_short,
        faculty_name: row.faculty_name,
        color_name: row.color_name,
        color_hex: row.color_hex,
        year_level: row.year_level,
        photo_status: row.photo_status,
        status: row.status,
        pass_version: row.pass_version,
        expires_at: row.expires_at,
        issued_at: row.issued_at,
        revoked_at: row.revoked_at,
        revoked_reason: row.revoked_reason,
        portal_url: canSeePortalLink && row.status !== 'revoked' ? `/athlete.html?t=${row.portal_token}` : null,
        active_sessions_count: activeSessions,
        has_active_access_code: Boolean(latestUnusedCode && latestUnusedCode.attempts < latestUnusedCode.max_attempts),
        access_code_locked: Boolean(latestUnusedCode && latestUnusedCode.attempts >= latestUnusedCode.max_attempts),
        access_code_expires_at: latestUnusedCode ? latestUnusedCode.expires_at : null,
        approved_categories: cats.map((c) => ({ category_id: c.category_id, category_name: c.category_name, sport_id: c.sport_id, sport_name: c.sport_name })),
        distinct_sports_count: distinctSports,
        checkin_count: checkinCount,
      };
    });

    return { passes };
  });

  // Issue initial or replacement 6-digit access code (revokes prior sessions & unused codes; NEVER logs code!)
  router.post('/api/passes/:id/access-code', ({ user, params }) => {
    requireRoles(user, ['club', 'sports_lead', 'admin_year'], 'เฉพาะสโมสรคณะ ฝ่ายกีฬา หรือผู้ดูแลปีงานเท่านั้นที่ออกรหัสเปิดบัตรได้');
    const passRow = getLatestPassForRow(db, params.id);
    if (!passRow) {
      const err = new Error('ไม่พบบัตรนักกีฬาที่ระบุ');
      err.statusCode = 404;
      throw err;
    }
    assertPassFacultyScope(user, passRow, 'ออกรหัสเปิดบัตร');
    if (passRow.status === 'revoked') {
      const err = new Error('บัตรนี้ถูกยกเลิกแล้ว กรุณากด "ออกบัตรใหม่" แทนการออกรหัส');
      err.statusCode = 409;
      throw err;
    }
    if (passRow.status === 'suspended') {
      const err = new Error('บัตรนี้ถูกระงับสิทธิ์เนื่องจากไม่มีรายชื่อที่อนุมัติแล้ว');
      err.statusCode = 409;
      throw err;
    }

    let issued;
    db.exec('BEGIN');
    try {
      issued = issueFreshAccessCode(db, passRow, user);
      // NEVER put access_code or portal_token or qr_token in audit_logs!
      logAudit(db, user, 'pass.access_code_issue', 'pass', passRow.id, null, {
        pass_version: passRow.pass_version,
        revoked_sessions_count: issued.revoked_sessions_count,
        expires_at: issued.expires_at,
      }, 'ออกรหัสเปิดบัตร 6 หลักครั้งเดียวและยกเลิกสิทธิ์เครื่องเดิม');
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }

    broadcast('update', { scope: 'passes' });
    return {
      pass_id: passRow.id,
      athlete_id: passRow.athlete_id,
      full_name: passRow.full_name,
      student_id: passRow.student_id,
      portal_url: `/athlete.html?t=${passRow.portal_token}`,
      access_code: issued.access_code,
      expires_at: issued.expires_at,
      revoked_sessions_count: issued.revoked_sessions_count,
    };
  });

  // Revoke pass (blocks QR + kills all sessions + invalidates unused codes; preserves check-in history!)
  router.post('/api/passes/:id/revoke', ({ user, params, body }) => {
    requireRoles(user, ['club', 'sports_lead', 'admin_year'], 'เฉพาะสโมสรคณะ ฝ่ายกีฬา หรือผู้ดูแลปีงานเท่านั้นที่ยกเลิกบัตรได้');
    const passRow = getLatestPassForRow(db, params.id);
    if (!passRow) {
      const err = new Error('ไม่พบบัตรนักกีฬาที่ระบุ');
      err.statusCode = 404;
      throw err;
    }
    assertPassFacultyScope(user, passRow, 'ยกเลิกบัตรนักกีฬา');
    const reason = String(body.reason || 'ยกเลิกบัตรตามคำขอของสโมสร/ฝ่ายกีฬา').trim();
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare("UPDATE passes SET status = 'revoked', revoked_at = ?, revoked_reason = ?, updated_at = ? WHERE id = ?").run(
        now, reason, now, passRow.id
      );
      db.prepare('UPDATE athlete_sessions SET revoked_at = ? WHERE person_id = ? AND revoked_at IS NULL').run(now, passRow.person_id);
      db.prepare('UPDATE pass_access_codes SET invalidated_at = ? WHERE pass_id = ? AND used_at IS NULL AND invalidated_at IS NULL').run(now, passRow.id);
      logAudit(db, user, 'pass.revoke', 'pass', passRow.id, { status: passRow.status }, { status: 'revoked' }, reason);
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }

    broadcast('update', { scope: 'passes' });
    return { ok: true, pass_id: passRow.id, status: 'revoked', revoked_reason: reason };
  });

  // Reissue pass (revokes old pass + QR + sessions; creates new pass version + new QR + new portal link + fresh 6-digit code!)
  router.post('/api/passes/:id/reissue', ({ user, params, body }) => {
    requireRoles(user, ['club', 'sports_lead', 'admin_year'], 'เฉพาะสโมสรคณะ ฝ่ายกีฬา หรือผู้ดูแลปีงานเท่านั้นที่ออกบัตรใหม่ได้');
    const oldPass = getLatestPassForRow(db, params.id);
    if (!oldPass) {
      const err = new Error('ไม่พบบัตรนักกีฬาที่ระบุ');
      err.statusCode = 404;
      throw err;
    }
    assertPassFacultyScope(user, oldPass, 'ออกบัตรนักกีฬาใหม่');

    const approvedCount = countApprovedRostersForAthlete(db, oldPass.athlete_id);
    if (approvedCount <= 0) {
      const err = new Error('นักกีฬาไม่มีรายชื่อที่อนุมัติในงานนี้แล้ว ไม่สามารถออกบัตรใหม่ได้');
      err.statusCode = 409;
      throw err;
    }

    const reason = String(body.reason || 'ออกบัตรใหม่ (ยกเลิก QR เดิมและสิทธิ์เครื่องเดิม)').trim();
    const now = new Date().toISOString();
    const maxVer = db.prepare(`
      SELECT COALESCE(MAX(pass_version), 0) AS mv FROM passes WHERE edition_id = ? AND person_id = ? AND pass_type = 'athlete'
    `).get(oldPass.edition_id, oldPass.person_id).mv;
    const nextVersion = maxVer + 1;
    const newPassId = `pass-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const newPortalToken = generatePortalToken();
    const newQrToken = generateQrToken();
    const expiresAt = computeDefaultPassExpiry(db);

    let issuedCode;
    db.exec('BEGIN');
    try {
      // Revoke ALL active/suspended passes for this person
      db.prepare(`
        UPDATE passes SET status = 'revoked', revoked_at = ?, revoked_reason = ?, updated_at = ?
        WHERE edition_id = ? AND person_id = ? AND pass_type = 'athlete' AND status IN ('active', 'suspended')
      `).run(now, `ถูกแทนที่ด้วยบัตรรุ่น v${nextVersion}: ${reason}`, now, oldPass.edition_id, oldPass.person_id);

      // Kill all old sessions & invalidate old access codes
      db.prepare('UPDATE athlete_sessions SET revoked_at = ? WHERE person_id = ? AND revoked_at IS NULL').run(now, oldPass.person_id);
      db.prepare('UPDATE pass_access_codes SET invalidated_at = ? WHERE person_id = ? AND used_at IS NULL AND invalidated_at IS NULL').run(now, oldPass.person_id);

      // Insert fresh persistent pass
      db.prepare(`
        INSERT INTO passes (id, edition_id, person_id, athlete_id, pass_type, status, portal_token, qr_token, pass_version, expires_at, issued_by, issued_at, revoked_at, revoked_reason, updated_at)
        VALUES (?, ?, ?, ?, 'athlete', 'active', ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
      `).run(
        newPassId, oldPass.edition_id, oldPass.person_id, oldPass.athlete_id,
        newPortalToken, newQrToken, nextVersion, expiresAt, user.id, now, now
      );

      const newPassRow = db.prepare('SELECT * FROM passes WHERE id = ?').get(newPassId);
      issuedCode = issueFreshAccessCode(db, newPassRow, user);

      createAthleteNotification(db, {
        edition_id: oldPass.edition_id,
        person_id: oldPass.person_id,
        athlete_id: oldPass.athlete_id,
        kind: 'pass_reissued',
        title: `ออกบัตรนักกีฬาใบใหม่ (รุ่น v${nextVersion})`,
        message: 'บัตรและ QR เดิมถูกยกเลิกแล้ว กรุณาใช้ลิงก์และรหัสเปิดบัตรชุดใหม่จากสโมสรคณะ',
      });

      // NEVER store qr_token, portal_token, or access_code in audit_logs!
      logAudit(db, user, 'pass.reissue', 'pass', newPassId, { old_pass_id: oldPass.id, old_version: oldPass.pass_version }, { new_pass_id: newPassId, pass_version: nextVersion }, reason);
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }

    broadcast('update', { scope: 'passes' });
    return {
      pass: {
        id: newPassId,
        athlete_id: oldPass.athlete_id,
        person_id: oldPass.person_id,
        student_id: oldPass.student_id,
        full_name: oldPass.full_name,
        status: 'active',
        pass_version: nextVersion,
        expires_at: expiresAt,
      },
      old_pass_id: oldPass.id,
      portal_url: `/athlete.html?t=${newPortalToken}`,
      access_code: issuedCode.access_code,
      expires_at: issuedCode.expires_at,
    };
  });

  // ======================== 2. CHECK-IN WINDOWS (WINDOW-01) ========================
  router.get('/api/checkin-windows/sports', ({ user }) => {
    requireRoles(user, ['sports_lead', 'field_staff', 'director', 'president', 'admin_year', 'club'], 'ไม่มีสิทธิ์ดูช่วงเวลาเช็กอินรายชนิดกีฬา');
    const rows = db.prepare(`
      SELECT s.id AS sport_id, s.name AS sport_name, s.is_online,
             COALESCE(w.open_before_min, 30) AS open_before_min,
             COALESCE(w.close_before_min, 10) AS close_before_min,
             w.updated_by, w.updated_at
      FROM sports s
      LEFT JOIN sport_checkin_windows w ON w.sport_id = s.id
      ORDER BY s.id ASC
    `).all();
    return { sport_windows: rows };
  });

  router.post('/api/checkin-windows/sports/:sportId', ({ user, params, body }) => {
    requireRoles(user, ['sports_lead', 'director'], 'เฉพาะฝ่ายจัดการแข่งขันกีฬาหรือฝ่ายอำนวยการเท่านั้นที่ตั้งค่าช่วงเวลาเช็กอินเริ่มต้นรายชนิดกีฬาได้');
    const sport = db.prepare('SELECT * FROM sports WHERE id = ?').get(params.sportId);
    if (!sport) {
      const err = new Error('ไม่พบชนิดกีฬาที่ระบุ');
      err.statusCode = 404;
      throw err;
    }
    const openBefore = Number(body.open_before_min);
    const closeBefore = Number(body.close_before_min);
    if (!Number.isInteger(openBefore) || !Number.isInteger(closeBefore) || openBefore < 5 || openBefore > 1440 || closeBefore < 0 || closeBefore >= openBefore) {
      const err = new Error('กรุณาระบุเวลาเปิดก่อนแข่งและปิดก่อนแข่งให้ถูกต้อง (เปิดก่อนแข่งต้องมากกว่าปิดก่อนแข่ง และเป็นจำนวนเต็มนาที)');
      err.statusCode = 400;
      throw err;
    }
    const now = new Date().toISOString();
    const before = db.prepare('SELECT * FROM sport_checkin_windows WHERE sport_id = ?').get(sport.id);

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO sport_checkin_windows (sport_id, open_before_min, close_before_min, updated_by, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(sport_id) DO UPDATE SET open_before_min = excluded.open_before_min, close_before_min = excluded.close_before_min, updated_by = excluded.updated_by, updated_at = excluded.updated_at
      `).run(sport.id, openBefore, closeBefore, user.id, now);

      // Recompute non-overridden upcoming matches for this sport
      const affectedMatches = db.prepare(`
        SELECT m.*
        FROM matches m
        JOIN categories c ON c.id = m.category_id
        LEFT JOIN match_checkin_windows mw ON mw.match_id = m.id
        WHERE c.sport_id = ? AND m.status != 'finished' AND COALESCE(mw.is_override, 0) = 0
          AND m.match_date IS NOT NULL AND m.start_time IS NOT NULL
      `).all(sport.id);

      for (const m of affectedMatches) {
        const comp = computeDefaultWindowForMatch(db, m);
        if (!comp) continue;
        db.prepare(`
          INSERT INTO match_checkin_windows (match_id, open_at, close_at, is_override, needs_recheck, manual_override_state, updated_by, updated_at)
          VALUES (?, ?, ?, 0, 0, 'auto', ?, ?)
          ON CONFLICT(match_id) DO UPDATE SET open_at = excluded.open_at, close_at = excluded.close_at, updated_by = excluded.updated_by, updated_at = excluded.updated_at
        `).run(m.id, comp.open_at, comp.close_at, user.id, now);
      }

      logAudit(db, user, 'checkin_window.sport_default', 'sport', sport.id, before || null, { open_before_min: openBefore, close_before_min: closeBefore });
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }

    broadcast('update', { scope: 'matches' });
    return {
      sport_window: db.prepare('SELECT * FROM sport_checkin_windows WHERE sport_id = ?').get(sport.id),
    };
  });

  router.get('/api/matches/:id/checkin-window', ({ user, params }) => {
    requireRoles(user, ['sports_lead', 'field_staff', 'director', 'president', 'admin_year', 'club'], 'ไม่มีสิทธิ์ดูช่วงเวลาเช็กอิน');
    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(params.id);
    if (!match) {
      const err = new Error('ไม่พบคู่แข่งขัน');
      err.statusCode = 404;
      throw err;
    }
    assertFieldVenueScope(user, match.venue_id, 'ดูช่วงเวลาเช็กอิน');
    if (user.role === 'club' && match.home_faculty_id !== user.faculty_id && match.away_faculty_id !== user.faculty_id) {
      const err = new Error('สโมสรคณะสามารถดูช่วงเวลาเช็กอินได้เฉพาะคู่แข่งขันที่มีคณะของตนเองลงแข่ง');
      err.statusCode = 403;
      throw err;
    }
    const windowState = getMatchWindowState(db, match);
    const logs = user.role === 'club'
      ? []
      : db.prepare('SELECT * FROM match_window_logs WHERE match_id = ? ORDER BY id DESC LIMIT 30').all(match.id);
    return { window: windowState, logs };
  });

  router.post('/api/matches/:id/checkin-window', ({ user, params, body }) => {
    requireRoles(user, ['sports_lead', 'field_staff', 'director'], 'เฉพาะฝ่ายกีฬาหรือเจ้าหน้าที่ประจำสนามเท่านั้นที่ปรับช่วงเวลาเช็กอินของแมตช์ได้');
    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(params.id);
    if (!match) {
      const err = new Error('ไม่พบคู่แข่งขัน');
      err.statusCode = 404;
      throw err;
    }
    assertFieldVenueScope(user, match.venue_id, 'ปรับช่วงเวลาเช็กอิน');

    const action = String(body.action || 'set_window').trim();
    if (match.status === 'finished' || match.result_status === 'approved') {
      throw Object.assign(new Error('การแข่งขันจบแล้ว ไม่สามารถเปลี่ยนเวลาเช็กอินย้อนหลังได้'), {statusCode:409});
    }
    if (['open_now','reopen'].includes(action) && body.duration_minutes != null &&
        (!Number.isInteger(Number(body.duration_minutes)) || Number(body.duration_minutes) < 5 || Number(body.duration_minutes) > 1440)) {
      throw Object.assign(new Error('กำหนดระยะเวลาเช็กอินได้ตั้งแต่ 5 ถึง 1,440 นาที'), {statusCode:400});
    }
    const reason = String(body.reason || '').trim();
    if (!reason) {
      const err = new Error('กรุณาระบุเหตุผลทุกครั้งเมื่อเปิดก่อน ปิด ขยายเวลา เปิดใหม่ หรือแก้ไขช่วงเวลาเช็กอิน');
      err.statusCode = 400;
      throw err;
    }

    const beforeRow = ensureMatchWindow(db, match);
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const nowBkk = toBangkokIso(nowDate);

    let nextOpenAt = beforeRow?.open_at || nowBkk;
    let nextCloseAt = beforeRow?.close_at || toBangkokIso(new Date(nowDate.getTime() + 60 * 60 * 1000));
    let nextIsOverride = 1;
    let nextManualState = 'auto';

    if (action === 'open_now') {
      const durationMin = Math.max(5, Math.min(24 * 60, Number(body.duration_minutes || 120)));
      nextOpenAt = nowBkk;
      const customClose = body.close_at ? normalizeBangkokTimestamp(body.close_at) : null;
      const defaultCloseMs = nowDate.getTime() + durationMin * 60 * 1000;
      nextCloseAt = customClose || toBangkokIso(new Date(defaultCloseMs));
      if (parseTimestampMs(nextCloseAt) <= parseTimestampMs(nextOpenAt)) {
        nextCloseAt = toBangkokIso(new Date(nowDate.getTime() + durationMin * 60 * 1000));
      }
      nextManualState = 'auto';
    } else if (action === 'close_now') {
      nextManualState = 'force_closed';
      // Does NOT unlock or alter any locked lineups!
    } else if (action === 'extend') {
      const extendMin = Number(body.extend_minutes);
      if (!Number.isFinite(extendMin) || extendMin <= 0 || extendMin > 1440) {
        const err = new Error('กรุณาระบุจำนวนนาทีที่ต้องการขยายเวลา (1–1440 นาที)');
        err.statusCode = 400;
        throw err;
      }
      const curOpenMs = parseTimestampMs(beforeRow?.open_at);
      const curCloseMs = parseTimestampMs(beforeRow?.close_at);
      const baseMs = Math.max(nowDate.getTime(), curCloseMs || nowDate.getTime());
      if (curOpenMs === null || curOpenMs > nowDate.getTime()) {
        // Keep open_at as is unless caller wants it open now too
        nextOpenAt = beforeRow?.open_at || nowBkk;
      }
      nextCloseAt = toBangkokIso(new Date(baseMs + extendMin * 60 * 1000));
      nextManualState = 'auto';
    } else if (action === 'reopen') {
      // PRD LINEUP-01: Reopening check-in NEVER unlocks locked lineups!
      const durationMin = Math.max(5, Math.min(24 * 60, Number(body.duration_minutes || 60)));
      nextOpenAt = nowBkk;
      nextCloseAt = toBangkokIso(new Date(nowDate.getTime() + durationMin * 60 * 1000));
      nextManualState = 'auto';
    } else if (action === 'set_window') {
      const openNorm = normalizeBangkokTimestamp(body.open_at);
      const closeNorm = normalizeBangkokTimestamp(body.close_at);
      if (!openNorm || !closeNorm || parseTimestampMs(closeNorm) <= parseTimestampMs(openNorm)) {
        const err = new Error('กรุณาระบุเวลาเปิดและเวลาปิดเช็กอินให้ถูกต้อง (เวลาปิดต้องอยู่หลังเวลาเปิด)');
        err.statusCode = 400;
        throw err;
      }
      nextOpenAt = openNorm;
      nextCloseAt = closeNorm;
      nextManualState = 'auto';
    } else if (action === 'reset_default') {
      const comp = computeDefaultWindowForMatch(db, match);
      if (!comp) {
        const err = new Error('แมตช์นี้ยังไม่มีวันเวลาแข่งขันสำหรับคำนวณค่าเริ่มต้น');
        err.statusCode = 400;
        throw err;
      }
      nextOpenAt = comp.open_at;
      nextCloseAt = comp.close_at;
      nextIsOverride = 0;
      nextManualState = 'auto';
    } else {
      const err = new Error('คำสั่งปรับช่วงเวลาเช็กอินไม่ถูกต้อง');
      err.statusCode = 400;
      throw err;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO match_checkin_windows (match_id, open_at, close_at, is_override, needs_recheck, manual_override_state, updated_by, updated_at)
        VALUES (?, ?, ?, ?, 0, ?, ?, ?)
        ON CONFLICT(match_id) DO UPDATE SET
          open_at = excluded.open_at,
          close_at = excluded.close_at,
          is_override = excluded.is_override,
          needs_recheck = 0,
          manual_override_state = excluded.manual_override_state,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at
      `).run(match.id, nextOpenAt, nextCloseAt, nextIsOverride, nextManualState, user.id, nowIso);

      db.prepare(`
        INSERT INTO match_window_logs (match_id, action, actor_id, actor_name, actor_role, before_open_at, before_close_at, after_open_at, after_close_at, reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        match.id, action, user.id, user.full_name, user.role,
        beforeRow?.open_at || null, beforeRow?.close_at || null,
        nextOpenAt, nextCloseAt, reason, nowIso
      );

      logAudit(db, user, `checkin_window.${action}`, 'match', match.id, {
        open_at: beforeRow?.open_at,
        close_at: beforeRow?.close_at,
        manual_override_state: beforeRow?.manual_override_state,
      }, {
        open_at: nextOpenAt,
        close_at: nextCloseAt,
        is_override: nextIsOverride,
        manual_override_state: nextManualState,
      }, reason);

      if (match.schedule_status === 'published') {
        const labelMap = {
          open_now: `เปิดรับเช็กอินแล้ว: คู่ ${match.match_code}`,
          extend: `ขยายเวลาเช็กอิน: คู่ ${match.match_code}`,
          reopen: `เปิดรับเช็กอินอีกครั้ง: คู่ ${match.match_code}`,
          close_now: `ปิดรับเช็กอินแล้ว คู่ ${match.match_code}`,
          reset_default: `คืนเวลาเช็กอินตามชนิดกีฬา คู่ ${match.match_code}`,
          set_window: `ปรับช่วงเวลาเช็กอิน: คู่ ${match.match_code}`,
        };
        notifyMatchAthletes(
          db,
          match.id,
          action === 'close_now' ? 'checkin_closed' : 'checkin_opened',
          labelMap[action],
          action === 'close_now' ? 'ปิดรับรายงานตัวแล้ว ติดต่อเจ้าหน้าที่สนามหากมีข้อสงสัย' : `ช่วงเช็กอินล่าสุด ${nextOpenAt.slice(11, 16)}–${nextCloseAt.slice(11, 16)} น. (${reason})`
        );
      }

      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }

    broadcast('update', { scope: 'matches', match_id: match.id });
    return {
      window: getMatchWindowState(db, match),
      logs: db.prepare('SELECT * FROM match_window_logs WHERE match_id = ? ORDER BY id DESC LIMIT 30').all(match.id),
    };
  });

  // ======================== 3. MATCH LINEUPS & LOCK (LINEUP-01) ========================
  router.get('/api/matches/:id/lineups', ({ user, params }) => {
    requireRoles(user, ['club', 'field_staff', 'sports_lead', 'director', 'president', 'admin_year'], 'ไม่มีสิทธิ์เปิดดูรายชื่อตัวจริง/สำรองรายแมตช์');
    const match = db.prepare(`
      SELECT m.*, c.full_name AS category_name, c.format AS category_format, s.name AS sport_name, v.name AS venue_name
      FROM matches m
      JOIN categories c ON c.id = m.category_id
      JOIN sports s ON s.id = c.sport_id
      LEFT JOIN venues v ON v.id = m.venue_id
      WHERE m.id = ?
    `).get(params.id);
    if (!match) {
      const err = new Error('ไม่พบคู่แข่งขัน');
      err.statusCode = 404;
      throw err;
    }
    assertFieldVenueScope(user, match.venue_id, 'ดูรายชื่อตัวจริง/สำรอง');

    const windowState = getMatchWindowState(db, match);

    if (user.role === 'club') {
      if (match.home_faculty_id !== user.faculty_id && match.away_faculty_id !== user.faculty_id) {
        const err = new Error('สโมสรคณะไม่สามารถเปิดดูรายชื่อหรือสถานะเช็กอินของคู่แข่งที่ไม่มีคณะของตนได้');
        err.statusCode = 403;
        throw err;
      }
      // Strictly ONLY club's own side — ZERO opponent roster/lineup/check-in info!
      const mySide = buildSideLineupAndCheckin(db, match, user.faculty_id);
      return {
        match: {
          id: match.id,
          match_code: match.match_code,
          category_id: match.category_id,
          category_name: match.category_name,
          sport_name: match.sport_name,
          round_name: match.round_name,
          match_date: match.match_date,
          start_time: match.start_time,
          end_time: match.end_time,
          venue_name: match.venue_name,
          status: match.status,
          result_status: match.result_status,
        },
        window: windowState,
        my_side: mySide,
        copy_message: buildClubCopyMessage(match, windowState, mySide),
      };
    }

    const homeSide = buildSideLineupAndCheckin(db, match, match.home_faculty_id);
    const awaySide = buildSideLineupAndCheckin(db, match, match.away_faculty_id);
    return {
      match: {
        id: match.id,
        match_code: match.match_code,
        category_id: match.category_id,
        category_name: match.category_name,
        sport_name: match.sport_name,
        round_name: match.round_name,
        match_date: match.match_date,
        start_time: match.start_time,
        end_time: match.end_time,
        venue_id: match.venue_id,
        venue_name: match.venue_name,
        status: match.status,
        result_status: match.result_status,
      },
      window: windowState,
      home_side: homeSide,
      away_side: awaySide,
    };
  });

  // Save club lineup (starters/substitutes) with optimistic concurrency & strict approved-roster validation
  router.post('/api/matches/:id/lineups', ({ user, params, body }) => {
    requireRoles(user, ['club', 'sports_lead'], 'เฉพาะสโมสรคณะหรือฝ่ายกีฬาเท่านั้นที่จัดรายชื่อตัวจริง/สำรองรายแมตช์ได้');
    const match = db.prepare(`
      SELECT m.*, c.format AS category_format, s.min_players_per_roster, s.max_players_per_roster
      FROM matches m
      JOIN categories c ON c.id = m.category_id
      JOIN sports s ON s.id = c.sport_id
      WHERE m.id = ?
    `).get(params.id);
    if (!match) {
      const err = new Error('ไม่พบคู่แข่งขัน');
      err.statusCode = 404;
      throw err;
    }

    const facultyId = user.role === 'club' ? user.faculty_id : String(body.faculty_id || '');
    if (user.role === 'club' && body.faculty_id && body.faculty_id !== user.faculty_id) {
      const err = new Error('สโมสรคณะสามารถแก้ไขรายชื่อตัวจริง/สำรองได้เฉพาะคณะของตนเองเท่านั้น');
      err.statusCode = 403;
      throw err;
    }
    if (!facultyId || (facultyId !== match.home_faculty_id && facultyId !== match.away_faculty_id)) {
      const err = new Error('คณะที่ระบุไม่ได้อยู่ในคู่แข่งขันนี้');
      err.statusCode = 403;
      throw err;
    }
    if (match.result_status === 'approved' || match.status === 'finished') {
      const err = new Error('คู่นี้แข่งขันจบหรือรับรองผลแล้ว ไม่สามารถแก้ไขรายชื่อได้');
      err.statusCode = 409;
      throw err;
    }

    const roster = db.prepare(`
      SELECT * FROM rosters WHERE edition_id = ? AND category_id = ? AND faculty_id = ?
    `).get(match.edition_id, match.category_id, facultyId);
    if (!roster || roster.status !== 'approved') {
      const err = new Error('รายชื่อนักกีฬาของคณะในประเภทนี้ยังไม่ได้รับอนุมัติจากฝ่ายกีฬา');
      err.statusCode = 400;
      throw err;
    }
    if (roster.quota_check_status === 'failed') {
      const err = new Error('รายชื่อทีมไม่ผ่านเกณฑ์โควตา ไม่สามารถส่งรายชื่อลงแข่งได้');
      err.statusCode = 400;
      throw err;
    }

    const existing = db.prepare('SELECT * FROM match_lineups WHERE match_id = ? AND faculty_id = ?').get(match.id, facultyId);
    if (existing && existing.status === 'locked') {
      const err = new Error('เจ้าหน้าที่สนามยืนยันล็อกรายชื่อแล้ว ไม่สามารถแก้ไขตัวจริงหรือสำรองได้');
      err.statusCode = 409;
      throw err;
    }
    const currentVersion = existing ? existing.lineup_version : 0;
    if (body.expected_lineup_version !== undefined && Number(body.expected_lineup_version) !== currentVersion) {
      const err = new Error(`รายชื่อมีการแก้ไขเป็นรุ่น v${currentVersion} แล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึก`);
      err.statusCode = 409;
      err.details = { current_lineup_version: currentVersion };
      throw err;
    }

    const rawEntries = Array.isArray(body.entries) ? body.entries : [];
    if (rawEntries.length === 0) {
      const err = new Error('กรุณาเลือกนักกีฬาอย่างน้อย 1 คนสำหรับรายชื่อแมตช์นี้');
      err.statusCode = 400;
      throw err;
    }

    // Validate no duplicate athletes and all belong to approved active roster
    const seen = new Set();
    const activeMembers = db.prepare(`
      SELECT rm.athlete_id, rm.jersey_no, a.edition_id, a.student_id, a.full_name, a.faculty_id, a.created_at
      FROM roster_members rm
      JOIN athletes a ON a.id = rm.athlete_id
      WHERE rm.roster_id = ? AND rm.is_active = 1
    `).all(roster.id);
    const memberMap = new Map(activeMembers.map((m) => [m.athlete_id, m]));

    const cleanEntries = [];
    let starterCount = 0;
    for (let i = 0; i < rawEntries.length; i++) {
      const item = rawEntries[i] || {};
      const aid = String(item.athlete_id || '').trim();
      if (!aid) continue;
      if (seen.has(aid)) {
        const err = new Error('พบชื่อนักกีฬาซ้ำในรายชื่อตัวจริง/สำรอง กรุณาตรวจสอบอีกครั้ง');
        err.statusCode = 400;
        throw err;
      }
      seen.add(aid);
      const member = memberMap.get(aid);
      if (!member) {
        const err = new Error('พบนักกีฬาที่ไม่อยู่ในรายชื่อที่ฝ่ายกีฬาอนุมัติสำหรับประเภทกีฬานี้');
        err.statusCode = 400;
        throw err;
      }
      const roleType = item.role_type === 'substitute' ? 'substitute' : 'starter';
      if (roleType === 'starter') starterCount += 1;
      cleanEntries.push({
        athlete_id: aid,
        member,
        role_type: roleType,
        jersey_no: item.jersey_no !== undefined ? String(item.jersey_no).trim() : (member.jersey_no || ''),
        position_order: i + 1,
      });
    }

    const maxStarters = match.category_format === 'single'
      ? 1
      : match.category_format === 'double'
        ? 2
        : (match.min_players_per_roster || 11);
    const maxTotal = match.max_players_per_roster || 18;

    if (!cleanEntries.length || (body.submit && starterCount === 0)) {
      throw Object.assign(new Error('กรุณาเลือกตัวจริงอย่างน้อยหนึ่งคนก่อนส่งรายชื่อ'), {statusCode:400});
    }
    if (cleanEntries.length > maxTotal) {
      const err = new Error(`จำนวนผู้เล่นเกินเกณฑ์ของชนิดกีฬา (สูงสุด ${maxTotal} คน)`);
      err.statusCode = 400;
      throw err;
    }
    if (starterCount > maxStarters) {
      const err = new Error(`จำนวนตัวจริงเกินเกณฑ์ของประเภทนี้ (สูงสุด ${maxStarters} คน)`);
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    const lineupId = existing ? existing.id : `lu-${match.id}-${facultyId}`;
    const nextVersion = currentVersion + 1;
    const nextStatus = body.submit ? 'submitted' : 'draft';

    db.exec('BEGIN');
    try {
      if (!existing) {
        db.prepare(`
          INSERT INTO match_lineups (id, match_id, faculty_id, roster_id, roster_version, lineup_version, status, updated_by, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(lineupId, match.id, facultyId, roster.id, roster.version, nextVersion, nextStatus, user.id, now);
      } else {
        db.prepare(`
          UPDATE match_lineups SET roster_id = ?, roster_version = ?, lineup_version = ?, status = ?, updated_by = ?, updated_at = ?
          WHERE id = ?
        `).run(roster.id, roster.version, nextVersion, nextStatus, user.id, now, lineupId);
      }

      db.prepare('DELETE FROM match_lineup_entries WHERE lineup_id = ?').run(lineupId);
      const insEntry = db.prepare(`
        INSERT INTO match_lineup_entries (lineup_id, match_id, faculty_id, athlete_id, person_id, role_type, jersey_no, position_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const e of cleanEntries) {
        const person = ensurePersonForAthlete(db, {
          id: e.member.athlete_id,
          edition_id: e.member.edition_id,
          student_id: e.member.student_id,
          full_name: e.member.full_name,
          faculty_id: e.member.faculty_id,
          created_at: e.member.created_at,
        });
        insEntry.run(lineupId, match.id, facultyId, e.athlete_id, person.id, e.role_type, e.jersey_no, e.position_order);
        // Preserve existing check-in record if player swapped starter <-> substitute!
        db.prepare('UPDATE match_checkins SET lineup_role = ? WHERE match_id = ? AND athlete_id = ?').run(
          e.role_type, match.id, e.athlete_id
        );
      }

      if (body.submit && match.schedule_status === 'published') {
        notifyMatchAthletes(db, match.id, 'lineup_updated', 'สโมสรปรับรายชื่อคู่ ' + match.match_code,
          'ตรวจสถานะตัวจริงหรือสำรองของคุณในหน้าตารางแข่ง', facultyId);
      }
      logAudit(db, user, 'lineup.save', 'match_lineup', lineupId, { lineup_version: currentVersion }, {
        match_id: match.id,
        faculty_id: facultyId,
        lineup_version: nextVersion,
        status: nextStatus,
        starters: starterCount,
        total: cleanEntries.length,
      });
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }

    broadcast('update', { scope: 'lineups', match_id: match.id });
    return {
      side: buildSideLineupAndCheckin(db, match, facultyId),
    };
  });

  // Field staff / Sports lead locks a faculty's lineup (checks expected_lineup_version!)
  router.post('/api/matches/:id/lineups/:facultyId/lock', ({ user, params, body }) => {
    requireRoles(user, ['field_staff', 'sports_lead'], 'เฉพาะเจ้าหน้าที่ประจำสนามหรือฝ่ายกีฬาเท่านั้นที่ยืนยันล็อกรายชื่อก่อนแข่งได้');
    const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(params.id);
    if (!match) {
      const err = new Error('ไม่พบคู่แข่งขัน');
      err.statusCode = 404;
      throw err;
    }
    assertFieldVenueScope(user, match.venue_id, 'ล็อกรายชื่อผู้เล่น');

    const facultyId = params.facultyId;
    if (facultyId !== match.home_faculty_id && facultyId !== match.away_faculty_id) {
      const err = new Error('คณะที่ระบุไม่ได้ลงแข่งในคู่นี้');
      err.statusCode = 400;
      throw err;
    }

    const roster = db.prepare('SELECT * FROM rosters WHERE edition_id = ? AND category_id = ? AND faculty_id = ?').get(
      match.edition_id, match.category_id, facultyId
    );
    if (!roster || roster.status !== 'approved') {
      const err = new Error('รายชื่อของคณะนี้ยังไม่ได้รับอนุมัติจากฝ่ายกีฬา ไม่สามารถล็อกได้');
      err.statusCode = 400;
      throw err;
    }

    let lineup = db.prepare('SELECT * FROM match_lineups WHERE match_id = ? AND faculty_id = ?').get(match.id, facultyId);
    const currentVersion = lineup ? lineup.lineup_version : 0;

    if (body.expected_lineup_version !== undefined && Number(body.expected_lineup_version) !== currentVersion) {
      const err = new Error(`สโมสรเพิ่งแก้ไขรายชื่อเป็นรุ่น v${currentVersion} ระหว่างการตรวจสอบ กรุณาโหลดตรวจรายชื่อรุ่นล่าสุดก่อนยืนยันล็อก`);
      err.statusCode = 409;
      err.details = { current_lineup_version: currentVersion };
      throw err;
    }

    const now = new Date().toISOString();
    if (match.status === 'finished' || match.result_status === 'approved' || roster.quota_check_status === 'failed') {
      throw Object.assign(new Error('ไม่สามารถล็อกรายชื่อหลังจบการแข่งขันหรือเมื่อไม่ผ่านโควตา'), {statusCode:409});
    }
    if (lineup && (lineup.status === 'locked' || lineup.roster_version !== roster.version)) {
      const msg = lineup.status === 'locked' ? 'คณะนี้ยืนยันรายชื่อแล้ว' : 'ทะเบียนมีการเปลี่ยนตัว กรุณาให้สโมสรบันทึกรายชื่อใหม่ก่อนล็อก';
      throw Object.assign(new Error(msg), {statusCode:409});
    }
    if (lineup && !db.prepare("SELECT 1 FROM match_lineup_entries WHERE lineup_id = ? AND role_type='starter'").get(lineup.id)) {
      throw Object.assign(new Error('กรุณาให้สโมสรเลือกตัวจริงก่อนยืนยัน'), {statusCode:409});
    }
    const lockNote = String(body.lock_note || 'ตรวจความถูกต้องของตัวจริง/สำรองแล้ว ยืนยันล็อกรายชื่อ').trim();

    db.exec('BEGIN');
    try {
      if (!lineup) {
        // Materialize from approved roster if club hasn't customized yet
        const lineupId = `lu-${match.id}-${facultyId}`;
        const members = db.prepare(`
          SELECT rm.athlete_id, rm.jersey_no, rm.role_in_team, a.edition_id, a.student_id, a.full_name, a.faculty_id, a.created_at
          FROM roster_members rm
          JOIN athletes a ON a.id = rm.athlete_id
          WHERE rm.roster_id = ? AND rm.is_active = 1
          ORDER BY rm.id ASC
        `).all(roster.id);
        if (members.length === 0) {
          throw Object.assign(new Error('ไม่พบนักกีฬาในรายชื่ออนุมัติ'), { statusCode: 400 });
        }
        db.prepare(`
          INSERT INTO match_lineups (id, match_id, faculty_id, roster_id, roster_version, lineup_version, status, locked_by, locked_by_name, locked_at, lock_note, updated_by, updated_at)
          VALUES (?, ?, ?, ?, ?, 1, 'locked', ?, ?, ?, ?, ?, ?)
        `).run(lineupId, match.id, facultyId, roster.id, roster.version, user.id, user.full_name, now, lockNote, user.id, now);

        const insEntry = db.prepare(`
          INSERT INTO match_lineup_entries (lineup_id, match_id, faculty_id, athlete_id, person_id, role_type, jersey_no, position_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        members.forEach((m, idx) => {
          const person = ensurePersonForAthlete(db, {
            id: m.athlete_id,
            edition_id: m.edition_id,
            student_id: m.student_id,
            full_name: m.full_name,
            faculty_id: m.faculty_id,
            created_at: m.created_at,
          });
          insEntry.run(lineupId, match.id, facultyId, m.athlete_id, person.id, m.role_in_team === 'substitute' ? 'substitute' : 'starter', m.jersey_no || '', idx + 1);
        });
        lineup = db.prepare('SELECT * FROM match_lineups WHERE id = ?').get(lineupId);
      } else {
        db.prepare(`
          UPDATE match_lineups
          SET status = 'locked', locked_by = ?, locked_by_name = ?, locked_at = ?, lock_note = ?, updated_by = ?, updated_at = ?
          WHERE id = ?
        `).run(user.id, user.full_name, now, lockNote, user.id, now, lineup.id);
        lineup = db.prepare('SELECT * FROM match_lineups WHERE id = ?').get(lineup.id);
      }

      createNotification(db, {
        target_faculty_id: facultyId,
        severity: 'info',
        title: `ยืนยันล็อกรายชื่อแล้ว: คู่ ${match.match_code}`,
        message: `${user.full_name} ล็อกรายชื่อรุ่น v${lineup.lineup_version} แล้ว (ผู้เล่นในรายชื่อยังเช็กอินได้ระหว่างเปิดรับ)`,
        link_module: 'matches',
        link_entity_id: match.id,
      });

      if (match.schedule_status === 'published') {
        notifyMatchAthletes(db, match.id, 'lineup_locked', 'สนามยืนยันรายชื่อคู่ ' + match.match_code,
          'เจ้าหน้าที่ล็อกรายชื่อแล้ว ตรวจรายชื่อและเวลาเช็กอินในหน้าตารางแข่ง', facultyId);
      }
      logAudit(db, user, 'lineup.lock', 'match_lineup', lineup.id, { status: 'draft' }, {
        match_id: match.id,
        faculty_id: facultyId,
        lineup_version: lineup.lineup_version,
        status: 'locked',
      }, lockNote);
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }

    broadcast('update', { scope: 'lineups', match_id: match.id });
    return {
      side: buildSideLineupAndCheckin(db, match, facultyId),
    };
  });

  // ======================== 4. FIELD CHECK-IN LOOKUP & CONFIRM (SCAN-01) ========================
  router.post('/api/matches/:id/checkin-lookup', ({ user, params, body }) => {
    requireRoles(user, ['field_staff', 'sports_lead'], 'เฉพาะเจ้าหน้าที่ประจำสนามหรือฝ่ายกีฬาเท่านั้นที่ตรวจบัตรรายงานตัวได้');
    const match = db.prepare(`
      SELECT m.*, c.full_name AS category_name, s.name AS sport_name, v.name AS venue_name
      FROM matches m
      JOIN categories c ON c.id = m.category_id
      JOIN sports s ON s.id = c.sport_id
      LEFT JOIN venues v ON v.id = m.venue_id
      WHERE m.id = ?
    `).get(params.id);
    if (!match) {
      const err = new Error('ไม่พบคู่แข่งขัน');
      err.statusCode = 404;
      throw err;
    }
    assertFieldVenueScope(user, match.venue_id, 'ตรวจบัตรรายงานตัว');

    const evalRes = evaluateAthleteMatchEligibility(db, match, {
      qr_token: body.qr_token,
      student_id: body.student_id,
      method: body.method,
    });

    return {
      match_id: match.id,
      match_code: match.match_code,
      category_name: match.category_name,
      eligible: evalRes.ok,
      reason_code: evalRes.reason_code,
      reason_th: evalRes.reason_th,
      already_checked_in: Boolean(evalRes.already_checked_in),
      existing_checkin: evalRes.existing_checkin || null,
      athlete: evalRes.athlete || null,
      faculty: evalRes.faculty || null,
      pass: evalRes.pass || null,
      roster_version: evalRes.roster_version || null,
      lineup_version: evalRes.lineup_version ?? null,
      lineup_status: evalRes.lineup_status || null,
      lineup_role: evalRes.lineup_role || null,
      jersey_no: evalRes.jersey_no || '',
      window: evalRes.window_state,
    };
  });

  router.post('/api/matches/:id/checkin-confirm', ({ user, params, body }) => {
    requireRoles(user, ['field_staff', 'sports_lead'], 'เฉพาะเจ้าหน้าที่ประจำสนามหรือฝ่ายกีฬาเท่านั้นที่ยืนยันรายงานตัวนักกีฬาได้');
    const match = db.prepare(`
      SELECT m.*, c.full_name AS category_name, s.name AS sport_name, v.name AS venue_name
      FROM matches m
      JOIN categories c ON c.id = m.category_id
      JOIN sports s ON s.id = c.sport_id
      LEFT JOIN venues v ON v.id = m.venue_id
      WHERE m.id = ?
    `).get(params.id);
    if (!match) {
      const err = new Error('ไม่พบคู่แข่งขัน');
      err.statusCode = 404;
      throw err;
    }
    assertFieldVenueScope(user, match.venue_id, 'ยืนยันรายงานตัวนักกีฬา');

    const allowedMethods = ['qr_camera', 'qr_image', 'manual_student_id'];
    const method = allowedMethods.includes(body.method)
      ? body.method
      : (body.qr_token ? 'qr_camera' : 'manual_student_id');

    // Re-evaluate ALL rules live on server at confirmation time!
    const evalRes = evaluateAthleteMatchEligibility(db, match, {
      qr_token: body.qr_token,
      student_id: body.student_id,
      method,
    });

    if (!evalRes.ok) {
      const err = new Error(evalRes.reason_th || 'ไม่ผ่านเงื่อนไขการรายงานตัว');
      err.statusCode = ['OUTSIDE_CHECKIN_WINDOW', 'PASS_REVOKED', 'PASS_SUSPENDED', 'NOT_IN_MATCH_LINEUP', 'MATCH_FINISHED'].includes(evalRes.reason_code) ? 409 : 400;
      err.details = {
        reason_code: evalRes.reason_code,
        window: evalRes.window_state,
        athlete: evalRes.athlete || null,
      };
      throw err;
    }

    // Duplicate scan idempotency: show original check-in timestamp without incrementing count!
    if (evalRes.already_checked_in && evalRes.existing_checkin) {
      return {
        ok: true,
        already_checked_in: true,
        checkin: evalRes.existing_checkin,
        athlete: evalRes.athlete,
        faculty: evalRes.faculty,
        message: `นักกีฬารายงานตัวสำหรับคู่ ${match.match_code} ไปแล้วเมื่อ ${evalRes.existing_checkin.checked_in_at} (ไม่เพิ่มยอดซ้ำ)`,
      };
    }

    if ((body.expected_lineup_version != null && Number(body.expected_lineup_version) !== evalRes.lineup_version) ||
        (body.expected_roster_version != null && Number(body.expected_roster_version) !== evalRes.roster_version)) {
      throw Object.assign(new Error('รายชื่อเปลี่ยนระหว่างตรวจ กรุณาสแกนหรือตรวจรหัสอีกครั้ง'), {statusCode:409});
    }
    const now = new Date().toISOString();
    const nowBkk = toBangkokIso(new Date());
    const checkinId = `chk-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const note = String(body.note || (method === 'manual_student_id' ? 'ตรวจรหัสนักศึกษาและหลักฐานตัวจริงด้วยตนเอง' : 'ตรวจบัตร QR และเทียบตัวจริงหน้าสนามแล้ว')).trim();

    let savedRow;
    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO match_checkins (id, edition_id, match_id, person_id, athlete_id, faculty_id, pass_id, pass_version, lineup_role, roster_version, lineup_version, method, checked_in_by, checked_in_by_name, checked_in_at, note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        checkinId,
        match.edition_id,
        match.id,
        evalRes.person.id,
        evalRes.athlete.id,
        evalRes.athlete.faculty_id,
        evalRes.pass?.id || null,
        evalRes.pass?.pass_version || null,
        evalRes.lineup_role || 'starter',
        evalRes.roster_version || 1,
        evalRes.lineup_version || 0,
        method,
        user.id,
        user.full_name,
        nowBkk,
        note
      );

      updateMatchCheckinSummaryJson(db, match.id);

      createAthleteNotification(db, {
        edition_id: match.edition_id,
        person_id: evalRes.person.id,
        athlete_id: evalRes.athlete.id,
        kind: 'checked_in',
        title: `รายงานตัวสำเร็จ: คู่ ${match.match_code}`,
        message: `${match.category_name} (${match.venue_name || '-'}) · บันทึกเวลา ${nowBkk.slice(11, 16)} น. โดย ${user.full_name}`,
        match_id: match.id,
      });

      // NEVER log qr_token in audit_logs!
      logAudit(db, user, 'match.checkin_confirm', 'match_checkin', checkinId, null, {
        match_id: match.id,
        athlete_id: evalRes.athlete.id,
        faculty_id: evalRes.athlete.faculty_id,
        method,
        roster_version: evalRes.roster_version,
        lineup_version: evalRes.lineup_version,
        lineup_role: evalRes.lineup_role,
      }, note);
      db.exec('COMMIT');
      savedRow = db.prepare('SELECT * FROM match_checkins WHERE id = ?').get(checkinId);
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      // Race-safe duplicate check
      const dup = db.prepare('SELECT * FROM match_checkins WHERE match_id = ? AND person_id = ?').get(match.id, evalRes.person.id);
      if (dup) {
        return {
          ok: true,
          already_checked_in: true,
          checkin: dup,
          athlete: evalRes.athlete,
          faculty: evalRes.faculty,
          message: `นักกีฬารายงานตัวสำหรับคู่ ${match.match_code} ไปแล้วเมื่อ ${dup.checked_in_at} (ไม่เพิ่มยอดซ้ำ)`,
        };
      }
      throw e;
    }

    // Minimal non-PII SSE broadcast!
    broadcast('update', { scope: 'checkins', match_id: match.id });
    return {
      ok: true,
      already_checked_in: false,
      checkin: savedRow,
      athlete: evalRes.athlete,
      faculty: evalRes.faculty,
      message: `ยืนยันรายงานตัว ${evalRes.athlete.full_name} สำเร็จ`,
    };
  });

  // ======================== 5. LIVE CHECK-IN TRACKER (LIVE-01) ========================
  router.get('/api/checkin-live', ({ user, query }) => {
    requireRoles(user, ['club', 'field_staff', 'sports_lead', 'director', 'president', 'admin_year'], 'บทบาทนี้ไม่มีสิทธิ์เปิดหน้าติดตามการเช็กอิน');

    let sql = `
      SELECT m.*, c.full_name AS category_name, c.sport_id, s.name AS sport_name, v.name AS venue_name,
             fh.short_name AS home_short, fh.color_name AS home_color_name, fh.color_hex AS home_color_hex,
             fa.short_name AS away_short, fa.color_name AS away_color_name, fa.color_hex AS away_color_hex
      FROM matches m
      JOIN categories c ON c.id = m.category_id
      JOIN sports s ON s.id = c.sport_id
      LEFT JOIN venues v ON v.id = m.venue_id
      LEFT JOIN faculties fh ON fh.id = m.home_faculty_id
      LEFT JOIN faculties fa ON fa.id = m.away_faculty_id
      WHERE m.home_faculty_id IS NOT NULL AND m.away_faculty_id IS NOT NULL
    `;
    const params = [];

    if (query.match_id) {
      const target = db.prepare('SELECT * FROM matches WHERE id = ?').get(query.match_id);
      if (!target) {
        const err = new Error('ไม่พบคู่แข่งขันที่ระบุ');
        err.statusCode = 404;
        throw err;
      }
      if (user.role === 'club' && target.home_faculty_id !== user.faculty_id && target.away_faculty_id !== user.faculty_id) {
        const err = new Error('สโมสรคณะไม่สามารถดูข้อมูลเช็กอินของคู่แข่งที่ไม่มีคณะของตนเองได้');
        err.statusCode = 403;
        throw err;
      }
      assertFieldVenueScope(user, target.venue_id, 'ติดตามการเช็กอิน');
      sql += ' AND m.id = ?';
      params.push(query.match_id);
    }

    if (user.role === 'club') {
      sql += " AND m.schedule_status = 'published' AND (m.home_faculty_id = ? OR m.away_faculty_id = ?)";
      params.push(user.faculty_id, user.faculty_id);
    } else if (user.role === 'field_staff' && user.venue_scope) {
      sql += ' AND m.venue_id = ?';
      params.push(user.venue_scope);
    }

    if (query.date) {
      sql += ' AND m.match_date = ?';
      params.push(query.date);
    }

    sql += ' ORDER BY m.match_date ASC, m.start_time ASC, m.id ASC';
    const rows = db.prepare(sql).all(...params);

    const items = rows.map((m) => {
      const windowState = getMatchWindowState(db, m);
      if (user.role === 'club') {
        const mySide = buildSideLineupAndCheckin(db, m, user.faculty_id);
        const oppShort = m.home_faculty_id === user.faculty_id ? m.away_short : m.home_short;
        const oppColor = m.home_faculty_id === user.faculty_id ? m.away_color_hex : m.home_color_hex;
        return {
          match_id: m.id,
          match_code: m.match_code,
          category_id: m.category_id,
          category_name: m.category_name,
          sport_name: m.sport_name,
          round_name: m.round_name,
          match_date: m.match_date,
          start_time: m.start_time,
          end_time: m.end_time,
          venue_name: m.venue_name,
          court_no: m.court_no,
          status: m.status,
          result_status: m.result_status,
          opponent_short: oppShort,
          opponent_color_hex: oppColor,
          window: windowState,
          my_side: mySide,
          copy_message: buildClubCopyMessage(m, windowState, mySide),
        };
      }

      const homeSide = buildSideLineupAndCheckin(db, m, m.home_faculty_id);
      const awaySide = buildSideLineupAndCheckin(db, m, m.away_faculty_id);
      return {
        match_id: m.id,
        match_code: m.match_code,
        category_id: m.category_id,
        category_name: m.category_name,
        sport_name: m.sport_name,
        round_name: m.round_name,
        match_date: m.match_date,
        start_time: m.start_time,
        end_time: m.end_time,
        venue_id: m.venue_id,
        venue_name: m.venue_name,
        court_no: m.court_no,
        status: m.status,
        result_status: m.result_status,
        window: windowState,
        home_side: homeSide,
        away_side: awaySide,
      };
    });

    const dates = [...new Set(items.map((i) => i.match_date).filter(Boolean))].sort();
    return {
      role: user.role,
      server_time: toBangkokIso(new Date()),
      dates,
      matches: items,
    };
  });
}

module.exports = { registerPassRoutes };

})();modules["routes/passes"]=module.exports;}

{const module={};(function(){
'use strict';

const crypto = require('node:crypto');
const {
  SESSION_TTL_MS,
  toBangkokIso,
  parseTimestampMs,
  verifyAccessCodeHash,
  hashSessionToken,
  generateSessionToken,
  getApprovedCategoriesForAthlete,
  getMatchWindowState,
} = require('../services/passes');

const PORTAL_COOKIE_NAME = 'ck_athlete_session';

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
}

function buildCookieHeader(value, maxAgeSeconds) {
  return `${PORTAL_COOKIE_NAME}=${encodeURIComponent(value)}; HttpOnly; Path=/api/portal; SameSite=Strict; Max-Age=${maxAgeSeconds}`;
}

function resolveAthleteSession(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[PORTAL_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  const nowIso = new Date().toISOString();
  const sess = db.prepare(`
    SELECT s.*, p.status AS pass_status, p.portal_token, p.qr_token, p.pass_version, p.expires_at AS pass_expires_at,
           p.issued_at AS pass_issued_at, p.revoked_reason AS pass_revoked_reason,
           a.student_id, a.full_name, a.faculty_id, a.year_level, a.photo_status, a.edition_id,
           f.name AS faculty_name, f.short_name AS faculty_short, f.color_name, f.color_hex
    FROM athlete_sessions s
    JOIN passes p ON p.id = s.pass_id
    JOIN athletes a ON a.id = s.athlete_id
    JOIN faculties f ON f.id = a.faculty_id
    WHERE s.session_token_hash = ? AND s.revoked_at IS NULL
  `).get(tokenHash);

  if (!sess) return null;
  const sessExpMs = parseTimestampMs(sess.expires_at);
  const passExpMs = parseTimestampMs(sess.pass_expires_at);
  const nowMs = Date.now();

  if ((sessExpMs !== null && sessExpMs <= nowMs) || sess.pass_status === 'revoked' || (passExpMs !== null && passExpMs <= nowMs)) {
    db.prepare('UPDATE athlete_sessions SET revoked_at = ? WHERE id = ?').run(nowIso, sess.id);
    return null;
  }

  db.prepare('UPDATE athlete_sessions SET last_seen_at = ? WHERE id = ?').run(nowIso, sess.id);
  return sess;
}

function buildPortalPayload(db, sess) {
  const edition = db.prepare('SELECT id, name, year_be, final_day FROM editions WHERE id = ?').get(sess.edition_id);
  const approvedCats = getApprovedCategoriesForAthlete(db, sess.athlete_id);
  const approvedCatIds = approvedCats.map((c) => c.category_id);

  // Schedule: all published matches for this athlete's approved categories where their faculty is playing
  let schedule = [];
  let results = [];
  if (approvedCatIds.length > 0) {
    const placeholders = approvedCatIds.map(() => '?').join(',');
    const matches = db.prepare(`
      SELECT m.*, c.full_name AS category_name, c.sport_id, s.name AS sport_name, s.score_unit,
             v.name AS venue_name,
             fh.short_name AS home_short, fh.color_name AS home_color_name, fh.color_hex AS home_color_hex,
             fa.short_name AS away_short, fa.color_name AS away_color_name, fa.color_hex AS away_color_hex
      FROM matches m
      JOIN categories c ON c.id = m.category_id
      JOIN sports s ON s.id = c.sport_id
      LEFT JOIN venues v ON v.id = m.venue_id
      LEFT JOIN faculties fh ON fh.id = m.home_faculty_id
      LEFT JOIN faculties fa ON fa.id = m.away_faculty_id
      WHERE m.edition_id = ?
        AND m.schedule_status = 'published'
        AND m.category_id IN (${placeholders})
        AND (m.home_faculty_id = ? OR m.away_faculty_id = ?)
      ORDER BY m.match_date ASC, m.start_time ASC, m.round_order ASC
    `).all(sess.edition_id, ...approvedCatIds, sess.faculty_id, sess.faculty_id);

    const lineupStmt = db.prepare('SELECT * FROM match_lineups WHERE match_id = ? AND faculty_id = ?');
    const entryStmt = db.prepare('SELECT * FROM match_lineup_entries WHERE lineup_id = ? AND athlete_id = ?');
    const entriesCountStmt = db.prepare('SELECT COUNT(*) AS cnt FROM match_lineup_entries WHERE lineup_id = ?');
    const checkinStmt = db.prepare('SELECT id, checked_in_at, method, lineup_role FROM match_checkins WHERE match_id = ? AND person_id = ?');

    for (const m of matches) {
      const winState = getMatchWindowState(db, m);
      const lineup = lineupStmt.get(m.id, sess.faculty_id);
      let myRole = 'approved_roster';
      let lineupStatus = 'not_prepared';
      if (lineup) {
        lineupStatus = lineup.status;
        const cnt = entriesCountStmt.get(lineup.id).cnt;
        const entry = entryStmt.get(lineup.id, sess.athlete_id);
        if (entry) {
          myRole = entry.role_type;
        } else if (cnt > 0) {
          myRole = 'not_selected';
        }
      }
      const myCheckin = checkinStmt.get(m.id, sess.person_id);
      const isHome = m.home_faculty_id === sess.faculty_id;
      const opponentShort = isHome ? m.away_short : m.home_short;
      const opponentColorHex = isHome ? m.away_color_hex : m.home_color_hex;
      const opponentColorName = isHome ? m.away_color_name : m.home_color_name;

      schedule.push({
        match_id: m.id,
        match_code: m.match_code,
        category_id: m.category_id,
        category_name: m.category_name,
        sport_name: m.sport_name,
        round_name: m.round_name,
        round_order: m.round_order,
        match_date: m.match_date,
        start_time: m.start_time,
        end_time: m.end_time,
        venue_name: m.venue_name || '-',
        court_no: m.court_no || 1,
        opponent_short: opponentShort || 'รอผลรอบก่อนหน้า',
        opponent_color_name: opponentColorName || '',
        opponent_color_hex: opponentColorHex || '#6b7280',
        match_status: m.status,
        my_role: myRole,
        lineup_status: lineupStatus,
        window: {
          open_at: winState?.open_at || null,
          close_at: winState?.close_at || null,
          effective_status: winState?.effective_status || 'unscheduled',
          status_label: winState?.status_label || '-',
          is_open: Boolean(winState?.is_open),
          is_override: Boolean(winState?.is_override),
        },
        my_checkin: myCheckin
          ? {
              checked_in: true,
              checked_in_at: myCheckin.checked_in_at,
              method: myCheckin.method,
              lineup_role: myCheckin.lineup_role,
            }
          : { checked_in: false, checked_in_at: null, method: null, lineup_role: null },
      });

      // PORTAL-02: Official Results ONLY (result_status === 'approved' AND NOT frozen!)
      if (m.result_status === 'approved' && !m.is_frozen) {
        const won = m.winner_faculty_id === sess.faculty_id;
        let medal = null;
        if (m.round_order === 4) {
          medal = won ? 'ทอง' : 'เงิน';
        } else if (m.round_order === 3 && won) {
          medal = 'ทองแดง';
        }
        results.push({
          match_id: m.id,
          match_code: m.match_code,
          category_id: m.category_id,
          category_name: m.category_name,
          sport_name: m.sport_name,
          round_name: m.round_name,
          round_order: m.round_order,
          match_date: m.match_date,
          home_short: m.home_short,
          home_color_hex: m.home_color_hex,
          away_short: m.away_short,
          away_color_hex: m.away_color_hex,
          home_score: m.home_score,
          away_score: m.away_score,
          score_unit: m.score_unit,
          outcome: won ? 'won' : 'lost',
          medal,
          result_version: m.result_version,
          approved_at: m.approved_at,
        });
      }
    }
  }

  // Surface a newly opened automatic window once per person, even if the portal
  // was closed at opening time. The event key changes when the window moves.
  for (const m of schedule) {
    if (!m.window.is_open || m.window.is_override || m.my_checkin.checked_in ||
        m.my_role === 'not_selected' || m.match_status === 'finished') continue;
    const key = crypto.createHash('sha256').update(JSON.stringify([sess.person_id,m.match_id,m.window.open_at])).digest('hex');
    db.prepare(`INSERT OR IGNORE INTO athlete_notifications
      (id,edition_id,person_id,athlete_id,kind,title,message,match_id,is_read,created_at)
      VALUES (?,?,?,?,'checkin_opened',?,?,?,0,?)`).run(
      'window-' + key, sess.edition_id, sess.person_id, sess.athlete_id,
      'เปิดรับเช็กอินแล้ว คู่ ' + m.match_code,
      'แสดงบัตรที่ ' + m.venue_name + ' ก่อน ' + m.window.close_at.slice(11,16) + ' น.',
      m.match_id, new Date().toISOString());
  }

  const notifications = db.prepare(`
    SELECT id, kind, title, message, match_id, is_read, created_at
    FROM athlete_notifications
    WHERE person_id = ?
    ORDER BY created_at DESC
    LIMIT 40
  `).all(sess.person_id);

  return {
    authenticated: true,
    server_time: toBangkokIso(new Date()),
    edition_name: edition?.name || 'ชงโคเกมส์ 2569',
    pass: {
      id: sess.pass_id,
      status: sess.pass_status,
      pass_version: sess.pass_version,
      qr_token: sess.pass_status === 'active' ? sess.qr_token : null,
      issued_at: sess.pass_issued_at,
      expires_at: sess.pass_expires_at,
      revoked_reason: sess.pass_revoked_reason,
      full_name: sess.full_name,
      student_id: sess.student_id,
      faculty_id: sess.faculty_id,
      faculty_name: sess.faculty_name,
      faculty_short: sess.faculty_short,
      color_name: sess.color_name,
      color_hex: sess.color_hex,
      year_level: sess.year_level,
      photo_status: sess.photo_status,
      approved_categories: approvedCats.map((c) => ({
        category_id: c.category_id,
        category_name: c.category_name,
        sport_id: c.sport_id,
        sport_name: c.sport_name,
      })),
    },
    schedule,
    results,
    notifications,
    unread_count: notifications.filter((n) => !n.is_read).length,
  };
}

/**
 * Handle isolated /api/portal/* endpoints (completely separate from staff /api and SSE).
 * Returns true if handled, false otherwise.
 */
async function handlePortalRequest(req, res, pathname, query, readJsonBody, sendJson, db) {
  if (!pathname.startsWith('/api/portal/')) return false;

  // 1. GET /api/portal/session (checks cookie session or link validity WITHOUT leaking any personal data before verification!)
  if (req.method === 'GET' && pathname === '/api/portal/session') {
    const edition = db.prepare('SELECT name FROM editions LIMIT 1').get();
    const sess = resolveAthleteSession(db, req);
    const tokenParam = query.t ? String(query.t).trim() : '';

    if (sess && (!tokenParam || tokenParam === sess.portal_token)) {
      sendJson(res, 200, buildPortalPayload(db, sess));
      return true;
    }

    // Unauthenticated (or opening a different link than existing session): NEVER leak athlete name, student_id, QR, or schedule!
    if (!tokenParam) {
      sendJson(res, 200, {
        authenticated: false,
        edition_name: edition?.name || 'ชงโคเกมส์ 2569',
        link_valid: false,
        link_status: 'missing_link',
        message: 'กรุณาเปิดผ่านลิงก์ส่วนตัวที่ได้รับจากสโมสรคณะ',
      });
      return true;
    }

    const pass = db.prepare('SELECT id, status, expires_at FROM passes WHERE portal_token = ?').get(tokenParam);
    if (!pass) {
      sendJson(res, 200, {
        authenticated: false,
        edition_name: edition?.name || 'ชงโคเกมส์ 2569',
        link_valid: false,
        link_status: 'invalid',
        message: 'ลิงก์เปิดบัตรไม่ถูกต้องหรือหมดอายุแล้ว',
      });
      return true;
    }

    const expMs = parseTimestampMs(pass.expires_at);
    if (pass.status === 'revoked') {
      sendJson(res, 200, {
        authenticated: false,
        edition_name: edition?.name || 'ชงโคเกมส์ 2569',
        link_valid: false,
        link_status: 'revoked',
        message: 'บัตรนี้ถูกยกเลิกหรือออกบัตรใหม่แล้ว กรุณาขอลิงก์และรหัสล่าสุดจากสโมสรคณะ',
      });
      return true;
    }
    if (pass.status === 'suspended') {
      sendJson(res, 200, {
        authenticated: false,
        edition_name: edition?.name || 'ชงโคเกมส์ 2569',
        link_valid: false,
        link_status: 'suspended',
        message: 'บัตรนี้ถูกระงับสิทธิ์ชั่วคราวเนื่องจากไม่มีรายการแข่งขันที่อนุมัติแล้ว',
      });
      return true;
    }
    if (expMs !== null && expMs <= Date.now()) {
      sendJson(res, 200, {
        authenticated: false,
        edition_name: edition?.name || 'ชงโคเกมส์ 2569',
        link_valid: false,
        link_status: 'expired',
        message: 'บัตรนักกีฬาหมดอายุแล้ว',
      });
      return true;
    }

    sendJson(res, 200, {
      authenticated: false,
      edition_name: edition?.name || 'ชงโคเกมส์ 2569',
      link_valid: true,
      link_status: 'needs_code',
      message: 'กรุณากรอกรหัสเปิดบัตร 6 หลักที่ได้รับจากสโมสรคณะ',
    });
    return true;
  }

  // 2. POST /api/portal/verify (verify 6-digit one-time code -> issue HttpOnly device session cookie)
  if (req.method === 'POST' && pathname === '/api/portal/verify') {
    const body = await readJsonBody(req);
    const portalToken = String(body.portal_token || '').trim();
    const accessCode = String(body.access_code || '').trim();
    if (!portalToken || !/^\d{6}$/.test(accessCode)) {
      sendJson(res, 400, { error: 'กรุณาระบุลิงก์เปิดบัตรและรหัสตัวเลข 6 หลักให้ถูกต้อง' });
      return true;
    }

    const pass = db.prepare('SELECT * FROM passes WHERE portal_token = ?').get(portalToken);
    if (!pass) {
      sendJson(res, 404, { error: 'ลิงก์เปิดบัตรไม่ถูกต้อง' });
      return true;
    }
    if (pass.status === 'revoked') {
      sendJson(res, 403, { error: 'บัตรนี้ถูกยกเลิกหรือออกบัตรใหม่แล้ว กรุณาขอลิงก์และรหัสใหม่จากสโมสรคณะ' });
      return true;
    }
    if (pass.status === 'suspended') {
      sendJson(res, 403, { error: 'บัตรนี้ถูกระงับสิทธิ์ชั่วคราวเนื่องจากไม่มีรายการแข่งขันที่อนุมัติแล้ว' });
      return true;
    }
    const passExpMs = parseTimestampMs(pass.expires_at);
    if (passExpMs !== null && passExpMs <= Date.now()) {
      sendJson(res, 403, { error: 'บัตรนักกีฬาหมดอายุแล้ว' });
      return true;
    }

    const codeRow = db.prepare(`
      SELECT * FROM pass_access_codes
      WHERE pass_id = ? AND used_at IS NULL AND invalidated_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1
    `).get(pass.id);

    if (!codeRow) {
      sendJson(res, 401, { error: 'รหัสเปิดบัตรนี้ถูกใช้งานแล้วหรือยังไม่ได้ออกรหัส กรุณาขอรหัสใหม่จากสโมสรคณะ' });
      return true;
    }

    const codeExpMs = parseTimestampMs(codeRow.expires_at);
    if (codeExpMs !== null && codeExpMs <= Date.now()) {
      sendJson(res, 401, { error: 'รหัสเปิดบัตรหมดอายุแล้ว กรุณาขอรหัสใหม่จากสโมสรคณะ' });
      return true;
    }

    if (codeRow.attempts >= codeRow.max_attempts) {
      sendJson(res, 429, { error: 'ใส่รหัสเปิดบัตรผิดเกินจำนวนครั้งที่กำหนด กรุณาขอรหัสใหม่จากสโมสรคณะ' });
      return true;
    }

    const matched = verifyAccessCodeHash(accessCode, codeRow.code_salt, codeRow.code_hash);
    if (!matched) {
      const nextAttempts = codeRow.attempts + 1;
      db.prepare('UPDATE pass_access_codes SET attempts = ? WHERE id = ?').run(nextAttempts, codeRow.id);
      const remaining = Math.max(0, codeRow.max_attempts - nextAttempts);
      if (remaining === 0) {
        sendJson(res, 429, { error: 'ใส่รหัสเปิดบัตรผิดเกินจำนวนครั้งที่กำหนด รหัสนี้ถูกล็อกแล้ว กรุณาขอรหัสใหม่จากสโมสรคณะ', remaining_attempts: 0 });
      } else {
        sendJson(res, 401, { error: `รหัสเปิดบัตรไม่ถูกต้อง (เหลือโอกาสอีก ${remaining} ครั้ง)`, remaining_attempts: remaining });
      }
      return true;
    }

    // Success: mark code single-use & create HttpOnly session
    const nowIso = new Date().toISOString();
    const rawSessionToken = generateSessionToken();
    const sessionHash = hashSessionToken(rawSessionToken);
    const sessionId = `asess-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const sessExpiresAt = toBangkokIso(new Date(Date.now() + SESSION_TTL_MS));
    const ua = String(req.headers['user-agent'] || '').slice(0, 80);

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE pass_access_codes SET used_at = ? WHERE id = ?').run(nowIso, codeRow.id);
      db.prepare(`
        INSERT INTO athlete_sessions (id, session_token_hash, pass_id, person_id, athlete_id, device_label, created_at, last_seen_at, expires_at, revoked_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `).run(sessionId, sessionHash, pass.id, pass.person_id, pass.athlete_id, ua, nowIso, nowIso, sessExpiresAt);
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }

    const fakeReq = { headers: { cookie: `${PORTAL_COOKIE_NAME}=${encodeURIComponent(rawSessionToken)}` } };
    const sess = resolveAthleteSession(db, fakeReq);
    sendJson(res, 200, buildPortalPayload(db, sess), {
      'Set-Cookie': buildCookieHeader(rawSessionToken, Math.floor(SESSION_TTL_MS / 1000)),
    });
    return true;
  }

  // 3. POST /api/portal/logout
  if (req.method === 'POST' && pathname === '/api/portal/logout') {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[PORTAL_COOKIE_NAME];
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken);
      db.prepare('UPDATE athlete_sessions SET revoked_at = ? WHERE session_token_hash = ? AND revoked_at IS NULL').run(
        new Date().toISOString(), tokenHash
      );
    }
    sendJson(res, 200, { ok: true, authenticated: false }, {
      'Set-Cookie': buildCookieHeader('', 0),
    });
    return true;
  }

  // 4. GET /api/portal/me (strict session-only single-person portal payload)
  if (req.method === 'GET' && pathname === '/api/portal/me') {
    const sess = resolveAthleteSession(db, req);
    if (!sess) {
      sendJson(res, 401, { error: 'สิทธิ์การใช้งานบนเครื่องนี้หมดอายุหรือถูกยกเลิก กรุณาเปิดผ่านลิงก์และรหัสล่าสุดจากสโมสรคณะ' }, {
        'Set-Cookie': buildCookieHeader('', 0),
      });
      return true;
    }
    sendJson(res, 200, buildPortalPayload(db, sess));
    return true;
  }

  // 5. POST /api/portal/notifications/read-all
  if (req.method === 'POST' && pathname === '/api/portal/notifications/read-all') {
    const sess = resolveAthleteSession(db, req);
    if (!sess) {
      sendJson(res, 401, { error: 'กรุณายืนยันเปิดบัตรก่อนดำเนินการ' });
      return true;
    }
    db.prepare('UPDATE athlete_notifications SET is_read = 1 WHERE person_id = ?').run(sess.person_id);
    sendJson(res, 200, { ok: true });
    return true;
  }

  // 6. POST /api/portal/notifications/:id/read
  const readMatch = req.method === 'POST' && pathname.match(/^\/api\/portal\/notifications\/([^/]+)\/read$/);
  if (readMatch) {
    const sess = resolveAthleteSession(db, req);
    if (!sess) {
      sendJson(res, 401, { error: 'กรุณายืนยันเปิดบัตรก่อนดำเนินการ' });
      return true;
    }
    const notifId = decodeURIComponent(readMatch[1]);
    const row = db.prepare('SELECT * FROM athlete_notifications WHERE id = ?').get(notifId);
    if (!row || row.person_id !== sess.person_id) {
      sendJson(res, 404, { error: 'ไม่พบการแจ้งเตือนที่ระบุ' });
      return true;
    }
    db.prepare('UPDATE athlete_notifications SET is_read = 1 WHERE id = ?').run(notifId);
    sendJson(res, 200, { ok: true });
    return true;
  }

  sendJson(res, 404, { error: 'ไม่พบเส้นทาง Portal API ที่ร้องขอ' });
  return true;
}

module.exports = { handlePortalRequest, PORTAL_COOKIE_NAME };

})();modules["routes/portal"]=module.exports;}
// Keep the original v1 key so existing browser demos upgrade in place.
const SQL=await window.initSqlJs({locateFile:f=>new URL('../'+f,import.meta.url).href});
const key='ck69-demo-v1', deviceKey=key+'-portal';
let raw,version,dirty=false;
const db={
  exec(sql){raw.run(sql)},
  prepare(sql){return {
    all(...args) {
      const q=raw.prepare(sql);
      try{
        q.bind(args.map(x=>x??null));
        const rows=[];
        while(q.step())rows.push(q.getAsObject());
        return rows;
      }finally{q.free()}
    },
    get(...args){return this.all(...args)[0]},
    run(...args){
      raw.run(sql,args.map(x=>x??null));
      const changes=raw.getRowsModified();
      if(changes && !sql.includes('SET last_seen_at =')) dirty=true;
      return {changes,lastInsertRowid:raw.exec('SELECT last_insert_rowid()')[0].values[0][0]};
    }
  }}
};
function save(){
  if(localStorage.getItem(key)!==version)throw Error('ข้อมูลเปลี่ยนในอีกแท็บ กรุณาโหลดใหม่');
  const bytes=raw.export();
  let s='';
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const encoded=btoa(s);
  localStorage.setItem(key,encoded);
  version=encoded;dirty=false;
  raw.run('PRAGMA foreign_keys=ON');
}
function refresh(){
  const data=localStorage.getItem(key);
  if(raw&&version===data)return;
  raw?.close();raw=null;
  raw=new SQL.Database(data?Uint8Array.from(atob(data),c=>c.charCodeAt(0)):undefined);
  raw.run('PRAGMA foreign_keys=ON');
  version=data;dirty=false;
  if(!data||!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='passes'").get()){
    require('db/schema').initSchema(db);
    require('db/seed').seedIfEmpty(db);
    require('services/passes').ensureV11Migration(db);
    save();
  }
}
const routes=[];
const router={get:(p,h)=>routes.push(['GET',p.split('/'),h]),post:(p,h)=>routes.push(['POST',p.split('/'),h])};
for(const name of ['Core','Competition','Operations','Pass']){
  const file=name==='Pass'?'passes':name.toLowerCase();
  require('routes/'+file)['register'+name+'Routes'](router,{db,broadcast(){}});
}
// Serialize writes between tabs, including one-use code verification and QR scans.
let serial=Promise.resolve();
function withDatabase(fn){
  const run=async()=>{
    try{refresh();return await fn()}
    catch(e){version=undefined;e.status=e.statusCode||e.status;throw e}
  };
  if(navigator.locks)return navigator.locks.request(key,run);
  const next=serial.then(run,run);serial=next.catch(()=>{});return next;
}
function call(method,path,body={}){
  const role=activeUserId;
  return withDatabase(async()=>{
    const u=new URL(path,location.href),parts=u.pathname.split('/');
    for(const [m,pattern,h] of routes){
      const params={};
      if(m!==method||parts.length!==pattern.length||!pattern.every((v,i)=>v.startsWith(':')?(params[v.slice(1)]=decodeURIComponent(parts[i]),true):v===parts[i]))continue;
      const user=require('auth').resolveUser(db,{headers:{'x-demo-user-id':role}});
      const result=await h({params,user,body,query:Object.fromEntries(u.searchParams)});
      if(dirty||method==='POST')save();
      if(method==='POST')notifyOtherTabs(path);
      return result;
    }
    throw Error(path);
  });
}
export const apiGet=path=>call('GET',path);
export const apiPost=(path,body)=>call('POST',path,body);

// Local demonstration only. This is browser storage, not a server login or shared session.
export function portalFetch(path,opts={}){
  return withDatabase(async()=>{
    const uri=new URL(path,location.href);
    const req={method:opts.method||'GET',headers:{cookie:localStorage.getItem(deviceKey)||'','user-agent':navigator.userAgent}};
    let result,cookie;
    function respond(_,status,data,headers={}){
      result={status,ok:status>=200&&status<300,data};
      cookie=headers['Set-Cookie']?.split(';')[0];
    }
    await require('routes/portal').handlePortalRequest(req,{},uri.pathname,Object.fromEntries(uri.searchParams),
      async()=>JSON.parse(opts.body||'{}'),respond,db);
    if(dirty)save();
    if(cookie!==undefined){
      if(cookie.endsWith('='))localStorage.removeItem(deviceKey);
      else localStorage.setItem(deviceKey,cookie);
    }
    if(req.method==='POST')notifyOtherTabs('portal');
    return result;
  });
}
