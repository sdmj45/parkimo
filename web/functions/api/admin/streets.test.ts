import { describe, it, expect } from 'vitest';
import { cleanSegmentPatch } from './streets';

describe('cleanSegmentPatch', () => {
	it('合法字段', () => expect(cleanSegmentPatch({ fee: 'free', parking: 'no', status: 'verified', max_minutes: 120, source_url: 'https://a.fr/x', zone: ' verte ' })).toEqual({ fee: 'free', parking: 'no', status: 'verified', max_minutes: 120, source_url: 'https://a.fr/x', zone: 'verte' }));
	it('非法值 → null', () => {
		expect(cleanSegmentPatch({ fee: 'cheap' })).toBeNull();
		expect(cleanSegmentPatch({ parking: 'maybe' })).toBeNull();
		expect(cleanSegmentPatch({ source_url: 'http://a.fr' })).toBeNull();
		expect(cleanSegmentPatch({ max_minutes: -5 })).toBeNull();
		expect(cleanSegmentPatch({ id: 1 })).toBeNull();
	});
});
