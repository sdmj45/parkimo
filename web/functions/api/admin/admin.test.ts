import { describe, it, expect, vi, beforeAll } from 'vitest';
import { verifyAccess, type AdminEnv } from './_middleware';

const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
let kp: CryptoKeyPair, jwk: JsonWebKey;
const env = { ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', ACCESS_AUD: 'aud1', ADMIN_EMAILS: 'a@x.fr, B@x.fr' } as AdminEnv;

async function token(payload: Record<string, unknown>, k = kp.privateKey) {
	const h = enc({ alg: 'RS256', kid: 'k1' }), p = enc(payload);
	const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, new TextEncoder().encode(`${h}.${p}`))).toString('base64url');
	return `${h}.${p}.${sig}`;
}
const req = (t?: string) => new Request('https://x/api/admin/feedback', { headers: t ? { 'Cf-Access-Jwt-Assertion': t } : {} });
const good = { aud: ['aud1'], iss: 'https://team.cloudflareaccess.com', exp: Math.floor(Date.now() / 1000) + 600, email: 'b@x.fr' };

beforeAll(async () => {
	kp = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
	jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid: 'k1' } as JsonWebKey;
	vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ keys: [jwk] })));
});

describe('admin auth', () => {
	it('未配置 → 503', async () => expect(await verifyAccess(req(), {} as AdminEnv)).toMatchObject({ status: 503 }));
	it('无 token → 401', async () => expect(await verifyAccess(req(), env)).toMatchObject({ status: 401 }));
	it('合法管理员通过（邮箱不区分大小写）', async () => expect(await verifyAccess(req(await token(good)), env)).toEqual({ email: 'b@x.fr' }));
	it('非管理员 → 403', async () => expect(await verifyAccess(req(await token({ ...good, email: 'z@x.fr' })), env)).toMatchObject({ status: 403 }));
	it('aud 不符 → 403', async () => expect(await verifyAccess(req(await token({ ...good, aud: ['no'] })), env)).toMatchObject({ status: 403 }));
	it('过期 → 401', async () => expect(await verifyAccess(req(await token({ ...good, exp: 1 })), env)).toMatchObject({ status: 401 }));
	it('签名被篡改 → 401', async () => {
		const other = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
		expect(await verifyAccess(req(await token(good, other.privateKey)), env)).toMatchObject({ status: 401 });
	});
	it('只认前 2 个管理员', async () => expect(await verifyAccess(req(await token({ ...good, email: 'c@x.fr' })), { ...env, ADMIN_EMAILS: 'a@x.fr,b@x.fr,c@x.fr' })).toMatchObject({ status: 403 }));
});
