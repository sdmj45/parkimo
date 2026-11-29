// POST /api/route-rank  {o:[lat,lon], c:[[lat,lon],…≤20]} → {minutes:(number|null)[]|null}
// 永远返回 200；minutes 为 null 表示不可用，前端静默退回按距离排序。
import { driveMinutes, parseBody, cacheKey, kvStore, cacheStore, type RankEnv } from '../_lib/rank';

const reply = (minutes: unknown) => new Response(JSON.stringify({ minutes }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export const onRequestPost = async ({ request, env }: { request: Request; env: RankEnv }) => {
	try {
		const body = parseBody(await request.json());
		if (!body) return reply(null);
		const cache = (globalThis as unknown as { caches?: { default: Cache } }).caches?.default;
		const ck = cacheKey(body.o, body.c);
		const hit = await cache?.match(ck);
		if (hit) return reply(((await hit.json()) as { minutes: unknown }).minutes);
		const minutes = await driveMinutes(env, body.o, body.c, env.ORS_KV ? kvStore(env.ORS_KV) : cacheStore(cache as never));
		if (minutes) await cache?.put(ck, new Response(JSON.stringify({ minutes }), { headers: { 'cache-control': 'max-age=600' } }));
		return reply(minutes);
	} catch { return reply(null); }
};
