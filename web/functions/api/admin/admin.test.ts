import { describe, it, expect } from 'vitest';
import { verifyAccess, signSession, parseAdmins, type AdminEnv } from './_middleware';

const env = { ADMIN_GITHUB_CLIENT_ID: 'id', ADMIN_GITHUB_CLIENT_SECRET: 's', SESSION_SECRET: 'secret-1', ADMIN_GITHUB_IDS: '111:admin-1, 222:admin-2' } as AdminEnv;
const req = (c?: string) => new Request('https://x/api/admin/feedback', { headers: c ? { cookie: c } : {} });
const cookie = async (gh: number, secret = 'secret-1', now = Date.now()) => `admin_session=${await signSession(gh, secret, now)}`;

describe('admin auth (GitHub OAuth 会话)', () => {
	it('未配置 → 503', async () => expect(await verifyAccess(req(), {} as AdminEnv)).toMatchObject({ status: 503 }));
	it('白名单格式有误 → 503', async () => expect(await verifyAccess(req(), { ...env, ADMIN_GITHUB_IDS: 'abc:admin-1' })).toMatchObject({ status: 503 }));
	it('无 Cookie → 401', async () => expect(await verifyAccess(req(), env)).toMatchObject({ status: 401 }));
	it('合法管理员通过，返回内部 id', async () => expect(await verifyAccess(req(await cookie(222)), env)).toEqual({ admin: 'admin-2' }));
	it('不在白名单 → 403', async () => expect(await verifyAccess(req(await cookie(333)), env)).toMatchObject({ status: 403 }));
	it('用别的密钥签名 → 401', async () => expect(await verifyAccess(req(await cookie(111, 'other')), env)).toMatchObject({ status: 401 }));
	it('过期 → 401', async () => expect(await verifyAccess(req(await cookie(111, 'secret-1', Date.now() - 13 * 3600e3)), env)).toMatchObject({ status: 401 }));
	it('被移出白名单立即失效', async () => expect(await verifyAccess(req(await cookie(222)), { ...env, ADMIN_GITHUB_IDS: '111:admin-1' })).toMatchObject({ status: 403 }));
	it('只认前 2 个管理员', () => expect([...parseAdmins('1:a,2:b,3:c').keys()]).toEqual([1, 2]));
});
