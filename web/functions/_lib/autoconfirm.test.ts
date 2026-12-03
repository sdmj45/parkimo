import { describe, it, expect } from 'vitest';
import { decide, cleanVote, submitterHash } from './autoconfirm';

const v = (s: string, value: string) => ({ submitter: s, value });
describe('decide', () => {
	it('3 名独立用户一致 → 采纳', () => expect(decide([v('a', 'free'), v('b', 'free'), v('c', 'free')])).toEqual({ action: 'adopt', value: 'free' }));
	it('同一人多次只算一票', () => expect(decide([v('a', 'free'), v('a', 'free'), v('a', 'free')])).toEqual({ action: 'wait', votes: 1 }));
	it('2 票 → 等待', () => expect(decide([v('a', 'paid'), v('b', 'paid')])).toEqual({ action: 'wait', votes: 2 }));
	it('有冲突值 → 人工', () => expect(decide([v('a', 'free'), v('b', 'free'), v('c', 'free'), v('d', 'paid')])).toMatchObject({ action: 'conflict' }));
	it('同一人改口取最后一次', () => expect(decide([v('a', 'paid'), v('a', 'free'), v('b', 'free'), v('c', 'free')])).toEqual({ action: 'adopt', value: 'free' }));
	it('空提交者（无 IP）不计票', () => expect(decide([v('', 'free'), v('', 'free'), v('', 'free')])).toEqual({ action: 'wait', votes: 0 }));
});
describe('cleanVote', () => {
	it('合法/非法', () => {
		expect(cleanVote('fee', 'free')).toEqual({ field: 'fee', value: 'free' });
		expect(cleanVote('fee', 'cheap')).toBeNull();
		expect(cleanVote('spaces', 12)).toEqual({ field: 'spaces', value: '12' });
		expect(cleanVote('spaces', -1)).toBeNull();
		expect(cleanVote('hours', 'x')).toBeNull();
	});
});
describe('submitterHash', () => {
	it('同 IP 稳定，不同 IP/盐不同', async () => {
		expect(await submitterHash('1.1.1.1', 's')).toBe(await submitterHash('1.1.1.1', 's'));
		expect(await submitterHash('1.1.1.1', 's')).not.toBe(await submitterHash('1.1.1.2', 's'));
		expect(await submitterHash(null, 's')).toBe('');
	});
});
