// 路段管理（私有库 parking-rules，经 Pages 绑定 RULES）
// GET  /api/admin/streets                      市镇列表（含路段数、待核实数）
// GET  /api/admin/streets?insee=92002[&status=review|verified][&q=街名]   路段列表（带当前覆盖）
// GET  /api/admin/streets?lat=48.85&lon=2.35[&r=300]   按坐标找附近路段（地址搜索 / 我的位置），按距离排序
// GET  /api/admin/streets?q=街名               跨市镇按街名搜索
// POST /api/admin/streets {id, fee?, price_note?, zone?, max_minutes?, parking?, source_url?, status?}   写覆盖层，立即生效（下次部署进图层）
// POST /api/admin/streets {id, revert: true}   撤销该段的覆盖
// 流水线重跑不会冲掉覆盖层；所有写操作记入 admin_audit。
import type { AdminEnv } from './_middleware';
import { dispatchDeploy, type DispatchEnv } from '../../_lib/correction';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const FEE = ['paid', 'free'];
const PARKING = ['yes', 'no', 'unknown'];
const STATUS = ['verified', 'review'];

/** 校验补丁；返回要写入的字段（undefined = 不动），非法返回 null */
export function cleanSegmentPatch(b: Record<string, unknown>): Record<string, string | number> | null {
	const out: Record<string, string | number> = {};
	if (b.fee !== undefined) { if (!FEE.includes(String(b.fee))) return null; out.fee = String(b.fee); }
	if (b.parking !== undefined) { if (!PARKING.includes(String(b.parking))) return null; out.parking = String(b.parking); }
	if (b.status !== undefined) { if (!STATUS.includes(String(b.status))) return null; out.status = String(b.status); }
	for (const k of ['price_note', 'zone'] as const) if (b[k] !== undefined) { const v = String(b[k]).trim(); if (v.length > 300) return null; if (v) out[k] = v; }
	if (b.max_minutes !== undefined && b.max_minutes !== '') { const n = Number(b.max_minutes); if (!Number.isInteger(n) || n < 0 || n > 1440) return null; out.max_minutes = n; }
	if (b.source_url !== undefined && b.source_url !== '') { const u = String(b.source_url); if (!/^https:\/\/[^\s]{3,300}$/.test(u)) return null; out.source_url = u; }
	return Object.keys(out).length ? out : null;
}

const SEG_SELECT = `SELECT s.id AS id, s.insee AS insee, (SELECT name FROM communes WHERE insee = s.insee) AS commune, s.street AS street, s.side AS side, s.from_street AS from_street, s.to_street AS to_street, s.fee AS fee, s.zone AS zone, s.max_minutes AS max_minutes, s.price_note AS price_note, s.text_fr AS text_fr, s.source_url AS source_url, s.status AS status, s.agreement AS agreement, s.geom AS geom, s.lat AS lat, s.lon AS lon,
		 o.fee AS o_fee, o.zone AS o_zone, o.max_minutes AS o_max, o.price_note AS o_note, o.parking AS o_parking, o.source_url AS o_source, o.status AS o_status, o.updated_by AS o_by, o.updated_at AS o_at
		 FROM segments s LEFT JOIN segment_overrides o ON o.insee = s.insee AND o.street = s.street AND o.side = s.side AND o.from_street = COALESCE(s.from_street, '')`;

export const onRequestGet = async ({ request, env }: { request: Request; env: AdminEnv }) => {
	if (!env.RULES) return json({ error: 'not_configured' }, 503);
	const u = new URL(request.url);
	const insee = u.searchParams.get('insee');
	const lat = Number(u.searchParams.get('lat')), lon = Number(u.searchParams.get('lon'));
	if (u.searchParams.has('lat') && Number.isFinite(lat) && Number.isFinite(lon) && lat > 41 && lat < 52 && lon > -6 && lon < 10) {
		const r = Math.min(Math.max(Number(u.searchParams.get('r')) || 300, 50), 1000);
		const dLat = r / 111000, dLon = r / (111000 * Math.cos((lat * Math.PI) / 180));
		const res = await env.RULES.prepare(`${SEG_SELECT} WHERE s.lat BETWEEN ? AND ? AND s.lon BETWEEN ? AND ? ORDER BY (s.lat - ?) * (s.lat - ?) + (s.lon - ?) * (s.lon - ?) * 0.43 LIMIT 30`).bind(lat - dLat, lat + dLat, lon - dLon, lon + dLon, lat, lat, lon, lon).all();
		return json({ items: res.results });
	}
	const qAll = (u.searchParams.get('q') ?? '').trim().slice(0, 60);
	if (!insee && qAll.length >= 2) {
		const res = await env.RULES.prepare(`${SEG_SELECT} WHERE s.street LIKE ? ORDER BY s.street, s.id LIMIT 50`).bind(`%${qAll}%`).all();
		return json({ items: res.results });
	}
	if (!insee) {
		const r = await env.RULES.prepare("SELECT c.insee AS insee, c.name AS name, c.status AS status, c.manual_reason AS manual_reason, (SELECT COUNT(*) FROM segments s WHERE s.insee = c.insee) AS segments, (SELECT COUNT(*) FROM segments s WHERE s.insee = c.insee AND s.status = 'review') AS review FROM communes c ORDER BY review DESC, c.name LIMIT 500").all();
		return json({ items: r.results });
	}
	if (!/^\w{4,6}$/.test(insee)) return json({ error: 'invalid' }, 400);
	const status = u.searchParams.get('status');
	if (status && !STATUS.includes(status)) return json({ error: 'invalid' }, 400);
	const q = (u.searchParams.get('q') ?? '').slice(0, 60);
	const r = await env.RULES.prepare(
		`SELECT s.id AS id, s.street AS street, s.side AS side, s.from_street AS from_street, s.to_street AS to_street, s.fee AS fee, s.zone AS zone, s.max_minutes AS max_minutes, s.price_note AS price_note, s.text_fr AS text_fr, s.source_url AS source_url, s.status AS status, s.agreement AS agreement,
		 o.fee AS o_fee, o.zone AS o_zone, o.max_minutes AS o_max, o.price_note AS o_note, o.parking AS o_parking, o.source_url AS o_source, o.status AS o_status, o.updated_by AS o_by, o.updated_at AS o_at
		 FROM segments s LEFT JOIN segment_overrides o ON o.insee = s.insee AND o.street = s.street AND o.side = s.side AND o.from_street = COALESCE(s.from_street, '')
		 WHERE s.insee = ? AND (? = '' OR s.status = ?) AND (? = '' OR s.street LIKE ?) ORDER BY s.street, s.id LIMIT 200`
	).bind(insee, status ?? '', status ?? '', q, `%${q}%`).all();
	return json({ items: r.results });
};

export const onRequestPost = async ({ request, env, data }: { request: Request; env: AdminEnv & DispatchEnv; data: Record<string, unknown> }) => {
	if (!env.RULES) return json({ error: 'not_configured' }, 503);
	let b: Record<string, unknown>;
	try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
	const id = Number(b.id);
	if (!Number.isInteger(id)) return json({ error: 'invalid' }, 400);
	const seg = (await env.RULES.prepare('SELECT insee, street, side, COALESCE(from_street, \'\') AS from_street FROM segments WHERE id = ?').bind(id).all()).results[0] as { insee: string; street: string; side: string; from_street: string } | undefined;
	if (!seg) return json({ error: 'not_found' }, 404);
	const admin = String(data?.admin ?? 'unknown');
	const key = [seg.insee, seg.street, seg.side, seg.from_street];
	if (b.revert) {
		await env.RULES.prepare('DELETE FROM segment_overrides WHERE insee = ? AND street = ? AND side = ? AND from_street = ?').bind(...key).run();
		await env.RULES.prepare("INSERT INTO admin_audit (admin, action, target) VALUES (?, 'segment_revert', ?)").bind(admin, `${seg.insee}/${seg.street}/${seg.side}/${seg.from_street}`).run();
	} else {
		const p = cleanSegmentPatch(b);
		if (!p) return json({ error: 'invalid' }, 400);
		await env.RULES.prepare('INSERT INTO segment_overrides (insee, street, side, from_street) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(...key).run();
		const cols = Object.keys(p);
		await env.RULES.prepare(`UPDATE segment_overrides SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_by = ?, updated_at = datetime('now') WHERE insee = ? AND street = ? AND side = ? AND from_street = ?`).bind(...cols.map((c) => p[c]), admin, ...key).run();
		await env.RULES.prepare("INSERT INTO admin_audit (admin, action, target, detail) VALUES (?, 'segment_edit', ?, ?)").bind(admin, `${seg.insee}/${seg.street}/${seg.side}/${seg.from_street}`, JSON.stringify(p)).run();
	}
	return json({ ok: true, deploy: await dispatchDeploy(env) });
};
