// 本地存储（无需登录）：每次读写都 try/catch，隐私模式或被禁用时静默失败。
const get = <T>(k: string, d: T): T => {
	try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; }
};
const set = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 忽略 */ } };

export type Fav = { id: string; name: string };
const FAV = 'parking:favs';
export const MAX_FAVS = 200;
export const favorites = (): Fav[] => get<Fav[]>(FAV, []).filter((f) => f && typeof f.id === 'string' && typeof f.name === 'string');
export const isFavorite = (id: string) => favorites().some((f) => f.id === id);
/** 切换收藏，返回切换后的状态 */
export function toggleFavorite(f: Fav): boolean {
	const list = favorites();
	if (list.some((x) => x.id === f.id)) { set(FAV, list.filter((x) => x.id !== f.id)); return false; }
	set(FAV, [f, ...list].slice(0, MAX_FAVS));
	return true;
}

export type View = { lng: number; lat: number; zoom: number };
const VIEW = 'parking:view';
export const lastView = (): View | null => {
	const v = get<Partial<View> | null>(VIEW, null);
	return v && Number.isFinite(v.lng) && Number.isFinite(v.lat) && Number.isFinite(v.zoom) && v.zoom! >= 3 && v.zoom! <= 20 ? (v as View) : null;
};
export const saveView = (v: View) => set(VIEW, v);

/** 本次出行选定的车位（只存一个，可清除） */
export type TripSpot = { id: string; name: string; lat: number; lon: number; fee: string; kind: 'place' | 'street' };
const TRIP = 'parking:trip';
export const tripSpot = (): TripSpot | null => {
	const v = get<Partial<TripSpot> | null>(TRIP, null);
	return v && typeof v.id === 'string' && typeof v.name === 'string' && Number.isFinite(v.lat) && Number.isFinite(v.lon) ? (v as TripSpot) : null;
};
export const saveTripSpot = (s: TripSpot) => set(TRIP, s);
export const clearTripSpot = () => { try { localStorage.removeItem(TRIP); } catch { /* 忽略 */ } };
