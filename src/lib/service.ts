/**
 * 服事排班（Sprint 04 Wave 1a）。
 * 服事項目字典：v7 反饋 #4（2026-08-28 定案）——全主責/助教（敬拜）/助教（真理）/助理/彈性時間；
 * 報名與排班一致。item 以文字儲存，既有紀錄不受影響，仍可自行輸入其他項目。
 */
export const SERVICE_ITEM_PRESETS = [
  '全主責',
  '助教（敬拜）',
  '助教（真理）',
  '助理',
  '彈性時間',
]

/**
 * 排班彈窗的「手動加入」欄位在按儲存時的狀態（12/3 修正：沒按「加入」就儲存會默默丟失）。
 * none＝兩欄都空、照常存；ready＝兩欄都有，視同按了加入；incomplete＝只填一半，要擋下來提醒。
 */
export function pendingManualEntry(who: string, item: string): 'none' | 'ready' | 'incomplete' {
  const a = who.trim()
  const b = item.trim()
  if (!a && !b) return 'none'
  return a && b ? 'ready' : 'incomplete'
}

/** 服事報名開放範圍：未來 N 次聚會（v9 #9：8 → 12） */
export const SIGNUP_WEEKS_AHEAD = 12

/**
 * 兒童服事項目（v6 反饋 #6，2026-08-27 定案的六項）。
 * v11 #4 起改由 `child_service_items` 資料表維護，這裡只留作**後備**：
 * 資料表讀不到（migration 尚未執行）時，畫面仍有可用的項目而不是空白。
 */
export const CHILD_SERVICE_ITEM_PRESETS = [
  '收奉獻',
  '敬拜-司琴',
  '敬拜-小樂器',
  '敬拜-Vocal',
  '領讀天使-宣言/讀經/禱告',
  '環境稽核',
]

/**
 * 勾選按鈕要顯示的項目（v11 #4）。
 * 啟用中的字典項目排前面，後面接「已授權但不在字典裡」的舊項目——
 * 那些項目仍要看得到，同工才取消得掉（停用或改名不會讓既有授權變成孤兒）。
 */
export function childServiceItemOptions(
  items: { name: string; active: boolean }[],
  granted: string[],
): string[] {
  const base = items.length > 0 ? items.filter((i) => i.active).map((i) => i.name) : CHILD_SERVICE_ITEM_PRESETS
  const seen = new Set(base)
  return [...base, ...granted.filter((g) => !seen.has(g))]
}

// ---- 老師服事總覽表（v11 #10）----
// 同工排班時要一眼看出「上週誰排過、這週該換誰」，逐列文字看不出來，
// 改成「四類為欄、聚會日為列」的表。

/** 表頭四欄（2026-09-03 同工需求；助教（敬拜）與助教（真理）都併入「助教」） */
export const SERVICE_COLUMNS = ['全主責', '助教', '助理', '彈性時間'] as const
export type ServiceColumn = (typeof SERVICE_COLUMNS)[number]

/**
 * 報名項目歸到哪一欄；不屬於四類的回 null（呼叫端另外列出，不硬塞）。
 * 用 includes 而非 startsWith：v7 之前的紀錄存的是「主責」而不是「全主責」，
 * 舊資料也要歸得了欄，否則整欄空白、同工看不出誰排過。
 */
export function serviceColumnOf(item: string): ServiceColumn | null {
  const name = (item ?? '').trim()
  if (!name) return null
  if (name.includes('助教')) return '助教'
  if (name.includes('助理')) return '助理'
  if (name.includes('主責')) return '全主責'
  if (name.includes('彈性時間')) return '彈性時間'
  return null
}

/** 「助教（敬拜）」在助教欄顯示成「小美（敬拜）」——保留括號裡的分工才看得出差別 */
function cellLabel(teacherName: string, item: string): string {
  const m = item.match(/[（(]([^）)]+)[）)]/)
  return m ? `${teacherName}（${m[1]}）` : teacherName
}

export interface ServiceGridRow {
  date: string
  /** 四欄各自的人名（可多人） */
  cells: Record<ServiceColumn, string[]>
  /** 不屬於四類的報名，進表格的「其他」欄（v22）：「人名（項目）」，與其他欄的「人名（分工）」同一種寫法 */
  others: string[]
  /**
   * 同工已指派的格子（v24）：與 cells/others 同樣的人名字串，有在這裡的就是「當週服事老師」，
   * 畫面上用不同顏色＋✓標示；只報名、還沒被指派的維持黑字。key 為四欄名稱或「其他」。
   */
  assigned: Record<ServiceColumn | '其他', string[]>
}

/** 班別篩選用的特殊值：顯示全部班別 */
export const ALL_CLASSES = 'all'

/**
 * 服事頁班別篩選（v21）：同工（或帶多班的老師）在頁面上方選一個班別，
 * 總覽表與聚會日卡片只留該班的報名；選「全部」就不篩。
 * `class_group_id` 歷史上有 number／string 兩種型別，統一轉字串比對。
 */
export function filterByClass<T extends { class_group_id: string | number }>(
  rows: T[],
  classFilter: string,
): T[] {
  if (classFilter === ALL_CLASSES) return rows
  return rows.filter((r) => String(r.class_group_id) === classFilter)
}

type GridEntry = { gathering_date: string; teacher_name: string; item: string }

/**
 * 總覽表（v11 #10）＋同工指派（v24）：
 * - signups＝老師自己報名；assignments＝同工在「安排」裡排定的分工（含手動加入、沒報名的人）。
 * - 同一格同一人只列一次；被指派的排在前面並記進 assigned，好讓畫面換色標示。
 */
export function serviceGrid(
  dates: string[],
  signups: GridEntry[],
  assignments: GridEntry[] = [],
): ServiceGridRow[] {
  return dates.map((date) => {
    const cells = Object.fromEntries(SERVICE_COLUMNS.map((c) => [c, [] as string[]])) as Record<
      ServiceColumn,
      string[]
    >
    const others: string[] = []
    const assigned = Object.fromEntries(
      [...SERVICE_COLUMNS, '其他'].map((c) => [c, [] as string[]]),
    ) as Record<ServiceColumn | '其他', string[]>

    const place = (e: GridEntry, isAssigned: boolean) => {
      if (e.gathering_date !== date) return
      const col = serviceColumnOf(e.item)
      const label = col ? cellLabel(e.teacher_name, e.item) : `${e.teacher_name}（${e.item.trim()}）`
      const list = col ? cells[col] : others
      const key = col ?? '其他'
      if (!list.includes(label)) list.push(label)
      if (isAssigned && !assigned[key].includes(label)) assigned[key].push(label)
    }
    for (const sg of signups) place(sg, false)
    for (const a of assignments) place(a, true)

    // 被指派的排前面（穩定排序，其餘維持報名順序）
    const byAssigned = (key: ServiceColumn | '其他') => (a: string, b: string) =>
      Number(assigned[key].includes(b)) - Number(assigned[key].includes(a))
    for (const c of SERVICE_COLUMNS) cells[c].sort(byAssigned(c))
    others.sort(byAssigned('其他'))
    return { date, cells, others, assigned }
  })
}
