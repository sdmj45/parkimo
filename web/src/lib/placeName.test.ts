import { describe, expect, it } from 'vitest';
import { placeTitle } from './placeName';
import { streetLabel } from './streetLabels';

describe('placeTitle', () => {
	it('保留真实名称', () => expect(placeTitle({ name: 'Gentilly Centre Ville', type: 'garage' }, 'zh')).toBe('Gentilly Centre Ville'));
	it('Parking 之类的泛称用类型+地址区分', () => {
		expect(placeTitle({ name: 'Parking', type: 'other', address: 'Rue Auguste Blanqui' }, 'zh')).toBe('停车场 · Rue Auguste Blanqui');
		expect(placeTitle({ name: 'parking', type: 'garage', commune: 'Gentilly' }, 'en')).toContain('Gentilly');
	});
	it('没有地址时只显示类型', () => expect(placeTitle({ name: '', type: 'garage' }, 'zh')).toBe('停车场库'));
});
describe('streetLabel', () => {
	it('翻译已知取值，未知原样', () => {
		expect(streetLabel('street_side', 'zh')).toBe('路边');
		expect(streetLabel('foo', 'en')).toBe('foo');
	});
});
