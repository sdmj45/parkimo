import type { Lang } from './i18n';
export type QA = { q: string; a: string; sources: string[] };
const PARIS = ['https://www.paris.fr/pages/payer-son-stationnement-2129', 'https://www.paris.fr/pages/paris-reforme-son-stationnement-17981'];

export const FAQ_TITLE: Record<Lang, string> = { fr: 'Questions fréquentes', en: 'Frequently asked questions', zh: '常见问题' };

export const FAQ: Record<Lang, QA[]> = {
	fr: [
		{ q: 'Le stationnement est-il gratuit le dimanche à Paris ?', a: 'Oui pour le stationnement sur voirie : il est payant du lundi au samedi de 9h à 20h, et gratuit le dimanche et les jours fériés. Les parkings en ouvrage restent payants.', sources: PARIS },
		{ q: 'Le stationnement est-il gratuit en août à Paris ?', a: 'Non. Selon la Ville de Paris, la règle s’applique toute l’année, y compris en août : payant du lundi au samedi de 9h à 20h.', sources: PARIS },
		{ q: 'Que signifie « Gratuit maintenant » ?', a: 'Le site calcule, à l’heure de Paris, si un lieu est gratuit à cet instant d’après ses horaires et règles (jours fériés français inclus). Quand les règles d’un lieu ne sont pas connues, il affiche « À vérifier » et jamais une estimation.', sources: [] },
		{ q: 'D’où viennent les données ?', a: 'Données ouvertes (Ville de Paris, Île-de-France Mobilités, data.gouv.fr, OpenStreetMap) et pages publiques des exploitants. Chaque fiche indique ses sources, sa date de vérification et un niveau de fiabilité.', sources: [] },
		{ q: 'Comment signaler une erreur ?', a: 'Chaque fiche contient un formulaire « Signaler une erreur », utilisable sans compte. Un administrateur examine les signalements.', sources: [] }
	],
	en: [
		{ q: 'Is parking free on Sundays in Paris?', a: 'Yes for on-street parking: it is paid Monday to Saturday 9am–8pm and free on Sundays and public holidays. Underground car parks stay paid.', sources: PARIS },
		{ q: 'Is parking free in August in Paris?', a: 'No. According to the City of Paris the rule applies all year, including August: paid Monday to Saturday 9am–8pm.', sources: PARIS },
		{ q: 'What does “Free now” mean?', a: 'The site works out, in Paris time, whether a place is free at this moment from its hours and rules (French public holidays included). When a place’s rules are unknown it shows “To be verified”, never a guess.', sources: [] },
		{ q: 'Where does the data come from?', a: 'Open data (City of Paris, Île-de-France Mobilités, data.gouv.fr, OpenStreetMap) and operators’ public pages. Each place lists its sources, check date and a confidence level.', sources: [] },
		{ q: 'How do I report an error?', a: 'Each place has a “Report an error” form that works without an account. An administrator reviews the reports.', sources: [] }
	],
	zh: [
		{ q: '巴黎周日路边停车免费吗？', a: '免费。路边停车周一至周六 9:00–20:00 收费，周日和法定节假日免费；停车场库（ouvrage）仍然收费。', sources: PARIS },
		{ q: '巴黎 8 月路边停车免费吗？', a: '不免费。巴黎市政府说明该规则全年适用，包括 8 月：周一至周六 9:00–20:00 收费。', sources: PARIS },
		{ q: '“现在免费”是怎么判断的？', a: '网站按巴黎时间，根据地点的开放时间和收费规则（含法国法定节假日）计算此刻是否免费。规则未知的地点显示“待核实”，不会猜测。', sources: [] },
		{ q: '数据从哪里来？', a: '开放数据（巴黎市、法兰西岛交通局、data.gouv.fr、OpenStreetMap）和运营方公开页面。每个地点都标明来源、核对日期和置信度。', sources: [] },
		{ q: '怎么反馈错误？', a: '每个地点页面都有“纠错反馈”表单，无需注册账号，由管理员审核。', sources: [] }
	]
};
