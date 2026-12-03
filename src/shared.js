// 編年表、地圖兩個分頁共用的：資料、每個縣市的任期（連任合成一段）、總統、大事、照片、資訊卡的內容
import H from './data/mayor-history.json'
import { EVENTS, PARTY_SHORT, PRESIDENTS } from './central.js'
import { COLOR, colorOf, sameRun, tagsOf, yr, ymd } from './parties.js'

export { H }
export const wiki = (title) => `https://zh.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`

// 臺北縣→新北市、桃園縣→桃園市是升格，同一欄
// 同一人在同一欄連任合成一格；縣市合併那天起算新的一格（合併後橫跨兩欄）
export function lines(terms) {
  const out = []
  for (const t of terms) {
    const last = out.findLast((x) => x.unit === t.unit)
    if (last && sameRun(last, t)) last.end = t.end, last.cuts.push(t.start)
    else out.push({ ...t, cuts: [] })
  }
  return out
}
// 各黨幾人次（同一人連任算一次；代理、非民選不算）
export const count = (() => {
  const out = {}
  for (const c of Object.values(H.counties)) for (const t of lines(c.terms.filter((t) => !t.acting && !t.note))) out[t.party] = (out[t.party] ?? 0) + 1
  return out
})()

// 每個縣市畫出來的任期（一段＝一人，連任合在一起）：縣轄市時期不畫（新竹市、嘉義市 1982-07-01 升格省轄市後才開始）
export const RUNS = Object.fromEntries(Object.entries(H.counties).map(([name, c]) => [name, lines(c.terms.filter((t) => t.start < H.until && t.note !== '縣轄市'))]))
// 現任＝資料截止日（今天）在任期裡
export const isNow = (t) => t.start <= H.asOf && H.asOf < (t.end ?? H.until)
// 格子、地圖上名字後面的註記：官派等、代理、補選、當選、現任
export const termTags = (t) => [...tagsOf(t), isNow(t) && '現任'].filter(Boolean)
// 卸任那一格寫什麼：還沒就職的當選人＝任期結束日；沒寫卸任日的（現任總統）＝現任；其他寫日期
export const endOf = (t) => (t.start > H.asOf ? ymd(t.end) : !t.end ? '現任' : ymd(t.end))
// 點了開的網址：維基條目；表格裡沒連到條目的用名字搜尋
export const termUrl = (t) => (t.wiki ? wiki(t.wiki) : `https://zh.wikipedia.org/w/index.php?search=${encodeURIComponent(t.name)}`)

// 時間範圍：最早的第一任民選 → H.until（2026 當選人的任期結束：2030-12-25）；位置先算成「年」，畫的時候再乘上每年幾 px。NOW＝資料截止日（今天）
export const Y0 = yr(Object.values(H.counties).reduce((m, c) => (c.from < m ? c.from : m), '9999')), Y1 = yr(H.until), NOW = yr(H.asOf)
// 年（小數）→ 日期
export function fromYr(v) {
  const y = Math.floor(v), ms = Date.UTC(y, 0, 1) + (v - y) * (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1))
  return new Date(Math.round(ms / 864e5) * 864e5).toISOString().slice(0, 10)
}
// 連任的交界（下一任的就職日）：格子裡畫虛線；位置＝離格子頂端幾年
export const cutsOf = (dates, a, b) => dates.map((d) => yr(d) - Y0 - a).filter((v) => v > 0 && v < b - a)
// 總統（顏色＝中央執政黨）
export const PRES = PRESIDENTS.map((p) => {
  const a = Math.max(Y0, yr(p.start)) - Y0, b = Math.min(Y1, yr(p.end ?? p.until ?? H.until)) - Y0
  return { ...p, a, b, cuts: cutsOf(p.cuts ?? [], a, b), tip: `總統 ${p.name}（${PARTY_SHORT[p.party]}）${p.start}–${p.end ?? '現任'}${p.note ? `　${p.note}` : ''}` }
}).filter((p) => p.b > p.a)
// 大事（照時間排）
export const EVS = EVENTS.map((e) => ({ ...e, y: yr(e.date) - Y0, tip: `${ymd(e.date)}　${e.label}${e.note ? `：${e.note}` : ''}` })).filter((e) => e.y > 0 && e.y < Y1 - Y0).sort((a, b) => a.y - b.y)

// ── 照片：維基百科條目主圖的縮圖網址，建資料的時候就查好存在 H.people[條目名].photo（scripts/build_mayor_history.py）；
// 沒有條目、條目沒有自由授權主圖的就沒有照片
export const photos = Object.fromEntries(Object.entries(H.people ?? {}).filter(([, w]) => w.photo).map(([t, w]) => [t, w.photo]))
export const loadPhotos = () => {} // 以前是網頁打開後才去問維基百科；現在資料裡就有，留著這個名字給兩個分頁呼叫

// ── 資訊卡的內容
// 在任多久：幾年幾個月
export function span(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number)
  const m = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0)
  return m < 1 ? '不到 1 個月' : `${m >= 12 ? `${Math.floor(m / 12)} 年` : ''}${m % 12 ? ` ${m % 12} 個月` : ''}`.trim()
}
// 生卒、歲數，寫成「生日-死亡 (XX歲)」（維基數據的出生、逝世日；只知道年的寫年、歲數加「約」；在世的死亡留空）：’27.06.10-’13.04.13 (85歲)／’64.12.23- (61歲)
export function life(key) {
  const w = H.people?.[key]
  if (!w?.born && !w?.died) return ''
  const day = (d) => (d ? ymd(d) : '')
  let age = ''
  if (w.born) {
    const end = w.died ?? H.asOf, exact = w.born.length > 4 && end.length > 4
    const n = +end.slice(0, 4) - +w.born.slice(0, 4) - (exact && end.slice(5) < w.born.slice(5) ? 1 : 0)
    age = ` (${exact ? '' : '約'}${n}歲)`
  }
  return `${day(w.born)}-${day(w.died)}${age}`
}
// 卡片跟著游標；靠右、靠下時翻到另一邊，不超出畫面
export function tipPos(e) {
  const pos = e.clientX > innerWidth - 320 ? { right: `${innerWidth - e.clientX + 14}px` } : { left: `${e.clientX + 16}px` }
  return Object.assign(pos, e.clientY > innerHeight - 210 ? { bottom: `${innerHeight - e.clientY + 12}px` } : { top: `${e.clientY + 18}px` })
}
// 總統的卡片
export function presTip(p, pos) {
  const end = p.end ?? H.asOf
  return { pos, name: p.name, tags: p.end ? [] : ['現任'], color: COLOR[p.party], party: p.party === 'kmt' ? '中國國民黨' : '民主進步黨', unit: '中華民國總統', from: ymd(p.start), to: ymd(end, H.asOf), dur: span(p.start, end), terms: p.cuts.length + 1, note: p.note, photo: photos[p.name], life: life(p.name), url: wiki(p.name) }
}
// 縣市長的卡片（t＝RUNS 裡的一段）
// 還沒就職的當選人：不寫任期多久，改寫當選日、就職日；現任的在任多久算到今天
export function termTip(t, pos) {
  const pending = t.start > H.asOf, end = t.end < H.asOf ? t.end : H.asOf
  return { pos, name: t.name, tags: termTags(t), color: colorOf(t), party: t.partyName, unit: `${t.unit}${t.unit.endsWith('市') ? '市長' : '縣長'}${pending ? '當選人' : ''}`, from: ymd(t.start), to: endOf(t), dur: span(t.start, end), terms: t.cuts.length + 1, photo: photos[t.wiki], life: life(t.wiki ?? t.name), url: termUrl(t),
    elect: pending && `${ymd(H.elected)} 當選・${ymd(t.start)} 就職`, note: t.recount ? '票數接近，正在驗票；以中選會公告為準' : '' }
}
