const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function dataFilePath(month) {
  return path.join(DATA_DIR, `${month}.json`);
}

const DEFAULT_PAYMENTS = [
  { name: '楽天個人',       amount: 236000, account: '楽天銀行',    day: 27,  paid: false },
  { name: '楽天法人',       amount: 17000,  account: '法人三井住友', day: 27,  paid: false },
  { name: '三井住友個人',   amount: 43000,  account: 'みずほ',       day: 26,  paid: false },
  { name: '三井住友マスター', amount: 0,    account: '三井住友',     day: 26,  paid: false },
  { name: 'メルペイ',       amount: 59000,  account: 'みずほ',       day: 27,  paid: false },
  { name: 'メルペイ返済',   amount: 13000,  account: 'みずほ',       day: 27,  paid: false },
  { name: '政策金融公庫',   amount: 28000,  account: '三井住友',     day: 15,  paid: false },
  { name: '横浜',           amount: 47000,  account: '野村信託',     day: 27,  paid: false },
  { name: '小規模企業共済', amount: 3000,   account: 'みずほ',       day: 26,  paid: false },
  { name: 'Mac',            amount: 12000,  account: '野村信託',     day: 27,  paid: false },
  { name: 'アルバイト支払い', amount: 90000, account: '野村信託',   day: 0,   paid: false },
];

const DEFAULT_INCOMES = [
  { name: 'LIBRO',          amount: 22000,  type: '定額', paid: false },
  { name: 'エタニティ',     amount: 55000,  type: '定額', paid: false },
  { name: 'プレシア',       amount: 30000,  type: '定額', paid: false },
  { name: 'Chi-Full',       amount: 29937,  type: '定額', paid: false },
  { name: 'RAKUZOU',        amount: 29000,  type: '定額', paid: false },
  { name: 'cba',            amount: 55000,  type: '定額', paid: false },
  { name: 'soe',            amount: 38500,  type: '定額', paid: false },
  { name: 'カワカミショウテン', amount: 38500, type: '定額', paid: false },
  { name: 'ベクトル・継志館', amount: 76349, type: '定額', paid: false },
  { name: 'VOST',           amount: 75000,  type: 'スポット', paid: false },
];

function newMonthData(month) {
  return {
    month,
    balances: {
      '楽天銀行': 0,
      '三井住友': 0,
      'みずほ': 0,
      '野村信託': 0,
      '法人三井住友': 0,
    },
    payments: DEFAULT_PAYMENTS.map((p, i) => ({ ...p, id: `p_${i}_${Date.now()}` })),
    incomes: DEFAULT_INCOMES.map((inc, i) => ({ ...inc, id: `i_${i}_${Date.now()}` })),
  };
}

// GET /api/data/:month
app.get('/api/data/:month', (req, res) => {
  const { month } = req.params;
  const filePath = dataFilePath(month);
  if (fs.existsSync(filePath)) {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    res.json(data);
  } else {
    res.json(newMonthData(month));
  }
});

// POST /api/data/:month
app.post('/api/data/:month', (req, res) => {
  const { month } = req.params;
  const data = req.body;
  fs.writeFileSync(dataFilePath(month), JSON.stringify(data, null, 2), 'utf8');
  res.json({ ok: true });
});

// GET /api/months — list saved months
app.get('/api/months', (req, res) => {
  const files = fs.existsSync(DATA_DIR)
    ? fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''))
    : [];
  res.json(files.sort());
});

app.listen(PORT, () => {
  console.log(`月次資金管理ツール起動中: http://localhost:${PORT}`);
});
