export const LANGS = ['fr', 'en', 'zh'] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAMES: Record<Lang, string> = { fr: 'Français', en: 'English', zh: '中文' };

export const dict = {
	fr: {
		fbThanks: 'Merci ! Votre signalement sera examiné.', fb_wrong_info: 'Information erronée', fb_closed: 'Parking fermé', fb_missing: 'Information manquante', fb_other: 'Autre', fbMessage: 'Décrivez la correction (source si possible)', fbContact: 'Contact (facultatif)', fbSend: 'Envoyer', fbError: 'Échec de l\'envoi, réessayez.',
		now_free: 'Gratuit en ce moment', now_paid: 'Payant en ce moment', now_closed: 'Fermé en ce moment', now_unknown: 'Statut actuel à vérifier', until: 'jusqu\'à',
		legal: 'Mentions légales',
		parkingIn: 'Parkings à',
		layer_ev: 'Bornes de recharge', layer_pmr: 'Places PMR', layer_delivery: 'Livraisons', layer_street: 'Stationnement sur rue (OSM)', side: 'Côté', fee: 'Tarif', zoomHint: 'Zoomez pour afficher les couches', zoomPlaces: 'Zoomez pour afficher les parkings', points: 'points de charge', access: 'Accès',
		faq: 'FAQ', opendata: 'Données ouvertes',
		visitorRate: 'Tarif visiteur',
		legend: 'Légende', legendCluster: 'Regroupement de parkings (zoomez pour séparer)', kind_garage: 'Parking souterrain / couvert', kind_surface: 'Parking en plein air', kind_pr: 'Parking-relais P+R', kind_shop: 'Centre commercial / supermarché', kind_street: 'Stationnement sur rue',
		navigate: 'Itinéraire', nav_google: 'Google Maps', nav_apple: 'Plans', nav_waze: 'Waze', streetView: 'Street View',
		satellite: 'Satellite', mapPlan: 'Plan',
		destPlaceholder: 'Où allez-vous ? (adresse)', destNone: 'Aucun parking trouvé à moins d\'1 km', openNow: 'Ouvert maintenant', walkMin: '{n} min à pied', totalMin: '~{n} min au total (trajet + marche)',
		tagline: 'Trouvez où vous garer, gratuitement ou pas', all: 'Tous', garage: 'Parkings couverts', park_ride: 'Parkings-relais', mall: 'Centres commerciaux',
		supermarket: 'Supermarchés', municipal: 'Parkings municipaux', other: 'Autres', freeNow: 'Gratuit maintenant', 
		free: 'Gratuit', conditional: 'Gratuit sous conditions', paid: 'Payant', unknown: 'À vérifier',
		spaces: 'Places', hours: 'Horaires', rate: 'Tarifs', rule: 'Règle de gratuité', operator: 'Exploitant', address: 'Adresse',
		confidence: 'Fiabilité', high: 'Élevée', medium: 'Moyenne', low: 'Faible', sources: 'Sources', checked: 'Vérifié le',
		noData: 'Pas de données', details: 'Détails', back: 'Retour à la carte', approx: 'Position approximative', notes: 'Remarques',
		calcTitle: 'Estimer le coût', calcDuration: 'Durée', calcExact: 'Coût', calcBetween: 'Entre {a} € et {b} €', calcNone: 'Pas de tarif connu pour cette durée', calcNote: 'Estimation selon les tarifs connus ; ne pas extrapoler entre deux paliers.',
		favorites: 'Mes favoris', favAdd: 'Ajouter aux favoris', favRemove: 'Retirer des favoris', favEmpty: 'Aucun favori pour le moment.', favOff: 'Cette fonction n\'est pas encore activée.', favNote: 'Les favoris sont enregistrés uniquement sur cet appareil.',
		remTitle: 'Rappel de fin de stationnement', remLead: 'Prévenir', remSetBtn: 'Activer le rappel', remSet: 'Rappel enregistré.', remNoPerm: 'Notifications refusées : autorisez-les dans le navigateur.', remNote: 'Le rappel s\'affiche seulement si le site ou l\'application est ouvert (même en arrière-plan) ; il est stocké sur cet appareil.', remNotifyTitle: 'Fin de stationnement', remIn: 'dans {n} min', remNow: 'maintenant',
		revTitle: 'Avis', revNone: 'Aucun avis pour le moment.', revRating: 'Note', revComment: 'Votre avis (facultatif)', revSend: 'Envoyer', revLogout: 'Se déconnecter', revLogin: 'Connectez-vous pour donner votre avis :', revPending: 'Merci ! Votre avis sera publié après modération.', revLimit: 'Trop d\'avis aujourd\'hui, réessayez demain.', revError: 'Échec de l\'envoi, réessayez.', revNote: 'Les avis sont modérés. Nous ne conservons que votre identifiant de connexion et votre prénom ou pseudo, pas votre e-mail.',
		phTitle: 'Photos', phNone: 'Aucune photo pour le moment.', phAdd: 'Ajouter une photo (JPEG, PNG ou WebP, 3 Mo max)', phType: 'Format non pris en charge (JPEG, PNG ou WebP).', phSize: 'Fichier trop volumineux (3 Mo max).', phPending: 'Merci ! Votre photo sera publiée après modération.', phNote: 'Les photos sont modérées. Ne publiez pas de visages ni de plaques d\'immatriculation lisibles.',
		count: 'lieux affichés', h1: 'Tarif 1 h', h2: 'Tarif 2 h', h24: 'Tarif 24 h', feedback: 'Signaler une erreur', feedbackSoon: 'Le formulaire de correction arrive bientôt.'
	},
	en: {
		fbThanks: 'Thanks! Your report will be reviewed.', fb_wrong_info: 'Wrong information', fb_closed: 'Closed', fb_missing: 'Missing information', fb_other: 'Other', fbMessage: 'Describe the correction (with a source if possible)', fbContact: 'Contact (optional)', fbSend: 'Send', fbError: 'Could not send, please retry.',
		now_free: 'Free right now', now_paid: 'Paid right now', now_closed: 'Closed right now', now_unknown: 'Current status to be verified', until: 'until',
		legal: 'Legal & privacy',
		parkingIn: 'Parking in',
		layer_ev: 'EV chargers', layer_pmr: 'Disabled spaces', layer_delivery: 'Delivery bays', layer_street: 'On-street parking (OSM)', side: 'Side', fee: 'Fee', zoomHint: 'Zoom in to show the layers', zoomPlaces: 'Zoom in to show parking places', points: 'charge points', access: 'Access',
		faq: 'FAQ', opendata: 'Open data',
		visitorRate: 'Visitor rate',
		legend: 'Legend', legendCluster: 'Cluster of car parks (zoom in to split)', kind_garage: 'Underground / covered car park', kind_surface: 'Open-air car park', kind_pr: 'Park & Ride (P+R)', kind_shop: 'Shopping centre / supermarket', kind_street: 'On-street parking',
		navigate: 'Navigate', nav_google: 'Google Maps', nav_apple: 'Apple Maps', nav_waze: 'Waze', streetView: 'Street View',
		satellite: 'Satellite', mapPlan: 'Map',
		destPlaceholder: 'Where are you going? (address)', destNone: 'No parking found within 1 km', openNow: 'Open now', walkMin: '{n} min walk', totalMin: '~{n} min total (drive + walk)',
		tagline: 'Find where to park, free or not', all: 'All', garage: 'Car parks', park_ride: 'Park & Ride', mall: 'Shopping centres',
		supermarket: 'Supermarkets', municipal: 'Municipal car parks', other: 'Other', freeNow: 'Free now',
		free: 'Free', conditional: 'Free with conditions', paid: 'Paid', unknown: 'To be verified',
		spaces: 'Spaces', hours: 'Hours', rate: 'Rates', rule: 'Free parking rule', operator: 'Operator', address: 'Address',
		confidence: 'Confidence', high: 'High', medium: 'Medium', low: 'Low', sources: 'Sources', checked: 'Checked on',
		noData: 'No data', details: 'Details', back: 'Back to map', approx: 'Approximate location', notes: 'Notes',
		calcTitle: 'Estimate the cost', calcDuration: 'Duration', calcExact: 'Cost', calcBetween: 'Between {a} € and {b} €', calcNone: 'No known rate for this duration', calcNote: 'Estimate from known rates; values between two steps are shown as a range.',
		favorites: 'My favourites', favAdd: 'Add to favourites', favRemove: 'Remove from favourites', favEmpty: 'No favourites yet.', favOff: 'This feature is not enabled yet.', favNote: 'Favourites are stored on this device only.',
		remTitle: 'Parking expiry reminder', remLead: 'Notify me', remSetBtn: 'Set reminder', remSet: 'Reminder saved.', remNoPerm: 'Notifications are blocked: allow them in your browser.', remNote: 'The reminder only shows while the site or app is open (even in the background); it is stored on this device.', remNotifyTitle: 'Parking expiring', remIn: 'in {n} min', remNow: 'now',
		revTitle: 'Reviews', revNone: 'No reviews yet.', revRating: 'Rating', revComment: 'Your review (optional)', revSend: 'Submit', revLogout: 'Log out', revLogin: 'Log in to leave a review:', revPending: 'Thanks! Your review will be published after moderation.', revLimit: 'Too many reviews today, try again tomorrow.', revError: 'Could not send, please retry.', revNote: 'Reviews are moderated. We only keep your login ID and first name or username, not your email.',
		phTitle: 'Photos', phNone: 'No photos yet.', phAdd: 'Add a photo (JPEG, PNG or WebP, max 3 MB)', phType: 'Unsupported format (JPEG, PNG or WebP).', phSize: 'File too large (max 3 MB).', phPending: 'Thanks! Your photo will be published after moderation.', phNote: 'Photos are moderated. Please do not post identifiable faces or readable licence plates.',
		count: 'places shown', h1: '1 h rate', h2: '2 h rate', h24: '24 h rate', feedback: 'Report an error', feedbackSoon: 'The correction form is coming soon.'
	},
	zh: {
		fbThanks: '谢谢！我们会审核你的反馈。', fb_wrong_info: '信息有误', fb_closed: '已关闭', fb_missing: '信息缺失', fb_other: '其他', fbMessage: '请描述需要更正的内容（最好附来源）', fbContact: '联系方式（选填）', fbSend: '提交', fbError: '提交失败，请重试。',
		now_free: '现在免费', now_paid: '现在收费', now_closed: '现在关闭', now_unknown: '当前状态待核实', until: '至',
		legal: '法律与隐私',
		parkingIn: '停车：',
		layer_ev: '充电桩', layer_pmr: '无障碍车位', layer_delivery: '送货区', layer_street: '路边停车（OSM）', side: '位置', fee: '收费', zoomHint: '放大地图以显示图层', zoomPlaces: '放大地图以显示停车位', points: '个充电点', access: '使用条件',
		faq: '常见问题', opendata: '开放数据',
		visitorRate: '访客价格',
		legend: '图例', legendCluster: '停车场聚合（放大后拆开）', kind_garage: '地下 / 有顶停车库', kind_surface: '露天停车场', kind_pr: '换乘停车场 P+R', kind_shop: '商场 / 超市', kind_street: '路边停车',
		navigate: '导航', nav_google: 'Google 地图', nav_apple: 'Apple 地图', nav_waze: 'Waze', streetView: '街景',
		satellite: '卫星图', mapPlan: '地图',
		destPlaceholder: '要去哪里？输入地址', destNone: '1 公里内没有找到停车场', openNow: '现在开放', walkMin: '步行 {n} 分钟', totalMin: '合计约 {n} 分钟（开车+步行）',
		tagline: '找到能停车的地方，免费或收费一目了然', all: '全部', garage: '停车场库', park_ride: '换乘停车场 P+R', mall: '商场',
		supermarket: '超市', municipal: '市政停车场', other: '其他', freeNow: '现在免费',
		free: '免费', conditional: '有条件免费', paid: '收费', unknown: '待核实',
		spaces: '车位数', hours: '开放时间', rate: '价格', rule: '免费规则', operator: '运营方', address: '地址',
		confidence: '置信度', high: '高', medium: '中', low: '低', sources: '来源', checked: '核对日期',
		noData: '暂无数据', details: '详情', back: '返回地图', approx: '位置为近似值', notes: '备注',
		calcTitle: '费用估算', calcDuration: '停车时长', calcExact: '费用', calcBetween: '约 {a} € 至 {b} €', calcNone: '该时长暂无已知价格', calcNote: '按已知价目估算；两档之间只给区间，不做推测。',
		favorites: '我的收藏', favAdd: '收藏', favRemove: '取消收藏', favEmpty: '还没有收藏。', favOff: '该功能尚未开启。', favNote: '收藏只保存在这台设备上。',
		remTitle: '停车到期提醒', remLead: '提前', remSetBtn: '设置提醒', remSet: '提醒已保存。', remNoPerm: '通知被拒绝：请在浏览器里允许通知。', remNote: '只有网站或应用开着（含后台）时才会提醒；提醒只保存在这台设备上。', remNotifyTitle: '停车即将到期', remIn: '{n} 分钟后', remNow: '现在',
		revTitle: '评价', revNone: '还没有评价。', revRating: '评分', revComment: '写点评论（选填）', revSend: '提交', revLogout: '退出登录', revLogin: '登录后才能评价：', revPending: '谢谢！评价审核通过后会显示。', revLimit: '今天评价太多了，明天再试。', revError: '提交失败，请重试。', revNote: '评价会经过审核。我们只保存登录标识和名字或用户名，不保存邮箱。',
		phTitle: '照片', phNone: '还没有照片。', phAdd: '上传照片（JPEG、PNG 或 WebP，最大 3 MB）', phType: '不支持的格式（仅 JPEG、PNG、WebP）。', phSize: '文件太大（最大 3 MB）。', phPending: '谢谢！照片审核通过后会显示。', phNote: '照片会经过审核。请不要上传能辨认的人脸或清晰的车牌。',
		count: '个地点', h1: '1 小时', h2: '2 小时', h24: '24 小时', feedback: '纠错反馈', feedbackSoon: '纠错表单即将上线。'
	}
} as const;

export type Key = keyof (typeof dict)['fr'];
export const t = (lang: Lang, k: string): string => (dict[lang] as Record<string, string>)[k] ?? k;
