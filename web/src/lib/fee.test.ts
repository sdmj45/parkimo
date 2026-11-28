import { describe, it, expect } from 'vitest';
import { estimate, placePoints, streetPoints } from './fee';

describe('estimate', () => {
	const pts = placePoints({ rate: { tarif_1h: 5.4, tarif_2h: 10.8, tarif_24h: 48.6 } });
	it('价目点上给精确值', () => expect(estimate(2, pts)).toEqual({ min: 10.8, max: 10.8, exact: true }));
	it('点之间给区间，不插值', () => expect(estimate(3, pts)).toEqual({ min: 10.8, max: 48.6, exact: false }));
	it('低于最小点给 0 到该点', () => expect(estimate(0.5, pts)).toEqual({ min: 0, max: 5.4, exact: false }));
	it('超过最大点返回 null', () => expect(estimate(30, pts)).toBeNull());
	it('超过允许的最长时长返回 null', () => expect(estimate(7, streetPoints({ 1: 3, 6: 37.5 }), 6)).toBeNull());
	it('无价目返回 null', () => expect(estimate(1, [])).toBeNull());
});
