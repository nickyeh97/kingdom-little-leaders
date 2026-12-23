/**
 * 教案時間工具（run sheet）。
 * time_text 沿用現行共編 Excel 的自由格式（如「5分鐘 1400-1405」），
 * 這裡提供解析／組合，讓填寫端用「分鐘數＋開始時間」兩欄自動產生，
 * 呈現端拆回大字分鐘數與起訖區間；亦相容手填的舊格式。
 */
export interface ParsedTime {
  minutes: number | null
  start: string // HH:MM，無法解析時為 ''
  end: string
}

/** 「1400」「930」「14:00」→「14:00」；無法解析回傳 '' */
export function normalizeClock(t: string): string {
  const m = t.trim().match(/^(\d{1,2}):?(\d{2})$/)
  if (!m) return ''
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return ''
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

export function addToClock(hhmm: string, minutes: number): string {
  const t = normalizeClock(hhmm)
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  const total = (h * 60 + m + minutes) % (24 * 60)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function parseTimeText(text: string): ParsedTime {
  const minMatch = text.match(/(\d+)\s*分/)
  const minutes = minMatch ? Number(minMatch[1]) : null
  // 移除「X分鐘」後找起訖時刻（相容 1400-1405 / 14:00~14:05 / 僅起始）
  const rest = text.replace(/\d+\s*分鐘?/, ' ')
  const clocks = [...rest.matchAll(/(\d{1,2}:\d{2}|\d{3,4})/g)]
    .map((m) => normalizeClock(m[1]))
    .filter(Boolean)
  const start = clocks[0] ?? ''
  let end = clocks[1] ?? ''
  if (!end && start && minutes != null) end = addToClock(start, minutes)
  return { minutes, start, end }
}

/** 由「分鐘數＋開始時間」組合 time_text（沿用 Excel 慣用格式） */
export function composeTimeText(minutes: number | null, start: string): string {
  const s = normalizeClock(start)
  if (minutes != null && s) return `${minutes}分鐘 ${s}-${addToClock(s, minutes)}`
  if (minutes != null) return `${minutes}分鐘`
  return s
}

/**
 * 新段落依「開始時間」該插在第幾個位置（v25）。
 *
 * 原本新增一律接在最後一段之後，接著時間連動（reflow）把每段的開始時間重算成前一段的結束，
 * 老師填的開始時間等於沒作用——想在 14:20 插一段，存完永遠跑到最下面。
 * 現在開始時間＝「要插在哪一段前面」：回傳第一個開始時間 >= 新時間的段落索引，
 * 之後的段落由時間連動順延。沒填開始時間、或沒有任何段落比它晚 → 接在最後（原行為）。
 */
export function insertIndexByStart(segments: { time_text: string }[], start: string): number {
  const s = normalizeClock(start)
  if (!s) return segments.length
  const idx = segments.findIndex((seg) => {
    const st = parseTimeText(seg.time_text).start
    return st !== '' && st >= s
  })
  return idx === -1 ? segments.length : idx
}

/** 總時長（分）：加總可解析的分鐘數 */
export function totalMinutes(texts: string[]): number {
  return texts.reduce((sum, t) => sum + (parseTimeText(t).minutes ?? 0), 0)
}

/**
 * 教案範本改依該班的聚會流程（v9 #4）。
 * 傳入該班 kind='flow' 的項目（已依 sort_order 排序），沒有資料時呼叫端退回 LESSON_TEMPLATE。
 * 沒填分鐘的項目時長留空——時間連動遇到空值本來就會停止推算，不會亂算後面的段落。
 */
export function templateFromFlows(
  flows: { title: string; minutes: number | null }[],
): { minutes: number | null; item: string }[] {
  return flows.map((f) => ({ minutes: f.minutes, item: f.title }))
}

/** 標準流程範本（源自現行共編 Excel 常見段落；一鍵建立後再改內容） */
/** 標準流程＝「課程流程」11 項（兒童班；v6 反饋 #5a，時長比照聚會流程頁建議） */
export const LESSON_TEMPLATE: { minutes: number; item: string }[] = [
  { minutes: 5, item: '服事分工' },
  { minutes: 2, item: '預告/倒數計時' },
  { minutes: 3, item: '班級公約' },
  { minutes: 3, item: '國度領袖兒童宣言' },
  { minutes: 10, item: '破冰' },
  { minutes: 10, item: '敬拜' },
  { minutes: 5, item: '奉獻' },
  { minutes: 30, item: '信息' },
  { minutes: 5, item: '結束禱告' },
  { minutes: 10, item: '彈性時間' },
  { minutes: 5, item: '環境整理' },
]

/** 預設開課時間（週六下午；可於範本建立後自行調整） */
export const LESSON_DEFAULT_START = '14:00'
