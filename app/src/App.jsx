import { useState, useEffect } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine, ResponsiveContainer
} from 'recharts'
import './App.css'

const DEFAULT_WAKEUP_GOAL = '06:45'
const LOSS_THRESHOLD = -0.25 // kg/week for 許容

function calcDayOfWeek(dateStr) {
  const days = ['日', '月', '火', '水', '木', '金', '土']
  return days[new Date(dateStr).getDay()]
}

function calc7DayAvg(entries, idx) {
  if (idx < 6) return null
  const slice = entries.slice(idx - 6, idx + 1)
  if (slice.some(e => e.weight === '' || e.weight === null || e.weight === undefined)) return null
  const sum = slice.reduce((acc, e) => acc + parseFloat(e.weight), 0)
  return Math.round((sum / 7) * 100) / 100
}

function calcWeeklyLoss(entries, idx) {
  const cur = calc7DayAvg(entries, idx)
  if (idx < 13 || cur === null) return null
  const prev = calc7DayAvg(entries, idx - 7)
  if (prev === null) return null
  return Math.round((cur - prev) * 100) / 100
}

function enrichEntry(entries, idx, targetWeight) {
  const e = entries[idx]
  const weight = e.weight !== '' && e.weight !== null && e.weight !== undefined
    ? parseFloat(e.weight) : null
  const residual = weight !== null ? Math.round((weight - targetWeight) * 100) / 100 : null
  const avg7 = calc7DayAvg(entries, idx)
  const avgResidual = avg7 !== null ? Math.round((avg7 - targetWeight) * 100) / 100 : null
  const weeklyLoss = calcWeeklyLoss(entries, idx)
  const lossJudge = weeklyLoss === null ? '' : weeklyLoss <= LOSS_THRESHOLD ? '許容' : '弱い'
  const withdrawJudge = lossJudge === '' ? '' : lossJudge === '許容' ? '継続' : '甘い'
  const goal = e.wakeupGoal || DEFAULT_WAKEUP_GOAL
  const wakeupJudge = e.wakeupActual ? (e.wakeupActual > goal ? '×' : '○') : ''
  return { ...e, residual, avg7, avgResidual, weeklyLoss, lossJudge, withdrawJudge, wakeupJudge }
}

function loadData() {
  try {
    const raw = localStorage.getItem('gaikan_data')
    const parsed = raw ? JSON.parse(raw) : {}
    return {
      entries: parsed.entries || [],
      targetWeight: parsed.targetWeight || 68,
    }
  } catch {
    return { entries: [], targetWeight: 68 }
  }
}

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

export default function App() {
  const [data, setData] = useState(loadData)
  const { entries, targetWeight } = data
  const [form, setForm] = useState({
    date: todayStr(),
    weight: '',
    wakeupGoal: DEFAULT_WAKEUP_GOAL,
    wakeupActual: '',
  })
  const [editIdx, setEditIdx] = useState(null)
  const [tab, setTab] = useState('table')

  useEffect(() => {
    localStorage.setItem('gaikan_data', JSON.stringify(data))
  }, [data])

  function setEntries(fn) {
    setData(d => ({ ...d, entries: typeof fn === 'function' ? fn(d.entries) : fn }))
  }
  function setTargetWeight(v) {
    setData(d => ({ ...d, targetWeight: v }))
  }

  const enriched = entries.map((_, idx) => enrichEntry(entries, idx, targetWeight))

  function handleFormChange(e) {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  }

  function handleSubmit(e) {
    e.preventDefault()
    const newEntry = {
      date: form.date,
      dayOfWeek: calcDayOfWeek(form.date),
      weight: form.weight,
      wakeupGoal: form.wakeupGoal,
      wakeupActual: form.wakeupActual,
    }
    let updated
    if (editIdx !== null) {
      updated = entries.map((en, i) => (i === editIdx ? newEntry : en))
      setEditIdx(null)
    } else {
      const idx = entries.findIndex(en => en.date >= form.date)
      if (idx === -1) {
        updated = [...entries, newEntry]
      } else if (entries[idx].date === form.date) {
        updated = entries.map((en, i) => (i === idx ? newEntry : en))
      } else {
        updated = [...entries.slice(0, idx), newEntry, ...entries.slice(idx)]
      }
    }
    setEntries(updated)
    setForm(f => ({ ...f, date: todayStr(), weight: '', wakeupActual: '' }))
  }

  function handleEdit(idx) {
    const e = entries[idx]
    setForm({
      date: e.date,
      weight: e.weight,
      wakeupGoal: e.wakeupGoal || DEFAULT_WAKEUP_GOAL,
      wakeupActual: e.wakeupActual || '',
    })
    setEditIdx(idx)
    window.scrollTo(0, 0)
  }

  function handleDelete(idx) {
    if (!confirm('削除しますか？')) return
    setEntries(entries.filter((_, i) => i !== idx))
    if (editIdx === idx) setEditIdx(null)
  }

  const chartData = enriched
    .filter(e => e.weight !== '' && e.weight !== null)
    .map(e => ({
      date: e.date.slice(5),
      体重: parseFloat(e.weight),
      '7日平均': e.avg7,
      目標: targetWeight,
    }))

  const recentEntry = enriched.length > 0 ? enriched[enriched.length - 1] : null

  return (
    <div className="app">
      <header className="app-header">
        <h1>外観安定プロジェクト</h1>
        {recentEntry && recentEntry.weight !== '' && (
          <div className="summary-bar">
            <span className="summary-item">
              最新体重: <strong>{parseFloat(recentEntry.weight).toFixed(1)} kg</strong>
            </span>
            {recentEntry.avg7 !== null && (
              <span className="summary-item">
                7日平均: <strong>{recentEntry.avg7.toFixed(2)} kg</strong>
              </span>
            )}
            {recentEntry.weeklyLoss !== null && (
              <span className={`summary-badge ${recentEntry.lossJudge === '許容' ? 'green' : 'red'}`}>
                週減少 {recentEntry.weeklyLoss > 0 ? '+' : ''}{recentEntry.weeklyLoss} kg / {recentEntry.lossJudge}
              </span>
            )}
            {recentEntry.withdrawJudge && (
              <span className={`summary-badge ${recentEntry.withdrawJudge === '継続' ? 'green' : 'orange'}`}>
                {recentEntry.withdrawJudge}
              </span>
            )}
          </div>
        )}
      </header>

      <div className="form-section card">
        <h2>{editIdx !== null ? '✏️ 編集' : '+ データ入力'}</h2>
        <form onSubmit={handleSubmit} className="entry-form">
          <div className="form-row">
            <label>
              日付
              <input type="date" name="date" value={form.date} onChange={handleFormChange} required />
            </label>
            <label>
              体重 (kg)
              <input
                type="number" name="weight" value={form.weight} onChange={handleFormChange}
                step="0.05" min="40" max="200" placeholder="74.5" required
              />
            </label>
            <label>
              目標体重 (kg)
              <input
                type="number" value={targetWeight}
                onChange={e => setTargetWeight(parseFloat(e.target.value))}
                step="0.5" min="40" max="200"
              />
            </label>
          </div>
          <div className="form-row">
            <label>
              起床目標
              <input type="time" name="wakeupGoal" value={form.wakeupGoal} onChange={handleFormChange} />
            </label>
            <label>
              起床実績
              <input type="time" name="wakeupActual" value={form.wakeupActual} onChange={handleFormChange} />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn-primary">
              {editIdx !== null ? '更新' : '記録する'}
            </button>
            {editIdx !== null && (
              <button type="button" className="btn-secondary" onClick={() => {
                setEditIdx(null)
                setForm({ date: todayStr(), weight: '', wakeupGoal: DEFAULT_WAKEUP_GOAL, wakeupActual: '' })
              }}>
                キャンセル
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="tabs">
        <button className={tab === 'table' ? 'tab active' : 'tab'} onClick={() => setTab('table')}>
          一覧
        </button>
        <button className={tab === 'chart' ? 'tab active' : 'tab'} onClick={() => setTab('chart')}>
          グラフ
        </button>
      </div>

      {tab === 'chart' && (
        <div className="chart-section card">
          <h2>体重推移</h2>
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} unit="kg" width={55} />
              <Tooltip formatter={v => v != null ? v.toFixed(2) + ' kg' : '—'} />
              <Legend />
              <ReferenceLine y={targetWeight} stroke="#aaa" strokeDasharray="4 4" />
              <Line type="monotone" dataKey="体重" stroke="#4f8ef7" dot={false} strokeWidth={2} connectNulls />
              <Line type="monotone" dataKey="7日平均" stroke="#f4a261" dot={false} strokeWidth={2} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {tab === 'table' && (
        <div className="table-section card">
          <h2>記録一覧 ({entries.length}件)</h2>
          {entries.length === 0 ? (
            <p className="empty">データがありません。上のフォームから入力してください。</p>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>日付</th>
                    <th>曜</th>
                    <th>目標</th>
                    <th>体重</th>
                    <th>残差</th>
                    <th>7日平均</th>
                    <th>平均残差</th>
                    <th>週減少量</th>
                    <th>減量判定</th>
                    <th>撤退判定</th>
                    <th>起床目標</th>
                    <th>起床実績</th>
                    <th>起床判定</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {[...enriched].reverse().map((e, revIdx) => {
                    const idx = enriched.length - 1 - revIdx
                    const isToday = e.date === todayStr()
                    return (
                      <tr key={e.date} className={isToday ? 'today-row' : ''}>
                        <td>{e.date}</td>
                        <td className={
                          e.dayOfWeek === '日' ? 'sun' : e.dayOfWeek === '土' ? 'sat' : ''
                        }>{e.dayOfWeek}</td>
                        <td>{targetWeight}</td>
                        <td className="num">{e.weight !== '' ? parseFloat(e.weight).toFixed(1) : '—'}</td>
                        <td className={`num ${e.residual > 0 ? 'over' : 'under'}`}>
                          {e.residual !== null ? (e.residual > 0 ? '+' : '') + e.residual.toFixed(1) : '—'}
                        </td>
                        <td className="num">{e.avg7 !== null ? e.avg7.toFixed(2) : '—'}</td>
                        <td className="num">{e.avgResidual !== null ? (e.avgResidual > 0 ? '+' : '') + e.avgResidual.toFixed(2) : '—'}</td>
                        <td className={`num ${e.weeklyLoss !== null ? (e.weeklyLoss <= LOSS_THRESHOLD ? 'good' : 'bad') : ''}`}>
                          {e.weeklyLoss !== null ? (e.weeklyLoss > 0 ? '+' : '') + e.weeklyLoss.toFixed(2) : '—'}
                        </td>
                        <td>
                          {e.lossJudge && (
                            <span className={`badge ${e.lossJudge === '許容' ? 'green' : 'red'}`}>
                              {e.lossJudge}
                            </span>
                          )}
                        </td>
                        <td>
                          {e.withdrawJudge && (
                            <span className={`badge ${e.withdrawJudge === '継続' ? 'green' : 'orange'}`}>
                              {e.withdrawJudge}
                            </span>
                          )}
                        </td>
                        <td>{e.wakeupGoal || DEFAULT_WAKEUP_GOAL}</td>
                        <td className={e.wakeupActual && e.wakeupJudge === '×' ? 'wakeup-late' : ''}>
                          {e.wakeupActual || '—'}
                        </td>
                        <td>
                          {e.wakeupJudge && (
                            <span className={e.wakeupJudge === '○' ? 'good' : 'bad'}>
                              {e.wakeupJudge}
                            </span>
                          )}
                        </td>
                        <td className="row-actions">
                          <button onClick={() => handleEdit(idx)} title="編集">✏️</button>
                          <button onClick={() => handleDelete(idx)} title="削除">🗑</button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
