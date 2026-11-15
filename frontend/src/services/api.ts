import axios from 'axios';
import { obtenerTokenGuardado } from '../utils/sesion';

export const api = axios.create({
  baseURL: '/api',
});

api.interceptors.request.use((configuracion) => {
  const token = obtenerTokenGuardado();
  if (token) configuracion.headers.set('Authorization', `Bearer ${token}`);
  return configuracion;
});
