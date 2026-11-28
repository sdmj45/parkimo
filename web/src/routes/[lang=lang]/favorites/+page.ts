import { LANGS } from '$lib/i18n';
// 功能关闭时导航里没有入口，需显式声明要预渲染的路径
export const entries = () => LANGS.map((lang) => ({ lang }));
