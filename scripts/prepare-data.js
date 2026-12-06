const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const { buildQuestions } = require('../src/logic');

const root = path.join(__dirname, '..');
const f = fs.readdirSync(root).find((x) => /\.xlsx$/i.test(x));
if (!f) {
  console.error('ERROR: repo root-ல .xlsx file இல்லை. Question bank Excel-ஐ upload பண்ணுங்க.');
  process.exit(1);
}

const wb = XLSX.readFile(path.join(root, f));
const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
const { questions, taxonomy, classified } = buildQuestions(rows);
if (!questions.length) {
  console.error('ERROR: No questions found');
  process.exit(1);
}

fs.writeFileSync(path.join(root, 'src', 'questions.json'), JSON.stringify(questions));
console.log(`file: ${f} | questions: ${questions.length} | topics: ${taxonomy.length} | auto-classified: ${classified}`);
