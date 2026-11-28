// 停车到期提醒（本地通知）：数据只存在本机；到点由页面里的定时检查触发通知。
// 局限：没有推送服务器，所以只有网页/PWA 开着（含后台标签页）时才会准时提醒；重新打开时会补发已过点的提醒。
export type Reminder = { id: string; place: string; endAt: number; lead: number; fired?: boolean };
const KEY = 'parking:reminders';
export const LEADS = [5, 10, 15, 30];
export const MAX_REMINDERS = 20;

const read = (): Reminder[] => {
	try {
		const v = JSON.parse(localStorage.getItem(KEY) || '[]');
		return Array.isArray(v) ? v.filter((r) => r && typeof r.id === 'string' && Number.isFinite(r.endAt) && Number.isFinite(r.lead)) : [];
	} catch { return []; }
};
const write = (l: Reminder[]) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(-MAX_REMINDERS))); } catch { /* 忽略 */ } };

export const dueAt = (r: Reminder) => r.endAt - r.lead * 60_000;
export const reminders = () => read().sort((a, b) => a.endAt - b.endAt);
export function addReminder(place: string, endAt: number, lead: number, now = Date.now()): Reminder | null {
	if (!Number.isFinite(endAt) || endAt <= now || !LEADS.includes(lead)) return null;
	const r: Reminder = { id: `${endAt}-${Math.random().toString(36).slice(2, 8)}`, place: place.slice(0, 120), endAt, lead };
	write([...read().filter((x) => x.endAt > now - 86_400_000), r]); // 顺带清掉一天前的旧记录
	return r;
}
export const removeReminder = (id: string) => write(read().filter((r) => r.id !== id));
/** 已到提醒时间、还没提醒过的 */
export const dueNow = (now = Date.now()) => read().filter((r) => !r.fired && dueAt(r) <= now);
export function markFired(id: string) { write(read().map((r) => (r.id === id ? { ...r, fired: true } : r))); }
