// 客户端时钟：预渲染时为 null（不显示"现在"状态，避免把构建时刻写进静态页），挂载后每分钟刷新
export const clock = $state<{ t: Date | null }>({ t: null });
export function startClock() {
	clock.t = new Date();
	const id = setInterval(() => (clock.t = new Date()), 60000);
	return () => clearInterval(id);
}
