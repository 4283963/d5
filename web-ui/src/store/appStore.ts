import { create } from 'zustand';
import { Experiment, SimulationConfig, SimulationTask } from '../types';
import { experimentsApi, tasksApi } from '../api/client';

interface AppState {
  experiments: Experiment[];
  selectedExperiment: Experiment | null;
  selectedTask: SimulationTask | null;
  tasks: SimulationTask[];
  loading: boolean;
  error: string | null;
  
  fetchExperiments: () => Promise<void>;
  createExperiment: (config: SimulationConfig) => Promise<Experiment>;
  deleteExperiment: (id: string) => Promise<void>;
  selectExperiment: (exp: Experiment | null) => void;
  selectTask: (task: SimulationTask | null) => void;
  fetchTasks: (experimentId: string) => Promise<void>;
  runExperiment: (experimentId: string) => Promise<SimulationTask>;
  refreshTaskStatus: (taskId: string) => Promise<SimulationTask | null>;
}

export const useAppStore = create<AppState>((set, get) => ({
  experiments: [],
  selectedExperiment: null,
  selectedTask: null,
  tasks: [],
  loading: false,
  error: null,

  fetchExperiments: async () => {
    set({ loading: true, error: null });
    try {
      const res = await experimentsApi.getAll();
      set({ experiments: res.data, loading: false });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  createExperiment: async (config: SimulationConfig) => {
    set({ loading: true, error: null });
    const res = await experimentsApi.create(config);
    await get().fetchExperiments();
    return res.data;
  },

  deleteExperiment: async (id: string) => {
    set({ loading: true, error: null });
    await experimentsApi.delete(id);
    await get().fetchExperiments();
    if (get().selectedExperiment?.id === id) {
      set({ selectedExperiment: null, selectedTask: null, tasks: [] });
    }
    set({ loading: false });
  },

  selectExperiment: (exp) => set({ selectedExperiment: exp, selectedTask: null, tasks: [] }),
  selectTask: (task) => set({ selectedTask: task }),

  fetchTasks: async (experimentId: string) => {
    set({ loading: true, error: null });
    try {
      const res = await experimentsApi.getTasks(experimentId);
      set({ tasks: res.data, loading: false });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  runExperiment: async (experimentId: string) => {
    const res = await experimentsApi.run(experimentId);
    await get().fetchTasks(experimentId);
    return res.data;
  },

  refreshTaskStatus: async (taskId: string) => {
    try {
      const res = await tasksApi.get(taskId);
      const task = res.data;
      set((state) => ({
        tasks: state.tasks.map((t) => (t.id === taskId ? task : t)),
        selectedTask: state.selectedTask?.id === taskId ? task : state.selectedTask,
      }));
      return task;
    } catch {
      return null;
    }
  },
}));
