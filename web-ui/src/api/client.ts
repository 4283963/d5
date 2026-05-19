import axios from 'axios';
import { SimulationConfig, Experiment, SimulationTask, HDF5Metadata } from '../types';

const API_BASE = '/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
});

export const experimentsApi = {
  getAll: () => api.get<Experiment[]>('/experiments'),
  get: (id: string) => api.get<Experiment>(`/experiments/${id}`),
  create: (config: SimulationConfig) =>
    api.post<Experiment>('/experiments', config),
  delete: (id: string) => api.delete(`/experiments/${id}`),
  getTasks: (id: string) => api.get<SimulationTask[]>(`/experiments/${id}/tasks`),
  run: (id: string) => api.post<SimulationTask>(`/experiments/${id}/run`),
};

export const tasksApi = {
  get: (id: string) => api.get<SimulationTask>(`/tasks/${id}`),
  cancel: (id: string) => api.post(`/tasks/${id}/cancel`),
  getMetadata: (id: string) => api.get<HDF5Metadata>(`/tasks/${id}/metadata`),
  getSlice: (id: string, dataset: string, time: number) =>
    api.get<{ data: any }>(`/tasks/${id}/slice?dataset=${dataset}&time=${time}`),
  getTimeseries: (id: string, dataset: string, start: number, end: number, stride = 1) =>
    api.get<{ data: any }>(
      `/tasks/${id}/timeseries?dataset=${dataset}&start=${start}&end=${end}&stride=${stride}`
    ),
  getSliceBinary: (id: string, dataset: string, time: number) =>
    fetch(`${API_BASE}/tasks/${id}/slice/binary?dataset=${dataset}&time=${time}`)
      .then((r) => {
        if (!r.ok) throw new Error('Failed to fetch binary data');
        return r.arrayBuffer();
      }),
  getTimeseriesBinary: (id: string, dataset: string, start: number, end: number, stride = 1) =>
    fetch(
      `${API_BASE}/tasks/${id}/timeseries/binary?dataset=${dataset}&start=${start}&end=${end}&stride=${stride}`
    )
      .then((r) => {
        if (!r.ok) throw new Error('Failed to fetch binary data');
        return r.arrayBuffer();
      }),
  download: (id: string) => `${API_BASE}/tasks/${id}/download`,
};

export default api;
