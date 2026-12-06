const TA_RE = /[\u0B80-\u0BFF]/;

function splitBi(raw) {
  const s = String(raw == null ? '' : raw).replace(/\r/g, '').trim();
  if (!s) return { en: '', ta: '' };
  if (!TA_RE.test(s)) return { en: s, ta: '' };
  const re = /\s\/\s/g;
  let m;
  while ((m = re.exec(s))) {
    const left = s.slice(0, m.index);
    const right = s.slice(m.index + m[0].length);
    if (TA_RE.test(right.slice(0, 3)) && !TA_RE.test(left)) {
      return { en: left.trim(), ta: right.trim() };
    }
  }
  return { en: '', ta: s };
}

function parseKey(key, status) {
  const k = String(key || '').toUpperCase().trim();
  const all = k === 'ALL' || /^dropped/i.test(String(status || ''));
  const keys = k.split(/[\/,\s&]+/).filter((x) => /^[A-D]$/.test(x));
  return { all, keys };
}

// [micro-topic label pattern, question text pattern]
const RULES = [
  [/Indus|சிந்து/, /indus|harappa|mohenjo|சிந்து|ஹரப்/i],
  [/Guptas|குப்தர்/, /gupta|குப்த/i],
  [/Delhi|முகலாய|Mughal/, /sultan|mughal|akbar|babur|aurangzeb|சுல்தான|முகலாய|அக்பர்|பாபர்/i],
  [/Vedic|வேத/, /vedic|buddh|jain|mahavira|வேத|பௌத்த|சமண/i],
  [/Cheras|தென்னிந்திய/, /chola|pandya|chera|pallava|nayak|சோழ|பாண்டிய|சேர|பல்லவ|நாயக்/i],
  [/Thirukkural|திருக்குறள்/, /kural|valluvar|குறள்|வள்ளுவர்/i],
  [/National Movement|INM/, /gandhi|congress|swadeshi|quit india|freedom|காந்தி|காங்கிரஸ்|சுதந்திர/i],
  [/அரசியலமைப்பு|Constitution|Fundamental/, /constitution|fundamental|amendment|அரசியலமைப்பு|அடிப்படை உரிமை|திருத்த/i],
  [/President|மத்திய/, /president|prime minister|parliament|governor|குடியரசுத் தலைவர்|பிரதமர்|ஆளுநர்|நாடாளுமன்ற/i],
  [/நீதித்துறை|Judiciary/, /supreme court|high court|panchayat|election commission|நீதிமன்ற|பஞ்சாயத்து/i],
  [/புவியியல்|Geography/, /river|mountain|soil|climate|sanctuary|monsoon|ஆறு|மலை|காலநிலை|சரணாலய/i],
  [/Physics|இயற்பியல்/, /light|heat|electric|velocity|sound|magnet|ஒளி|வெப்ப|மின்|ஒலி/i],
  [/Chemistry|வேதியியல்/, /acid|salt|alloy|fertili|அமில|உலோக|உரம்/i],
  [/Biology|உயிரியல்/, /cell|plant|disease|vitamin|blood|bacteria|செல்|தாவர|நோய்|வைட்டமின்|இரத்த/i],
  [/ஐந்தாண்டு|NITI/, /five year|niti|bank|tax|gdp|budget|ஐந்தாண்டு|வங்கி|வரி/i],
  [/Simple & Compound/, /simple interest|compound interest|தனிவட்டி|கூட்டு வட்டி/i],
  [/Percentage/, /percent|profit|loss|ratio|சதவீத|இலாப|நட்ட/i],
  [/LCM/, /lcm|hcf|simplif|மீ\.பொ\.வ|ம\.சி\.ம/i],
  [/Mensuration/, /area|volume|perimeter|triangle|circle|பரப்பு|கன|சுற்றளவு/i],
  [/Time & Work/, /pipe|cistern|work|குழாய்|தொட்டி/i],
  [/Logical/, /series|coding|probability|odd one|தொடர்வரிசை|நிகழ்தகவு/i],
  [/பாரதி/, /பாரதி|பாரதிதாசன்|கவிமணி|bharathi/i],
  [/சங்க/, /புறநானூறு|அகநானூறு|குறுந்தொகை|நற்றிணை|சங்க/i],
  [/பக்தி/, /தேவாரம்|திருவாசகம்|பிரபந்த|பள்ளு|தூது|பரணி/i],
  [/காப்பிய/, /சிலப்பதிகாரம்|மணிமேகலை|சீவக|காப்பிய/i],
  [/பதினெண்/, /நாலடியார்|பழமொழி|ஆத்திசூடி|கொன்றை/i],
  [/உரைநடை|இதழ்/, /இதழ்|உரைநடை|பத்திரிகை|மொழிப்பெயர்/i],
  [/எழுத்து|அசை/, /அசை|சீர்|தளை|தொடை|அணி|யாப்பு/i],
  [/வேர்ச்சொல்/, /வேர்ச்சொல்|வினைமுற்று|எச்சம்/i],
  [/இலக்கணக் குறிப்பு|தொகை/, /இலக்கணக் குறிப்பு|தொகை/i],
  [/பிரித்/, /பிரித்து|சேர்த்து/i],
  [/அகர வரிசை|சொற்பொருள்/, /அகர வரிசை|பொருள்|ஒலி/i],
];

function classify(text, subject, taxonomy) {
  for (const [labelRe, textRe] of RULES) {
    if (textRe.test(text)) {
      const t = taxonomy.find((x) => labelRe.test(x.micro));
      if (t) return t;
    }
  }
  const subj = String(subject || '');
  const fb = /general tamil/i.test(subj) ? /பொதுத்தமிழ்/
    : /aptitude/i.test(subj) ? /பொதுத் திறனறிவு|General Aptitude/
    : /General Studies|GK/;
  const t = taxonomy.find((x) => fb.test(x.micro));
  return t || { unit: 'Others', micro: 'Others' };
}

const nk = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

function buildQuestions(rows) {
  if (!rows.length) return { questions: [], taxonomy: [], classified: 0 };
  const map = {};
  Object.keys(rows[0]).forEach((k) => { map[nk(k)] = k; });
  const get = (r, name) => {
    const k = map[nk(name)];
    return k == null || r[k] == null ? '' : r[k];
  };

  const taxonomy = [];
  const seenT = new Set();
  rows.forEach((r) => {
    const u = String(get(r, 'Syllabus Unit')).trim();
    const m = String(get(r, 'Micro Topic')).trim();
    if (u && m && !seenT.has(u + '|' + m)) {
      seenT.add(u + '|' + m);
      taxonomy.push({ unit: u, micro: m });
    }
  });

  const seen = {};
  let classified = 0;
  const questions = [];
  rows.forEach((r) => {
    const q = splitBi(get(r, 'Question (EN / TA)'));
    if (!q.en && !q.ta) return;
    const opts = ['A', 'B', 'C', 'D'].map((L) => splitBi(get(r, 'Option ' + L)));
    const pid = String(get(r, 'Paper ID'));
    const no = String(get(r, 'Q.No')).replace(/\.0$/, '');
    let id = pid + '#' + no;
    if (seen[id]) { seen[id] += 1; id += '~' + seen[id]; } else { seen[id] = 1; }
    const subj = String(get(r, 'Subject')).trim();
    const k = parseKey(get(r, 'Correct Answer'), get(r, 'Key Status'));
    let unit = String(get(r, 'Syllabus Unit')).trim();
    let micro = String(get(r, 'Micro Topic')).trim();
    if (!unit || !micro) {
      const t = classify([q.en, q.ta, ...opts.map((o) => o.en + ' ' + o.ta)].join(' '), subj, taxonomy);
      unit = t.unit;
      micro = t.micro;
      classified += 1;
    }
    questions.push({
      id,
      year: Number(get(r, 'Year')) || 0,
      paper: pid,
      no,
      subj,
      part: /general tamil/i.test(subj) ? 'A' : 'B',
      qEn: q.en,
      qTa: q.ta,
      opts,
      keys: k.keys,
      all: k.all,
      status: String(get(r, 'Key Status')),
      marks: Number(get(r, 'Marks')) || 1.5,
      unit,
      micro,
    });
  });
  return { questions, taxonomy, classified };
}

function shuffle(arr) {
  const x = arr.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

function pct(c, n) {
  return n ? Math.round((100 * c) / n) : null;
}

function fmtTime(sec) {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}

module.exports = { splitBi, parseKey, buildQuestions, shuffle, pct, fmtTime };
