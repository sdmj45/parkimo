import type { Lang } from './i18n';
// OSM 路边停车取值 → 各语言的可读名称（未知取值原样显示）
const L: Record<string, Record<Lang, string>> = {
	street_side: { fr: 'Le long de la rue', en: 'Street side', zh: '路边' },
	lane: { fr: 'Sur la chaussée', en: 'On the carriageway', zh: '行车道旁' },
	on_kerb: { fr: 'Sur le trottoir', en: 'On the kerb', zh: '人行道上' },
	half_on_kerb: { fr: 'À cheval sur le trottoir', en: 'Half on kerb', zh: '半上人行道' },
	parallel: { fr: 'En long', en: 'Parallel', zh: '平行停放' },
	perpendicular: { fr: 'En bataille', en: 'Perpendicular', zh: '垂直停放' },
	diagonal: { fr: 'En épi', en: 'Diagonal', zh: '斜向停放' },
	left: { fr: 'gauche', en: 'left', zh: '左侧' },
	right: { fr: 'droite', en: 'right', zh: '右侧' },
	both: { fr: 'les deux côtés', en: 'both sides', zh: '两侧' },
	'left+right': { fr: 'les deux côtés', en: 'both sides', zh: '两侧' },
	longitudinal: { fr: 'En long', en: 'Parallel', zh: '平行停放' },
	bataille: { fr: 'En bataille', en: 'Perpendicular', zh: '垂直停放' },
	epi: { fr: 'En épi', en: 'Diagonal', zh: '斜向停放' },
	impair: { fr: 'côté impair', en: 'odd side', zh: '单号侧' },
	pair: { fr: 'côté pair', en: 'even side', zh: '双号侧' },
	mixte: { fr: 'Mixte (visiteurs + résidents)', en: 'Mixed (visitors + residents)', zh: '混合（访客+居民）' },
	rotatif: { fr: 'Rotatif', en: 'Short-stay', zh: '短时周转' }
};
export const streetLabel = (v: unknown, lang: Lang): string => {
	const s = String(v ?? '');
	return s.split('/').map((x) => L[x]?.[lang] ?? x).join(' / ');
};
