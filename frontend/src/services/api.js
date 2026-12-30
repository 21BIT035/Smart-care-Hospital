import axios from 'axios';
export const api = axios.create({ baseURL: '/api', headers: { 'X-SmartCare': '1' }, timeout: 30000 });
api.interceptors.response.use(
  (r) => r.data,
  (e) => {
    if (e.response?.status === 401) window.dispatchEvent(new Event('signed-out'));
    return Promise.reject(
      Error(e.response?.data?.error || 'Server unavailable. Check your connection.'),
    );
  },
);
