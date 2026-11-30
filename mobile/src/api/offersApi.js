import { api } from './client.js';

export const offersApi = {
  list: () => api.get('/offers').then((r) => r.data.items),
};
