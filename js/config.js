window.HIMSI_API_BASE_URL = '';
window.himsiApiUrl = function (path) {
  const baseUrl = window.HIMSI_API_BASE_URL.replace(/\/+$/, '');
  const suffix = String(path).startsWith('/') ? String(path) : `/${path}`;
  return `${baseUrl}${suffix}`;
};
