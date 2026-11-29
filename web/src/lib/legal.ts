import type { Lang } from './i18n';

export type Section = { h: string; p: string[] };
export type LegalDoc = { title: string; updated: string; sections: Section[] };

// 联系邮箱与运营方由站长在构建时通过 VITE_CONTACT_EMAIL 提供；未配置时显示占位说明，不编造
export const CONTACT_EMAIL: string = import.meta.env.VITE_CONTACT_EMAIL || '';

export const LEGAL: Record<Lang, LegalDoc> = {
	fr: {
		title: 'Mentions légales, confidentialité et données',
		updated: 'Dernière mise à jour : 28 novembre 2026',
		sections: [
			{ h: 'Éditeur et contact', p: ['Site édité à titre non commercial par son administrateur. Contact : voir ci-dessous. [Identité de l’éditeur à compléter avant la mise en ligne.]'] },
			{ h: 'Données personnelles (RGPD)', p: [
				'La consultation de la carte ne nécessite ni compte ni cookie de suivi. Si activée, la mesure d’audience repose uniquement sur Cloudflare Web Analytics (sans cookie, données agrégées).',
				'Si vous envoyez un signalement de correction, nous enregistrons : l’identifiant du lieu, le type de signalement, votre message, la langue de la page, et votre contact si vous le renseignez (facultatif). Le signalement peut être anonyme.',
				'Finalité : corriger et améliorer les données. Base légale : intérêt légitime. Les signalements ne sont conservés que le temps nécessaire à leur traitement.',
				'Protection anti-robots : le formulaire utilise Cloudflare Turnstile, qui peut traiter votre adresse IP et des données techniques du navigateur. Le site est hébergé par Cloudflare.',
				'Vos droits : accès, rectification, effacement, opposition, limitation. Vous pouvez aussi saisir la CNIL (www.cnil.fr).'
			] },
			{ h: 'Licence et attribution des données', p: [
				'Les données propres au site et les contributions des utilisateurs sont publiées sous licence ODbL 1.0 (Open Database License). En envoyant un signalement, vous acceptez qu’il soit réutilisé sous cette licence.',
				'Données OpenStreetMap © les contributeurs d’OpenStreetMap, licence ODbL — openstreetmap.org/copyright. Fond de carte : OpenFreeMap / OpenMapTiles / OpenStreetMap ; imagerie satellite : © Esri, Maxar, Earthstar Geographics et la communauté GIS User Community ; photos de rue : Mapillary (CC BY-SA). Recherche de lieux : Photon (Komoot, données OpenStreetMap) ; recherche d’adresses : Base Adresse Nationale.',
				'Autres sources (licence selon le jeu de données : Licence Ouverte Etalab ou ODbL) : Ville de Paris (opendata.paris.fr), Île-de-France Mobilités (data.iledefrance-mobilites.fr), data.gouv.fr / transport.data.gouv.fr (BNLS, Saemes, Indigo), et pages publiques des exploitants citées sur chaque fiche.',
				'Chaque fiche indique ses sources et un niveau de fiabilité. Quand une information est incertaine, le site affiche « Pas de données » ou « À vérifier » plutôt qu’une estimation.'
			] },
			{ h: 'Hébergeur', p: ['Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, États-Unis (hébergement et réseau de diffusion). Directeur de la publication : [nom à compléter].'] },
			{ h: 'Comptes, avis et photos', p: [
				'Ces fonctions ne sont disponibles que si elles sont activées. Pour publier un avis ou une photo, vous vous connectez via GitHub ou Google : nous conservons un identifiant technique, votre nom d’affichage et, le cas échéant, votre avatar, ainsi que le contenu publié. Un cookie de session strictement nécessaire est déposé après connexion.',
				'Les avis et photos sont modérés a posteriori ; ils peuvent être masqués ou supprimés s’ils sont illicites, hors sujet ou contiennent des données personnelles (visages, plaques d’immatriculation). Vous pouvez demander la suppression de votre compte et de vos contenus en écrivant au contact ci-dessous.'
			] },
			{ h: 'Stockage local et cookies', p: ['Vos favoris, rappels de stationnement et dernière position de carte sont stockés uniquement dans votre navigateur (stockage local) ; ils ne sont pas envoyés à nos serveurs. Aucun cookie publicitaire ni de suivi n’est utilisé.'] },
			{ h: 'Conditions générales d’utilisation', p: [
				'Le service est gratuit et fourni « en l’état », sans garantie d’exactitude ni de disponibilité. L’éditeur peut modifier ou interrompre le service à tout moment.',
				'Vous vous engagez à ne pas publier de contenu illicite, trompeur ou portant atteinte aux droits de tiers, et à ne pas extraire massivement les données hors des fichiers ouverts proposés (voir la page Données).',
				'Droit applicable : droit français. [Médiateur de la consommation / juridiction : à compléter si nécessaire.]'
			] },
			{ h: 'Avertissement', p: ['Les informations sont fournies à titre indicatif et peuvent être inexactes ou périmées. Vérifiez toujours la signalisation sur place ; l’éditeur n’est pas responsable des amendes ou dommages liés à leur utilisation.'] }
		]
	},
	en: {
		title: 'Legal notice, privacy and data',
		updated: 'Last updated: 28 November 2026',
		sections: [
			{ h: 'Publisher and contact', p: ['This site is run non-commercially by its administrator. Contact: see below. [Publisher identity to be completed before launch.]'] },
			{ h: 'Personal data (GDPR)', p: [
				'Browsing the map needs no account and sets no tracking cookie. If enabled, audience measurement uses only Cloudflare Web Analytics (cookie-free, aggregated).',
				'If you submit a correction report we store: the place ID, the report type, your message, the page language, and your contact if you provide one (optional). Reports can be anonymous.',
				'Purpose: correcting and improving the data. Legal basis: legitimate interest. Reports are kept only as long as needed to process them.',
				'Bot protection: the form uses Cloudflare Turnstile, which may process your IP address and browser technical data. The site is hosted by Cloudflare.',
				'Your rights: access, rectification, erasure, objection, restriction. You may also lodge a complaint with the CNIL (www.cnil.fr).'
			] },
			{ h: 'Data licence and attribution', p: [
				'The site’s own data and user contributions are published under the ODbL 1.0 (Open Database License). By submitting a report you agree it may be reused under this licence.',
				'Contains OpenStreetMap data © OpenStreetMap contributors, ODbL — openstreetmap.org/copyright. Base map: OpenFreeMap / OpenMapTiles / OpenStreetMap; satellite imagery: © Esri, Maxar, Earthstar Geographics and the GIS User Community; street photos: Mapillary (CC BY-SA). Place search: Photon (Komoot, OpenStreetMap data); address search: Base Adresse Nationale.',
				'Other sources (licence depends on the dataset: Licence Ouverte Etalab or ODbL): City of Paris (opendata.paris.fr), Île-de-France Mobilités (data.iledefrance-mobilites.fr), data.gouv.fr / transport.data.gouv.fr (BNLS, Saemes, Indigo), and the operators’ public pages cited on each place.',
				'Each place shows its sources and a confidence level. When information is uncertain the site shows “No data” or “To be verified” rather than a guess.'
			] },
			{ h: 'Hosting', p: ['Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, USA (hosting and CDN). Publication director: [name to be completed].'] },
			{ h: 'Accounts, reviews and photos', p: [
				'These features are only available when enabled. To post a review or photo you sign in with GitHub or Google: we keep a technical ID, your display name and, where provided, your avatar, plus the content you post. A strictly necessary session cookie is set after sign-in.',
				'Reviews and photos are moderated after publication; they may be hidden or removed if unlawful, off-topic or containing personal data (faces, licence plates). You can ask for your account and content to be deleted by writing to the contact below.'
			] },
			{ h: 'Local storage and cookies', p: ['Your favourites, parking reminders and last map position are stored only in your browser (local storage) and are not sent to our servers. No advertising or tracking cookies are used.'] },
			{ h: 'Terms of use', p: [
				'The service is free and provided “as is”, with no guarantee of accuracy or availability. The publisher may change or stop the service at any time.',
				'You agree not to post unlawful, misleading or rights-infringing content, and not to bulk-scrape the data outside the open files offered (see the Data page).',
				'Governing law: French law. [Consumer mediator / jurisdiction: to be completed if needed.]'
			] },
			{ h: 'Disclaimer', p: ['Information is indicative and may be inaccurate or outdated. Always check the signs on site; the publisher is not liable for fines or damages resulting from its use.'] }
		]
	},
	zh: {
		title: '法律声明、隐私与数据说明',
		updated: '最后更新：2026 年 11 月 28 日',
		sections: [
			{ h: '运营方与联系方式', p: ['本站由管理员以非商业方式运营。联系方式见下方。【运营方身份信息需在上线前补全。】'] },
			{ h: '个人数据（GDPR）', p: [
				'浏览地图不需要账号，也不设置追踪 Cookie，如启用统计，仅使用 Cloudflare Web Analytics（无 Cookie、聚合数据）。',
				'如果你提交纠错反馈，我们会保存：地点编号、反馈类型、你的留言、页面语言，以及你自愿填写的联系方式。反馈可以匿名。',
				'目的：更正和改进数据。法律依据：正当利益。反馈仅在处理所需期间内保留。',
				'防机器人：表单使用 Cloudflare Turnstile，它可能处理你的 IP 地址和浏览器技术信息。本站托管在 Cloudflare。',
				'你的权利：访问、更正、删除、反对、限制处理；也可向法国数据保护机构 CNIL（www.cnil.fr）投诉。'
			] },
			{ h: '数据许可与署名', p: [
				'本站自有数据和用户提交的内容采用 ODbL 1.0（开放数据库许可）发布。提交反馈即表示你同意其按该许可被再使用。',
				'包含 OpenStreetMap 数据 © OpenStreetMap 贡献者，ODbL 许可 — openstreetmap.org/copyright。底图：OpenFreeMap / OpenMapTiles / OpenStreetMap；卫星影像：© Esri、Maxar、Earthstar Geographics 及 GIS User Community；街景照片：Mapillary（CC BY-SA）。地点搜索：Photon（Komoot，OpenStreetMap 数据）；地址搜索：法国国家地址库（BAN）。',
				'其他来源（许可视数据集而定：Etalab 开放许可或 ODbL）：巴黎市开放数据（opendata.paris.fr）、法兰西岛交通局（data.iledefrance-mobilites.fr）、data.gouv.fr / transport.data.gouv.fr（BNLS、Saemes、Indigo），以及各地点页面所列的运营方公开页面。',
				'每个地点都标明来源和置信度。信息不确定时，本站显示“暂无数据”或“待核实”，不做猜测。'
			] },
			{ h: '托管方', p: ['Cloudflare, Inc.，101 Townsend St, San Francisco, CA 94107, USA（托管与 CDN）。出版负责人：【姓名待补全】。'] },
			{ h: '账号、评价与照片', p: [
				'这些功能仅在启用后可用。发布评价或照片需通过 GitHub 或 Google 登录：我们保存技术标识、显示名称（如有则含头像）以及你发布的内容。登录后会设置一个严格必要的会话 Cookie。',
				'评价和照片事后审核；违法、离题或包含个人信息（人脸、车牌）的内容可能被隐藏或删除。你可以通过下方联系方式要求删除账号及内容。'
			] },
			{ h: '本地存储与 Cookie', p: ['收藏、停车提醒和上次地图位置只保存在你的浏览器本地，不会发送到我们的服务器。不使用广告或跟踪类 Cookie。'] },
			{ h: '使用条款', p: [
				'本服务免费，按"现状"提供，不保证准确性或可用性。运营方可随时修改或终止服务。',
				'你同意不发布违法、误导或侵犯他人权利的内容，也不在"数据"页提供的开放文件之外批量抓取数据。',
				'适用法律：法国法律。【消费者调解员 / 管辖法院：如需要请补全。】'
			] },
			{ h: '免责声明', p: ['信息仅供参考，可能不准确或已过期。请务必以现场标志为准；使用本站信息造成的罚单或损失，运营方不承担责任。'] }
		]
	}
};
