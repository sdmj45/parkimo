// 注意：此文件由 Node 直接加载，不能使用 $lib 别名
import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
	lang: (p: string) => (p === 'fr' || p === 'en' || p === 'zh' ? p : undefined)
});
