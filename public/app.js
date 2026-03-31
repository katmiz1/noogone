// ===== State =====
const ACCOUNTS = ['楽天銀行', '三井住友', 'みずほ', '野村信託', '法人三井住友'];

let currentMonth = (() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
})();

let data = null; // loaded from server

// ===== Utilities =====
function fmt(n) {
  return '¥' + Number(n || 0).toLocaleString('ja-JP');
}
function uid() {
  return '_' + Math.random().toString(36).slice(2, 9) + Date.now();
}
function dayLabel(day) {
  return day === 0 ? '末日' : `${day}日`;
}
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2200);
}

// ===== API =====
async function loadData(month) {
  const res = await fetch(`/api/data/${month}`);
  return res.json();
}
async function saveData(month, d) {
  await fetch(`/api/data/${month}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(d),
  });
  showToast('保存しました');
}

// ===== Auto-save helper =====
let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveData(currentMonth, data), 600);
}

// ===== Month navigation =====
function offsetMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function updateMonthLabel() {
  const [y, m] = currentMonth.split('-').map(Number);
  document.getElementById('currentMonthLabel').textContent =
    `${y}年${m}月`;
}

// ===== Dashboard =====
function renderDashboard() {
  const payments = data.payments || [];
  const incomes  = data.incomes  || [];
  const balances = data.balances || {};

  const totalInc = incomes.reduce((s, i) => s + (i.amount || 0), 0);
  const totalIncPaid = incomes.filter(i => i.paid).reduce((s, i) => s + (i.amount || 0), 0);
  const totalPay = payments.reduce((s, p) => s + (p.amount || 0), 0);
  const totalPayPaid = payments.filter(p => p.paid).reduce((s, p) => s + (p.amount || 0), 0);
  const balance = totalInc - totalPay;

  document.getElementById('totalIncome').textContent = fmt(totalInc);
  document.getElementById('totalIncomePaid').textContent = `入金済 ${fmt(totalIncPaid)} / 未 ${fmt(totalInc - totalIncPaid)}`;
  document.getElementById('totalPayment').textContent = fmt(totalPay);
  document.getElementById('totalPaymentPaid').textContent = `支払済 ${fmt(totalPayPaid)} / 未 ${fmt(totalPay - totalPayPaid)}`;

  const balEl = document.getElementById('monthBalance');
  balEl.textContent = fmt(balance);
  balEl.style.color = balance >= 0 ? 'var(--success)' : 'var(--danger)';

  // Account summary
  const acctRequired = {};
  ACCOUNTS.forEach(a => acctRequired[a] = 0);
  payments.forEach(p => {
    if (p.account && !p.paid) acctRequired[p.account] = (acctRequired[p.account] || 0) + (p.amount || 0);
  });

  const acctDiv = document.getElementById('accountSummary');
  acctDiv.innerHTML = ACCOUNTS.map(a => {
    const bal = balances[a] || 0;
    const req = acctRequired[a] || 0;
    const ok = bal >= req;
    const pct = req > 0 ? Math.min(100, Math.round(bal / req * 100)) : 100;
    return `
      <div class="acct-card">
        <div class="acct-name">${a}</div>
        <div class="acct-row"><span>現在残高</span><span>${fmt(bal)}</span></div>
        <div class="acct-row"><span>未払必要額</span><span>${fmt(req)}</span></div>
        <div class="acct-row"><span>差引</span><span style="color:${ok ? 'var(--success)' : 'var(--danger)'};font-weight:700">${fmt(bal - req)}</span></div>
        <div class="acct-progress"><div class="acct-progress-bar ${ok ? 'ok' : 'ng'}" style="width:${pct}%"></div></div>
        <span class="acct-status ${ok ? 'ok' : 'ng'}">${ok ? '余裕あり' : '不足!'}</span>
      </div>`;
  }).join('');

  // Warnings
  const warnings = [];
  ACCOUNTS.forEach(a => {
    const bal = balances[a] || 0;
    const req = acctRequired[a] || 0;
    if (req > 0 && bal < req) {
      const shortage = req - bal;
      warnings.push({ msg: `【${a}】残高不足 — 不足額 ${fmt(shortage)}（残高 ${fmt(bal)}、必要 ${fmt(req)}）`, critical: shortage > 50000 });
    }
  });
  const warnSection = document.getElementById('warningSection');
  const warnDiv = document.getElementById('warnings');
  if (warnings.length > 0) {
    warnSection.style.display = '';
    warnDiv.innerHTML = warnings.map(w =>
      `<div class="warning-item ${w.critical ? 'critical' : ''}">${w.msg}</div>`
    ).join('');
  } else {
    warnSection.style.display = 'none';
  }

  renderCalendar();
}

// ===== Calendar =====
function renderCalendar() {
  const [y, m] = currentMonth.split('-').map(Number);
  const firstDay = new Date(y, m - 1, 1).getDay(); // 0=Sun
  const lastDate = new Date(y, m, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === y && today.getMonth() + 1 === m;

  const payments = (data.payments || []).filter(p => p.day != null);

  // Group by day
  const byDay = {};
  payments.forEach(p => {
    const d = p.day === 0 ? lastDate : p.day;
    if (!byDay[d]) byDay[d] = [];
    byDay[d].push(p);
  });

  const headers = ['日', '月', '火', '水', '木', '金', '土'];
  const dow = ['sun', '', '', '', '', '', 'sat'];

  let html = headers.map((h, i) => `<div class="cal-header ${dow[i]}">${h}</div>`).join('');

  // Empty cells before 1st
  for (let i = 0; i < firstDay; i++) {
    html += `<div class="cal-day empty"></div>`;
  }

  for (let d = 1; d <= lastDate; d++) {
    const dotw = (firstDay + d - 1) % 7;
    const isToday = isCurrentMonth && today.getDate() === d;
    const cls = [
      'cal-day',
      isToday ? 'today' : '',
      dotw === 0 ? 'sun' : '',
      dotw === 6 ? 'sat' : '',
    ].filter(Boolean).join(' ');

    let events = '';
    if (byDay[d]) {
      events = byDay[d].map(p => {
        const isLast = p.day === 0;
        return `<div class="cal-event ${p.paid ? 'paid' : ''} ${isLast ? 'last-day' : ''}" title="${p.name} ${fmt(p.amount)}">${p.name}</div>`;
      }).join('');
    }

    html += `<div class="${cls}"><div class="cal-day-num">${d}</div>${events}</div>`;
  }

  document.getElementById('calendar').innerHTML = html;
}

// ===== Payments Table =====
function renderPayments() {
  const tbody = document.getElementById('paymentsList');
  tbody.innerHTML = (data.payments || []).map((p, idx) => `
    <tr class="${p.paid ? 'paid' : ''}" data-idx="${idx}">
      <td>
        <button class="btn-check ${p.paid ? 'checked' : ''}" onclick="togglePaid('payments', ${idx})" title="支払済切替">
          ${p.paid ? '✓' : ''}
        </button>
      </td>
      <td><span class="row-name">${escHtml(p.name)}</span></td>
      <td><span class="row-amount">${fmt(p.amount)}</span></td>
      <td>${escHtml(p.account)}</td>
      <td><span class="day-badge">${dayLabel(p.day)}</span></td>
      <td><button class="btn btn-delete" onclick="deleteItem('payments', ${idx})">削除</button></td>
    </tr>
  `).join('');
}

// ===== Incomes Table =====
function renderIncomes() {
  const tbody = document.getElementById('incomesList');
  tbody.innerHTML = (data.incomes || []).map((inc, idx) => `
    <tr class="${inc.paid ? 'paid' : ''}" data-idx="${idx}">
      <td>
        <button class="btn-check ${inc.paid ? 'checked' : ''}" onclick="togglePaid('incomes', ${idx})" title="入金済切替">
          ${inc.paid ? '✓' : ''}
        </button>
      </td>
      <td><span class="row-name">${escHtml(inc.name)}</span></td>
      <td><span class="row-amount">${fmt(inc.amount)}</span></td>
      <td><span class="badge badge-${inc.type}">${inc.type}</span></td>
      <td><button class="btn btn-delete" onclick="deleteItem('incomes', ${idx})">削除</button></td>
    </tr>
  `).join('');
}

// ===== Balance forms =====
function renderBalances() {
  const container = document.getElementById('balanceForms');
  container.innerHTML = ACCOUNTS.map(a => `
    <div class="balance-field">
      <label for="bal_${a}">${a}</label>
      <input type="number" id="bal_${a}" class="input input-num" value="${data.balances[a] || 0}" placeholder="0" style="max-width:200px">
    </div>
  `).join('');
}

// ===== Toggle paid =====
function togglePaid(list, idx) {
  data[list][idx].paid = !data[list][idx].paid;
  if (list === 'payments') renderPayments();
  else renderIncomes();
  renderDashboard();
  scheduleSave();
}

// ===== Delete item =====
function deleteItem(list, idx) {
  data[list].splice(idx, 1);
  if (list === 'payments') renderPayments();
  else renderIncomes();
  renderDashboard();
  scheduleSave();
}

// ===== Escape HTML =====
function escHtml(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ===== Add payment =====
document.getElementById('addPaymentBtn').addEventListener('click', () => {
  const name    = document.getElementById('newPayName').value.trim();
  const amount  = parseInt(document.getElementById('newPayAmount').value) || 0;
  const account = document.getElementById('newPayAccount').value;
  const day     = parseInt(document.getElementById('newPayDay').value) || 0;
  if (!name) { alert('項目名を入力してください'); return; }
  data.payments.push({ id: uid(), name, amount, account, day, paid: false });
  document.getElementById('newPayName').value = '';
  document.getElementById('newPayAmount').value = '';
  document.getElementById('newPayDay').value = '';
  renderPayments();
  renderDashboard();
  scheduleSave();
});

// ===== Add income =====
document.getElementById('addIncomeBtn').addEventListener('click', () => {
  const name   = document.getElementById('newIncName').value.trim();
  const amount = parseInt(document.getElementById('newIncAmount').value) || 0;
  const type   = document.getElementById('newIncType').value;
  if (!name) { alert('項目名を入力してください'); return; }
  data.incomes.push({ id: uid(), name, amount, type, paid: false });
  document.getElementById('newIncName').value = '';
  document.getElementById('newIncAmount').value = '';
  renderIncomes();
  renderDashboard();
  scheduleSave();
});

// Enter key in add forms
document.getElementById('newPayDay').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('addPaymentBtn').click();
});
document.getElementById('newIncAmount').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('addIncomeBtn').click();
});

// ===== Save balances =====
document.getElementById('saveBalances').addEventListener('click', () => {
  ACCOUNTS.forEach(a => {
    const el = document.getElementById(`bal_${a}`);
    if (el) data.balances[a] = parseInt(el.value) || 0;
  });
  renderDashboard();
  saveData(currentMonth, data);
});

// ===== Tab switching =====
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// ===== Month navigation =====
document.getElementById('prevMonth').addEventListener('click', async () => {
  currentMonth = offsetMonth(currentMonth, -1);
  await initMonth();
});
document.getElementById('nextMonth').addEventListener('click', async () => {
  currentMonth = offsetMonth(currentMonth, +1);
  await initMonth();
});

// ===== Init =====
async function initMonth() {
  updateMonthLabel();
  data = await loadData(currentMonth);
  renderDashboard();
  renderPayments();
  renderIncomes();
  renderBalances();
}

initMonth();
