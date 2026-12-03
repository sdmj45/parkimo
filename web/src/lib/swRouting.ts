// Service Worker 的缓存策略分流（纯函数，便于测试）
/** 街段图层会被后台随时修改并重新部署：必须网络优先，否则用户会先看到旧缓存（要刷新两次才变） */
export const isLiveLayer = (pathname: string): boolean => /^\/layers\//.test(pathname);
