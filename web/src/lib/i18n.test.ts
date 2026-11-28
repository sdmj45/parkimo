import { describe, it, expect } from 'vitest';
import { dict, LANGS } from './i18n';

describe('三语翻译齐全', () => {
	const keys = (l: string) => Object.keys((dict as Record<string, Record<string, string>>)[l]).sort();
	for (const l of LANGS.filter((x) => x !== 'fr'))
		it(`${l} 与 fr 的键完全一致`, () => {
			const fr = keys('fr'), other = keys(l);
			expect(fr.filter((k) => !other.includes(k)), `${l} 缺少`).toEqual([]);
			expect(other.filter((k) => !fr.includes(k)), `${l} 多出`).toEqual([]);
		});
	it('没有空翻译，占位符一致', () => {
		const d = dict as Record<string, Record<string, string>>;
		for (const k of Object.keys(d.fr)) {
			const ph = (l: string) => (d[l][k].match(/\{\w+\}/g) ?? []).sort().join();
			for (const l of LANGS) expect(d[l][k]?.trim(), `${l}.${k}`).toBeTruthy();
			expect(ph('en'), k).toBe(ph('fr'));
			expect(ph('zh'), k).toBe(ph('fr'));
		}
	});
});
