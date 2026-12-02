// Set by the server in the HTML shell. API target URLs are unrelated to this UI prefix.
export const basePath = document.querySelector<HTMLMetaElement>('meta[name="monitor-base-path"]')?.content ?? '/monitor';
export const appPath = (path = '/') => `${basePath}${path}`;
export const currentPath = () => location.pathname.slice(basePath.length) || '/';
export const preferenceKey = (name: string) => `swagger-monitor:${basePath || '/'}:${name}`;
