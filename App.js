import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, FlatList, TextInput, Switch,
  SafeAreaView, Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import QUESTIONS from './src/questions.json';
import { shuffle, pct, fmtTime } from './src/logic';

const LIGHT = {
  bg: '#EDF1F5', card: '#FFFFFF', text: '#10253A', mute: '#566879', acc: '#0B7A85',
  soft: '#DDF1F3', border: '#D3DCE4', ok: '#0F7A57', okSoft: '#DFF4EA',
  bad: '#B83225', badSoft: '#FBE5E2', onAcc: '#FFFFFF',
};
const DARK = {
  bg: '#0A141D', card: '#122230', text: '#E6EEF5', mute: '#8FA3B5', acc: '#3CC2CC',
  soft: '#12343B', border: '#23394A', ok: '#4AD6A0', okSoft: '#0F3326',
  bad: '#FF8A7A', badSoft: '#3B1B18', onAcc: '#05222A',
};
const SIZE_SCALE = [0.9, 1, 1.2];
const SIZE_LABEL = ['சிறியது A−', 'நடுத்தரம் A', 'பெரியது A+'];
const LANG_LABEL = { bi: 'EN + தமிழ்', ta: 'தமிழ்', en: 'English' };
const TABS = [['home', 'Home'], ['topics', 'Topics'], ['tests', 'Tests'], ['bank', 'Bank'], ['revise', 'Revise'], ['stats', 'Stats']];

const Ctx = createContext({ C: LIGHT, F: 1, lang: 'bi' });
const isCorrect = (q, L) => !!L && (q.all || q.keys.includes(L));
const ALL_YEARS = [...new Set(QUESTIONS.map((q) => q.year))].sort((a, b) => a - b);
const ALL_SUBJ = [...new Set(QUESTIONS.map((q) => q.subj))].sort();
const ALL_UNITS = [...new Set(QUESTIONS.map((q) => q.unit))].sort();

/* ---------- small UI parts ---------- */

function Txt({ children, mute, size = 14, bold, style, ...rest }) {
  const { C, F } = useContext(Ctx);
  return (
    <Text {...rest} style={[{ color: mute ? C.mute : C.text, fontSize: size * F, fontWeight: bold ? '700' : '400' }, style]}>
      {children}
    </Text>
  );
}

function Bi({ en, ta, size = 16, bold }) {
  const { C, F, lang } = useContext(Ctx);
  const main = lang === 'ta' ? (ta || en) : (en || ta);
  const sub = lang === 'bi' && en && ta ? ta : '';
  return (
    <View>
      <Text style={{ color: C.text, fontSize: size * F, lineHeight: size * F * 1.45, fontWeight: bold ? '700' : '400' }}>
        {main}
      </Text>
      {!!sub && (
        <Text style={{ color: C.mute, fontSize: (size - 1) * F, lineHeight: (size - 1) * F * 1.45, marginTop: 4 }}>
          {sub}
        </Text>
      )}
    </View>
  );
}

function Card({ children, style }) {
  const { C } = useContext(Ctx);
  return (
    <View style={[{ backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, marginBottom: 12 }, style]}>
      {children}
    </View>
  );
}

function Chip({ label, on, onPress, style }) {
  const { C, F } = useContext(Ctx);
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7}
      style={[{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 99, backgroundColor: on ? C.acc : C.soft, marginRight: 6, marginBottom: 6 }, style]}>
      <Text style={{ color: on ? C.onAcc : C.acc, fontSize: 13 * F, fontWeight: '700' }}>{label}</Text>
    </TouchableOpacity>
  );
}

function Tag({ label }) {
  const { C, F } = useContext(Ctx);
  return (
    <View style={{ paddingVertical: 3, paddingHorizontal: 9, borderRadius: 99, backgroundColor: C.soft, marginRight: 6, marginBottom: 4 }}>
      <Text style={{ color: C.acc, fontSize: 12 * F, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

function Btn({ label, onPress, primary, disabled, flex }) {
  const { C, F } = useContext(Ctx);
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.7}
      style={{
        flex: flex ? 1 : undefined, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12,
        alignItems: 'center', backgroundColor: primary ? C.acc : C.card,
        borderWidth: primary ? 0 : 1, borderColor: C.border, opacity: disabled ? 0.4 : 1,
      }}>
      <Text style={{ color: primary ? C.onAcc : C.text, fontSize: 15 * F, fontWeight: '700' }}>{label}</Text>
    </TouchableOpacity>
  );
}

function Bar({ value }) {
  const { C } = useContext(Ctx);
  const w = Math.max(0, Math.min(100, value || 0));
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: C.border, overflow: 'hidden', marginTop: 4 }}>
      <View style={{ height: 6, width: `${w}%`, backgroundColor: C.acc }} />
    </View>
  );
}

function useInputStyle() {
  const { C, F } = useContext(Ctx);
  return { borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 12, color: C.text, backgroundColor: C.card, fontSize: 15 * F, marginBottom: 10 };
}

/* ---------- Practice / Exam session ---------- */

function Session({ s, bm, notes, onBm, onNote, onRecord, onHist, onExit, onRetry }) {
  const { C, F } = useContext(Ctx);
  const exam = s.mode === 'exam';
  const n = s.list.length;
  const [i, setI] = useState(0);
  const [ans, setAns] = useState({});
  const [done, setDone] = useState(false);
  const [left, setLeft] = useState((s.mins || 30) * 60);
  const [pal, setPal] = useState(false);
  const q = s.list[i];

  const finish = () => {
    if (done) return;
    if (exam) onRecord(s.list.filter((x) => ans[x.id]).map((x) => [x, isCorrect(x, ans[x.id])]));
    const c = s.list.filter((x) => isCorrect(x, ans[x.id])).length;
    const score = s.list.reduce((t, x) => t + (isCorrect(x, ans[x.id]) ? x.marks : 0), 0);
    onHist({ d: Date.now(), t: s.title, n, c, score, mode: s.mode });
    setDone(true);
  };

  useEffect(() => {
    if (!exam || done) return;
    if (left <= 0) { finish(); return; }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left, done]);

  const pick = (L) => {
    if (done) return;
    if (!exam) {
      if (ans[q.id]) return;
      setAns((a) => ({ ...a, [q.id]: L }));
      onRecord([[q, isCorrect(q, L)]]);
    } else {
      setAns((a) => ({ ...a, [q.id]: L }));
    }
  };

  const submit = () => {
    const unanswered = s.list.filter((x) => !ans[x.id]).length;
    Alert.alert('Submit test?', `${unanswered} questions unanswered`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Submit', onPress: finish },
    ]);
  };

  const answered = Object.keys(ans).length;

  if (done) {
    const correct = s.list.filter((x) => isCorrect(x, ans[x.id]));
    const wrong = s.list.filter((x) => ans[x.id] && !isCorrect(x, ans[x.id]));
    const skipped = s.list.filter((x) => !ans[x.id] && !x.all).length;
    const score = correct.reduce((t, x) => t + x.marks, 0);
    const max = s.list.reduce((t, x) => t + x.marks, 0);
    const pa = s.list.filter((x) => x.part === 'A');
    const paScore = pa.filter((x) => isCorrect(x, ans[x.id])).reduce((t, x) => t + x.marks, 0);
    const paMax = pa.reduce((t, x) => t + x.marks, 0);
    const need = paMax * 0.4;
    const units = {};
    s.list.forEach((x) => {
      const u = units[x.unit] || (units[x.unit] = [0, 0]);
      u[1] += 1;
      if (isCorrect(x, ans[x.id])) u[0] += 1;
    });
    return (
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Txt mute>{s.title}</Txt>
        <Txt size={34} bold style={{ marginTop: 4 }}>
          {score}<Txt mute size={18}> / {max} மதிப்பெண்</Txt>
        </Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginVertical: 10 }}>
          <Tag label={`${correct.length} சரி`} />
          <Tag label={`${wrong.length} தவறு`} />
          <Tag label={`${skipped} விடுபட்டது`} />
        </View>
        {s.mock && (
          <Card style={{ backgroundColor: paScore >= need ? C.okSoft : C.badSoft }}>
            <Txt bold>Part A (General Tamil): {paScore} / {paMax}</Txt>
            <Txt size={13} style={{ marginTop: 4 }}>
              {paScore >= need ? 'தகுதி பெற்றீர்கள். Part B கணக்கில் வரும்.' : 'தகுதி இல்லை. Part B மதிப்பிடப்படாது.'} குறைந்தபட்சம் {need} (40%).
            </Txt>
          </Card>
        )}
        <Card>
          <Txt bold style={{ marginBottom: 8 }}>அலகு வாரியாக</Txt>
          {Object.entries(units).map(([u, [c, t]]) => (
            <View key={u} style={{ marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt size={13} style={{ flex: 1 }} numberOfLines={1}>{u}</Txt>
                <Txt mute size={13}>{c}/{t}</Txt>
              </View>
              <Bar value={pct(c, t)} />
            </View>
          ))}
        </Card>
        <Btn label="தவறியவற்றை பயிற்சி செய்" primary disabled={!wrong.length}
          onPress={() => onRetry(wrong, { mode: 'practice', title: `Mistakes · ${wrong.length} Q` })} />
        <View style={{ height: 8 }} />
        <Btn label="திரும்பு" onPress={onExit} />
      </ScrollView>
    );
  }

  const cur = ans[q.id];
  const showReveal = !exam && !!cur;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}>
        <Chip label="✕" onPress={onExit} />
        <Txt bold style={{ flex: 1, marginLeft: 6 }} numberOfLines={1}>{s.title}</Txt>
        {exam && <Chip label={fmtTime(left)} on={left < 300} />}
      </View>
      <View style={{ paddingHorizontal: 12 }}>
        <Bar value={((i + 1) / n) * 100} />
        <Txt mute size={12} style={{ marginTop: 4 }}>{i + 1} / {n} · {answered} பதில்</Txt>
      </View>

      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 110 }}>
        {exam && pal && (
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {s.list.map((x, k) => (
                <TouchableOpacity key={x.id} onPress={() => { setI(k); setPal(false); }}
                  style={{ width: 40, height: 36, margin: 3, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: ans[x.id] ? C.acc : C.card, borderWidth: 1, borderColor: C.border }}>
                  <Text style={{ color: ans[x.id] ? C.onAcc : C.text, fontSize: 12 * F, fontWeight: '700' }}>{k + 1}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </Card>
        )}

        <Card>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
            <Tag label={String(q.year)} />
            <Tag label={q.subj} />
            {!!q.status && !/^final/i.test(q.status) && <Tag label={q.status} />}
          </View>
          <Bi en={q.qEn} ta={q.qTa} size={16} bold />
          <View style={{ height: 14 }} />
          {q.opts.map((o, k) => {
            const L = 'ABCD'[k];
            const correct = showReveal && isCorrect(q, L);
            const wrongPick = showReveal && cur === L && !isCorrect(q, L);
            const chosen = cur === L;
            return (
              <TouchableOpacity key={L} onPress={() => pick(L)} activeOpacity={0.7}
                style={{
                  flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1.5, marginBottom: 8,
                  borderColor: correct ? C.ok : wrongPick ? C.bad : chosen ? C.acc : C.border,
                  backgroundColor: correct ? C.okSoft : wrongPick ? C.badSoft : chosen ? C.soft : C.card,
                }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: correct ? C.ok : C.soft }}>
                  <Text style={{ color: correct ? C.onAcc : C.acc, fontWeight: '800' }}>{L}</Text>
                </View>
                <View style={{ flex: 1 }}><Bi en={o.en} ta={o.ta} size={15} /></View>
              </TouchableOpacity>
            );
          })}

          {showReveal && (
            <View style={{ marginTop: 6, padding: 12, borderRadius: 12, backgroundColor: C.soft }}>
              <Txt bold>
                {isCorrect(q, cur) ? '✓ சரி' : '✗ தவறு'} · விடை: {q.all ? 'ALL (முழு மதிப்பெண்)' : q.keys.join(' / ')}
              </Txt>
              <Txt mute size={13} style={{ marginTop: 4 }}>{q.unit} › {q.micro}</Txt>
            </View>
          )}
          {!exam && (
            <TextInput value={notes[q.id] || ''} onChangeText={(t) => onNote(q.id, t)}
              placeholder="இந்த கேள்விக்கு குறிப்பு" placeholderTextColor={C.mute} multiline
              style={{ marginTop: 10, borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 10, color: C.text, minHeight: 44 }} />
          )}
        </Card>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 8, padding: 12, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.border }}>
        <Btn label="முந்தையது" flex disabled={i === 0} onPress={() => setI(i - 1)} />
        <Btn label={bm[q.id] ? '★' : '☆'} flex onPress={() => onBm(q.id)} />
        {exam && <Btn label="பட்டியல்" flex onPress={() => setPal((p) => !p)} />}
        {i < n - 1
          ? <Btn label="அடுத்தது" flex primary onPress={() => setI(i + 1)} />
          : <Btn label={exam ? 'சமர்ப்பி' : 'முடி'} flex primary onPress={exam ? submit : finish} />}
      </View>
    </View>
  );
}

/* ---------- Screens ---------- */

function HomeScreen({ prog, hist, onGo }) {
  const { C } = useContext(Ctx);
  const att = Object.values(prog);
  const c = att.reduce((t, e) => t + e.c, 0);
  const w = att.reduce((t, e) => t + e.w, 0);
  const acc = pct(c, c + w);
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Txt mute size={13}>வினா வங்கி</Txt>
        <Txt size={30} bold>{QUESTIONS.length}</Txt>
        <Txt mute>{ALL_YEARS[0]}–{ALL_YEARS[ALL_YEARS.length - 1]} · {ALL_UNITS.length} அலகுகள்</Txt>
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card style={{ flex: 1 }}>
          <Txt mute size={13}>முயன்றது</Txt>
          <Txt size={22} bold>{att.length}</Txt>
        </Card>
        <Card style={{ flex: 1 }}>
          <Txt mute size={13}>துல்லியம்</Txt>
          <Txt size={22} bold>{acc == null ? '–' : acc + '%'}</Txt>
        </Card>
      </View>
      <Btn label="தலைப்பு வாரியாக பயிற்சி" primary onPress={() => onGo('topics')} />
      <View style={{ height: 8 }} />
      <Btn label="மாதிரித் தேர்வு (200 வினா · 180 நிமிடம்)" onPress={() => onGo('tests')} />
      <View style={{ height: 18 }} />
      <Txt bold size={16} style={{ marginBottom: 8 }}>சமீபத்திய முயற்சிகள்</Txt>
      {hist.length === 0
        ? <Card><Txt mute>இன்னும் முயற்சி இல்லை. ஒரு தலைப்பில் தொடங்குங்கள்.</Txt></Card>
        : hist.slice(0, 8).map((h, k) => (
          <Card key={k} style={{ padding: 12 }}>
            <Txt bold>{h.t}</Txt>
            <Txt mute size={13}>{h.c}/{h.n} சரி · {h.score} மதிப்பெண் · {new Date(h.d).toLocaleDateString()}</Txt>
          </Card>
        ))}
    </ScrollView>
  );
}

function TopicsScreen({ prog, onStart }) {
  const { C, F } = useContext(Ctx);
  const inputStyle = useInputStyle();
  const tree = useMemo(() => {
    const m = {};
    QUESTIONS.forEach((q) => {
      if (!m[q.unit]) m[q.unit] = {};
      if (!m[q.unit][q.micro]) m[q.unit][q.micro] = [];
      m[q.unit][q.micro].push(q);
    });
    return Object.keys(m).sort().map((u) => {
      const micros = Object.keys(m[u]).sort().map((mi) => ({ micro: mi, qs: m[u][mi] }));
      return { unit: u, micros, qs: [].concat(...micros.map((x) => x.qs)) };
    });
  }, []);

  const [open, setOpen] = useState({});
  const [sel, setSel] = useState({});
  const [minsInput, setMinsInput] = useState('');
  const [shuf, setShuf] = useState(true);
  const k = (u, m) => u + '||' + m;

  const chosen = [];
  tree.forEach((u) => u.micros.forEach((m) => { if (sel[k(u.unit, m.micro)]) chosen.push(...m.qs); }));
  const nSel = Object.values(sel).filter(Boolean).length;

  const accOf = (qs) => {
    let c = 0, w = 0;
    qs.forEach((q) => { const e = prog[q.id]; if (e) { c += e.c; w += e.w; } });
    return pct(c, c + w);
  };

  const toggleUnit = (u) => {
    const all = u.micros.every((m) => sel[k(u.unit, m.micro)]);
    setSel((s) => {
      const n = { ...s };
      u.micros.forEach((m) => { n[k(u.unit, m.micro)] = !all; });
      return n;
    });
  };

  const go = (mode) => {
    const list = shuf ? shuffle(chosen) : chosen;
    const mins = parseInt(minsInput, 10) || Math.max(5, Math.round(list.length * 0.9));
    onStart(list, { mode, title: `${nSel} தலைப்புகள் · ${list.length} Q`, mins, mock: false });
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200 }}>
        {tree.map((u) => {
          const allOn = u.micros.every((m) => sel[k(u.unit, m.micro)]);
          const someOn = u.micros.some((m) => sel[k(u.unit, m.micro)]);
          const isOpen = !!open[u.unit];
          return (
            <Card key={u.unit} style={{ padding: 0, overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}>
                <TouchableOpacity onPress={() => toggleUnit(u)} style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: C.acc, alignItems: 'center', justifyContent: 'center', backgroundColor: allOn ? C.acc : 'transparent', marginRight: 10 }}>
                  <Text style={{ color: C.onAcc, fontWeight: '900', fontSize: 14 }}>{allOn ? '✓' : someOn ? '–' : ''}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setOpen((o) => ({ ...o, [u.unit]: !o[u.unit] }))} style={{ flex: 1 }}>
                  <Txt bold size={14}>{isOpen ? '▾ ' : '▸ '}{u.unit}</Txt>
                </TouchableOpacity>
                <Tag label={`${u.qs.length}`} />
              </View>
              {isOpen && u.micros.map((m) => {
                const on = !!sel[k(u.unit, m.micro)];
                const a = accOf(m.qs);
                return (
                  <TouchableOpacity key={m.micro} onPress={() => setSel((s) => ({ ...s, [k(u.unit, m.micro)]: !on }))}
                    style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingLeft: 46, paddingRight: 12, borderTopWidth: 1, borderColor: C.border, backgroundColor: on ? C.soft : C.card }}>
                    <View style={{ width: 20, height: 20, borderRadius: 5, borderWidth: 2, borderColor: C.acc, backgroundColor: on ? C.acc : 'transparent', marginRight: 10, alignItems: 'center', justifyContent: 'center' }}>
                      {on && <Text style={{ color: C.onAcc, fontSize: 12, fontWeight: '900' }}>✓</Text>}
                    </View>
                    <Text style={{ flex: 1, color: C.text, fontSize: 13 * F }}>{m.micro}</Text>
                    {a != null && <Text style={{ color: C.mute, fontSize: 12 * F, marginLeft: 6 }}>{a}%</Text>}
                    <Tag label={`${m.qs.length}`} />
                  </TouchableOpacity>
                );
              })}
            </Card>
          );
        })}
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 8 }}>
          <Txt bold style={{ flex: 1 }}>{nSel} தலைப்பு · {chosen.length} வினா</Txt>
          <TextInput value={minsInput} onChangeText={setMinsInput} keyboardType="number-pad" placeholder="நிமி"
            placeholderTextColor={C.mute} style={[inputStyle, { width: 70, marginBottom: 0, paddingVertical: 8 }]} />
          <Text style={{ color: C.text, fontSize: 13 * F }}>கலக்கு</Text>
          <Switch value={shuf} onValueChange={setShuf} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label="பயிற்சி" flex disabled={!chosen.length} onPress={() => go('practice')} />
          <Btn label="நேரத் தேர்வு" flex primary disabled={!chosen.length} onPress={() => go('exam')} />
        </View>
      </View>
    </View>
  );
}

function TestsScreen({ onStart }) {
  const { C } = useContext(Ctx);
  const inputStyle = useInputStyle();
  const [years, setYears] = useState([]);
  const [subj, setSubj] = useState('');
  const [unit, setUnit] = useState('');
  const [countInput, setCountInput] = useState('50');
  const [minsInput, setMinsInput] = useState('');
  const [shuf, setShuf] = useState(true);

  const pool = QUESTIONS.filter((q) =>
    (!years.length || years.includes(q.year)) &&
    (!subj || q.subj === subj) &&
    (!unit || q.unit === unit));
  const n = Math.min(parseInt(countInput, 10) || 0, pool.length);

  const startMock = () => {
    const A = shuffle(QUESTIONS.filter((q) => q.part === 'A')).slice(0, 100);
    const B = QUESTIONS.filter((q) => q.part === 'B' && q.subj !== 'Out of Syllabus');
    const apt = shuffle(B.filter((q) => /aptitude/i.test(q.subj))).slice(0, 25);
    const gs = shuffle(B.filter((q) => !/aptitude/i.test(q.subj))).slice(0, 75);
    onStart([...A, ...shuffle([...gs, ...apt])], { mode: 'exam', mock: true, mins: 180, title: 'முழு மாதிரித் தேர்வு' });
  };

  const go = (mode) => {
    const list = (shuf ? shuffle(pool) : pool).slice(0, n);
    const mins = parseInt(minsInput, 10) || Math.max(5, Math.round(list.length * 0.9));
    onStart(list, { mode, title: `தனிப்பயன் · ${list.length} Q`, mins, mock: false });
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Txt bold size={17}>முழு மாதிரித் தேர்வு</Txt>
        <Txt mute size={13} style={{ marginTop: 6 }}>
          200 வினா · 180 நிமிடம் · ஒவ்வொன்றும் 1.5 மதிப்பெண். Part A: பொதுத் தமிழ் 100 வினா (150 மதிப்பெண்). தகுதிக்கு 60 மதிப்பெண் (40%) தேவை. Part B: பொது அறிவு 75 + திறனறிவு 25.
        </Txt>
        <View style={{ height: 10 }} />
        <Btn label="தொடங்கு" primary onPress={startMock} />
      </Card>

      <Card>
        <Txt bold size={17} style={{ marginBottom: 10 }}>தனிப்பயன் தேர்வு</Txt>
        <Txt bold size={13} style={{ marginBottom: 6 }}>ஆண்டுகள் (பல தேர்வு)</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
          {ALL_YEARS.map((y) => (
            <Chip key={y} label={String(y)} on={years.includes(y)}
              onPress={() => setYears((a) => a.includes(y) ? a.filter((z) => z !== y) : [...a, y])} />
          ))}
        </View>
        <Txt bold size={13} style={{ marginBottom: 6 }}>பாடம்</Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
          <Chip label="அனைத்தும்" on={!subj} onPress={() => setSubj('')} />
          {ALL_SUBJ.map((s) => <Chip key={s} label={s} on={subj === s} onPress={() => setSubj(s)} />)}
        </ScrollView>
        <Txt bold size={13} style={{ marginBottom: 6 }}>அலகு</Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
          <Chip label="அனைத்தும்" on={!unit} onPress={() => setUnit('')} />
          {ALL_UNITS.map((u) => <Chip key={u} label={u.length > 28 ? u.slice(0, 28) + '…' : u} on={unit === u} onPress={() => setUnit(u)} />)}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <Txt size={13}>எண்ணிக்கை</Txt>
          <TextInput value={countInput} onChangeText={setCountInput} keyboardType="number-pad" style={[inputStyle, { width: 70, marginBottom: 0, paddingVertical: 8 }]} />
          <Txt size={13}>நிமி</Txt>
          <TextInput value={minsInput} onChangeText={setMinsInput} keyboardType="number-pad" placeholder="auto" placeholderTextColor={C.mute} style={[inputStyle, { width: 70, marginBottom: 0, paddingVertical: 8 }]} />
          <Txt size={13}>கலக்கு</Txt>
          <Switch value={shuf} onValueChange={setShuf} />
        </View>
        <Txt mute size={13} style={{ marginBottom: 10 }}>{pool.length} வினா பொருந்துகிறது · {n} தேர்ந்தெடுக்கப்பட்டது</Txt>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label="பயிற்சி" flex disabled={!n} onPress={() => go('practice')} />
          <Btn label="நேரத் தேர்வு" flex primary disabled={!n} onPress={() => go('exam')} />
        </View>
      </Card>
    </ScrollView>
  );
}

function BankScreen() {
  const { C } = useContext(Ctx);
  const inputStyle = useInputStyle();
  const [q, setQ] = useState('');
  const [show, setShow] = useState({});
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? QUESTIONS.filter((x) => (x.qEn + ' ' + x.qTa).toLowerCase().includes(s)) : QUESTIONS;
  }, [q]);

  return (
    <FlatList
      data={list}
      keyExtractor={(x) => x.id}
      initialNumToRender={12}
      windowSize={7}
      contentContainerStyle={{ padding: 16 }}
      ListHeaderComponent={
        <View>
          <TextInput value={q} onChangeText={setQ} placeholder="கேள்வியில் தேடு / Search"
            placeholderTextColor={C.mute} style={inputStyle} />
          <Txt mute size={13} style={{ marginBottom: 10 }}>{list.length} வினா</Txt>
        </View>
      }
      renderItem={({ item }) => (
        <Card>
          <Txt mute size={12} style={{ marginBottom: 6 }}>{item.year} · {item.subj}</Txt>
          <Bi en={item.qEn} ta={item.qTa} size={14} />
          <TouchableOpacity onPress={() => setShow((s) => ({ ...s, [item.id]: !s[item.id] }))} style={{ marginTop: 10 }}>
            <Txt bold style={{ color: C.acc }}>{show[item.id] ? 'விடையை மறை' : 'விடையைக் காட்டு'}</Txt>
          </TouchableOpacity>
          {!!show[item.id] && (
            <Txt size={14} style={{ marginTop: 6 }}>
              விடை: {item.all ? 'ALL (முழு மதிப்பெண்)' : item.keys.join(' / ')} · {item.unit}
            </Txt>
          )}
        </Card>
      )}
    />
  );
}

function ReviseScreen({ prog, bm, onStart }) {
  const { C } = useContext(Ctx);
  const [tab, setTab] = useState('m');
  const list = useMemo(
    () => QUESTIONS.filter((q) => (tab === 'm' ? !!prog[q.id] && prog[q.id].last === 0 : !!bm[q.id])),
    [tab, prog, bm]
  );
  const mins = Math.max(5, Math.round(list.length * 0.9));

  return (
    <FlatList
      data={list}
      keyExtractor={(x) => x.id}
      initialNumToRender={12}
      contentContainerStyle={{ padding: 16 }}
      ListHeaderComponent={
        <View>
          <View style={{ flexDirection: 'row', marginBottom: 12 }}>
            <Chip label="தவறியவை" on={tab === 'm'} onPress={() => setTab('m')} />
            <Chip label="புத்தகக்குறி" on={tab === 'b'} onPress={() => setTab('b')} />
          </View>
          {list.length > 0 && (
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              <Btn label="பயிற்சி" flex onPress={() => onStart(shuffle(list), { mode: 'practice', title: `திருத்தம் · ${list.length} Q`, mock: false })} />
              <Btn label="நேரத் தேர்வு" flex primary onPress={() => onStart(shuffle(list), { mode: 'exam', title: `மறுதேர்வு · ${list.length} Q`, mins, mock: false })} />
            </View>
          )}
        </View>
      }
      ListEmptyComponent={
        <Card>
          <Txt mute>{tab === 'm' ? 'தவறான விடைகள் இன்னும் இல்லை.' : 'புத்தகக்குறி இல்லை. வினாவில் ☆ அழுத்துங்கள்.'}</Txt>
        </Card>
      }
      renderItem={({ item }) => (
        <Card style={{ padding: 12 }}>
          <Txt mute size={12}>{item.year} · {item.unit}</Txt>
          <Txt numberOfLines={2} style={{ marginTop: 4 }}>{item.qEn || item.qTa}</Txt>
        </Card>
      )}
    />
  );
}

function StatsScreen({ prog }) {
  const agg = (fn) => {
    const m = {};
    QUESTIONS.forEach((q) => {
      const e = prog[q.id];
      if (!e) return;
      const key = fn(q);
      if (!m[key]) m[key] = { k: key, c: 0, w: 0 };
      m[key].c += e.c;
      m[key].w += e.w;
    });
    return Object.values(m).map((a) => ({ ...a, p: pct(a.c, a.c + a.w) }));
  };
  const Rows = (title, rows) => (
    <Card key={title}>
      <Txt bold style={{ marginBottom: 8 }}>{title}</Txt>
      {rows.length === 0
        ? <Txt mute>இன்னும் முயற்சி இல்லை.</Txt>
        : rows.map((r) => (
          <View key={r.k} style={{ marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt size={13} style={{ flex: 1, marginRight: 6 }} numberOfLines={1}>{r.k}</Txt>
              <Txt mute size={13}>{r.p}% · {r.c}/{r.c + r.w}</Txt>
            </View>
            <Bar value={r.p} />
          </View>
        ))}
    </Card>
  );
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {Rows('ஆண்டு வாரியாக', agg((q) => String(q.year)).sort((a, b) => b.k.localeCompare(a.k)))}
      {Rows('அலகு (பலவீனமானவை முதலில்)', agg((q) => q.unit).sort((a, b) => a.p - b.p))}
      {Rows('தலைப்பு (பலவீனமானவை முதலில்)', agg((q) => q.micro).sort((a, b) => a.p - b.p))}
    </ScrollView>
  );
}

function SettingsScreen({ settings, onChange, onReset }) {
  const { C } = useContext(Ctx);
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Txt bold style={{ marginBottom: 8 }}>மொழி</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {Object.keys(LANG_LABEL).map((l) => (
            <Chip key={l} label={LANG_LABEL[l]} on={settings.lang === l} onPress={() => onChange({ lang: l })} />
          ))}
        </View>
      </Card>
      <Card>
        <Txt bold style={{ marginBottom: 8 }}>எழுத்து அளவு</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {SIZE_LABEL.map((l, k) => (
            <Chip key={k} label={l} on={settings.size === k} onPress={() => onChange({ size: k })} />
          ))}
        </View>
      </Card>
      <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt bold style={{ flex: 1 }}>இருண்ட பயன்முறை</Txt>
        <Switch value={settings.dark} onValueChange={(v) => onChange({ dark: v })} />
      </Card>
      <Btn label="முன்னேற்றத்தை அழி" onPress={() => Alert.alert('அழிக்கவா?', 'முயற்சிகள், புத்தகக்குறிகள், குறிப்புகள் நீக்கப்படும்.', [
        { text: 'வேண்டாம்', style: 'cancel' },
        { text: 'அழி', style: 'destructive', onPress: onReset },
      ])} />
      <View style={{ height: 20 }} />
      <Txt mute size={12}>{QUESTIONS.length} வினாக்கள் · ஆண்டுகள் {ALL_YEARS[0]}–{ALL_YEARS[ALL_YEARS.length - 1]}</Txt>
    </ScrollView>
  );
}

/* ---------- App shell ---------- */

export default function App() {
  const [settings, setSettings] = useState({ lang: 'bi', size: 1, dark: false });
  const [prog, setProg] = useState({});
  const [bm, setBm] = useState({});
  const [notes, setNotes] = useState({});
  const [hist, setHist] = useState([]);
  const [tab, setTab] = useState('home');
  const [session, setSession] = useState(null);

  useEffect(() => {
    (async () => {
      const load = async (k, d) => {
        try {
          const v = await AsyncStorage.getItem(k);
          return v ? JSON.parse(v) : d;
        } catch (e) {
          return d;
        }
      };
      setSettings(await load('tp_settings', { lang: 'bi', size: 1, dark: false }));
      setProg(await load('tp_prog', {}));
      setBm(await load('tp_bm', {}));
      setNotes(await load('tp_notes', {}));
      setHist(await load('tp_hist', []));
    })();
  }, []);

  const save = (k, v) => AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {});

  const updSettings = (p) => setSettings((s) => { const n = { ...s, ...p }; save('tp_settings', n); return n; });
  const toggleBm = (id) => setBm((b) => { const n = { ...b }; if (n[id]) delete n[id]; else n[id] = true; save('tp_bm', n); return n; });
  const setNote = (id, t) => setNotes((s) => { const n = { ...s, [id]: t }; if (!t) delete n[id]; save('tp_notes', n); return n; });
  const recordAnswers = (list) => setProg((p) => {
    const n = { ...p };
    list.forEach(([q, ok]) => {
      const e = n[q.id] || { c: 0, w: 0 };
      n[q.id] = { c: e.c + (ok ? 1 : 0), w: e.w + (ok ? 0 : 1), last: ok ? 1 : 0 };
    });
    save('tp_prog', n);
    return n;
  });
  const addHist = (h) => setHist((x) => { const n = [h, ...x].slice(0, 30); save('tp_hist', n); return n; });
  const resetAll = () => {
    setProg({}); setBm({}); setNotes({}); setHist([]);
    AsyncStorage.multiRemove(['tp_prog', 'tp_bm', 'tp_notes', 'tp_hist']).catch(() => {});
  };

  const start = (list, opts) => {
    if (!list.length) return;
    setSession({ key: Date.now(), list, ...opts });
  };

  const C = settings.dark ? DARK : LIGHT;
  const F = SIZE_SCALE[settings.size] || 1;
  const ctx = { C, F, lang: settings.lang };

  if (session) {
    return (
      <Ctx.Provider value={ctx}>
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
          <StatusBar style={settings.dark ? 'light' : 'dark'} />
          <Session
            key={session.key}
            s={session}
            bm={bm}
            notes={notes}
            onBm={toggleBm}
            onNote={setNote}
            onRecord={recordAnswers}
            onHist={addHist}
            onRetry={start}
            onExit={() => setSession(null)}
          />
        </SafeAreaView>
      </Ctx.Provider>
    );
  }

  return (
    <Ctx.Provider value={ctx}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar style={settings.dark ? 'light' : 'dark'} />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8 }}>
          <Txt size={20} bold style={{ flex: 1 }}>TNPSC Group 4</Txt>
          <Chip label="⚙" onPress={() => setTab('settings')} />
        </View>

        <View style={{ flex: 1 }}>
          {tab === 'home' && <HomeScreen prog={prog} hist={hist} onGo={setTab} />}
          {tab === 'topics' && <TopicsScreen prog={prog} onStart={start} />}
          {tab === 'tests' && <TestsScreen onStart={start} />}
          {tab === 'bank' && <BankScreen />}
          {tab === 'revise' && <ReviseScreen prog={prog} bm={bm} onStart={start} />}
          {tab === 'stats' && <StatsScreen prog={prog} />}
          {tab === 'settings' && <SettingsScreen settings={settings} onChange={updSettings} onReset={resetAll} />}
        </View>

        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: C.border, backgroundColor: C.card }}>
          {TABS.map(([k, label]) => (
            <TouchableOpacity key={k} onPress={() => setTab(k)} style={{ flex: 1, paddingVertical: 10, alignItems: 'center' }}>
              <Text style={{ color: tab === k ? C.acc : C.mute, fontSize: 12 * F, fontWeight: '700' }}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>
    </Ctx.Provider>
  );
                                                                                           }
