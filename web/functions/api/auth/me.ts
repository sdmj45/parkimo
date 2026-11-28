// GET /api/auth/me  → { user: {name} | null, providers: [...] }
import { enabled, notFound, json, currentUser, PROVIDERS, type AuthEnv } from '../../_lib/auth';

export const onRequestGet = async ({ request, env }: { request: Request; env: AuthEnv }) => {
	if (!enabled(env, 'reviews')) return notFound();
	const u = await currentUser(request, env);
	const e = env as unknown as Record<string, string | undefined>;
	return json({ user: u ? { name: u.name } : null, providers: (Object.keys(PROVIDERS) as (keyof typeof PROVIDERS)[]).filter((p) => e[PROVIDERS[p].id] && e[PROVIDERS[p].secret]) });
};
