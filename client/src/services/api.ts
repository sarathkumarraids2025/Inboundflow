import axios from 'axios';

export const TOKEN_KEY = 'inboundflow_token'; // only the JWT is kept client-side; all data lives in the database
const api = axios.create({ baseURL: '/api' });
api.interceptors.request.use((c) => {
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});
api.interceptors.response.use((r) => r, (e) => {
  if (e.response?.status === 401 && !String(e.config?.url).includes('/auth/login')) {
    localStorage.removeItem(TOKEN_KEY);
    window.location.href = '/login';
  }
  return Promise.reject(e);
});
export default api;
