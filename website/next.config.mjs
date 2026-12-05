const basePath = process.env.SITE_BASE_PATH || '';
export default { output:'export', trailingSlash:true, basePath, env:{NEXT_PUBLIC_BASE_PATH:basePath}, devIndicators:false };
