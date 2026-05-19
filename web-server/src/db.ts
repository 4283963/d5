import fs from 'fs';
import path from 'path';
import { Experiment, SimulationTask } from './types';

const dataDir = path.join(__dirname, '..', 'data');
const dbPath = path.join(dataDir, 'database.json');

interface Database {
  experiments: Experiment[];
  tasks: SimulationTask[];
}

let db: Database = { experiments: [], tasks: [] };

function load(): void {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (fs.existsSync(dbPath)) {
    try {
      db = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
    } catch {
      db = { experiments: [], tasks: [] };
    }
  } else {
    save();
  }
}

function save(): void {
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
}

load();

export const experiments = {
  getAll(): Experiment[] {
    return [...db.experiments].sort((a, b) => b.created_at - a.created_at);
  },
  getById(id: string): Experiment | undefined {
    return db.experiments.find(e => e.id === id);
  },
  create(exp: Experiment): Experiment {
    db.experiments.push(exp);
    save();
    return exp;
  },
  delete(id: string): boolean {
    const idx = db.experiments.findIndex(e => e.id === id);
    if (idx === -1) return false;
    db.experiments.splice(idx, 1);
    db.tasks = db.tasks.filter(t => t.experiment_id !== id);
    save();
    return true;
  }
};

export const tasks = {
  getByExperimentId(experimentId: string): SimulationTask[] {
    return db.tasks
      .filter(t => t.experiment_id === experimentId)
      .sort((a, b) => b.created_at - a.created_at);
  },
  getById(id: string): SimulationTask | undefined {
    return db.tasks.find(t => t.id === id);
  },
  create(task: SimulationTask): SimulationTask {
    db.tasks.push(task);
    save();
    return task;
  },
  update(id: string, updates: Partial<SimulationTask>): boolean {
    const task = db.tasks.find(t => t.id === id);
    if (!task) return false;
    Object.assign(task, updates);
    save();
    return true;
  },
  getHDF5PathsByExperimentId(experimentId: string): string[] {
    return db.tasks
      .filter(t => t.experiment_id === experimentId && t.hdf5_path)
      .map(t => t.hdf5_path!);
  }
};
