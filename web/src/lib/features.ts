// 功能开关：构建时设置 VITE_FEATURES（逗号分隔），默认全部关闭。
// 可用：favorites（收藏）、remember（记住地图位置）、reminders（停车到期提醒）、reviews（登录与评价）、photos（照片）
const ON = new Set(((import.meta.env.VITE_FEATURES as string | undefined) ?? '').split(',').map((s) => s.trim()).filter(Boolean));
export type Feature = 'favorites' | 'remember' | 'reminders' | 'reviews' | 'photos';
export const feature = (f: Feature): boolean => ON.has(f);
