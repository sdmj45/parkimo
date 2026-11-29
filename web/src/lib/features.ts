// 功能开关：构建时设置 VITE_FEATURES（逗号分隔）；未设置（或为空）时默认开启 favorites、reminders（不需要账号）。
// 要关闭全部可设为 none。
// 可用：favorites（收藏）、remember（记住地图位置）、reminders（停车到期提醒）、reviews（登录与评价）、photos（照片）
const DEFAULT_ON = 'favorites,reminders';
const ON = new Set(((import.meta.env.VITE_FEATURES as string | undefined) || DEFAULT_ON).split(',').map((s) => s.trim()).filter(Boolean));
export type Feature = 'favorites' | 'remember' | 'reminders' | 'reviews' | 'photos';
export const feature = (f: Feature): boolean => ON.has(f);
