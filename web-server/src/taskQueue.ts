import { v4 as uuidv4 } from 'uuid';
import { tasks } from './db';
import { SolverRunner, SolverProgress } from './solverRunner';
import { SimulationTask, TaskStatus } from './types';

interface QueuedTask {
  taskId: string;
  config: any;
  runner: SolverRunner;
}

class TaskQueue {
  private queue: QueuedTask[] = [];
  private running: QueuedTask | null = null;
  private maxConcurrent = 2;

  submit(taskId: string, config: any): void {
    const runner = new SolverRunner();
    this.queue.push({ taskId, config, runner });
    this.processQueue();
  }

  private async processQueue(): Promise<void> {
    if (this.running || this.queue.length === 0) return;

    const task = this.queue.shift()!;
    this.running = task;

    this.updateTaskStatus(task.taskId, 'running', 0);

    try {
      const result = await task.runner.run(
        task.config,
        (progress: SolverProgress) => {
          this.updateTaskProgress(task.taskId, progress.progress);
        }
      );

      if (result.success) {
        this.updateTaskStatus(task.taskId, 'completed', 100, result.hdf5Path);
      } else {
        this.updateTaskStatus(task.taskId, 'failed', 0, null, result.error);
      }
    } catch (err: any) {
      this.updateTaskStatus(task.taskId, 'failed', 0, null, err.message);
    } finally {
      this.running = null;
      this.processQueue();
    }
  }

  private updateTaskStatus(
    taskId: string,
    status: TaskStatus,
    progress: number,
    hdf5Path: string | null = null,
    error: string | null = null
  ): void {
    const now = Date.now();
    const existing = tasks.getById(taskId);
    if (!existing) return;

    const updates: Partial<SimulationTask> = {
      status,
      progress,
      hdf5_path: hdf5Path,
      error_message: error
    };

    if (!existing.started_at) {
      updates.started_at = now;
    }
    if (status === 'completed' || status === 'failed') {
      updates.completed_at = now;
    }

    tasks.update(taskId, updates);
  }

  private updateTaskProgress(taskId: string, progress: number): void {
    tasks.update(taskId, { progress });
  }

  cancel(taskId: string): boolean {
    const idx = this.queue.findIndex(t => t.taskId === taskId);
    if (idx !== -1) {
      this.queue.splice(idx, 1);
      this.updateTaskStatus(taskId, 'failed', 0, null, 'Cancelled by user');
      return true;
    }
    if (this.running?.taskId === taskId) {
      this.running.runner.kill();
      return true;
    }
    return false;
  }

  getQueueLength(): number {
    return this.queue.length;
  }

  isRunning(taskId: string): boolean {
    return this.running?.taskId === taskId || this.queue.some(t => t.taskId === taskId);
  }
}

export const taskQueue = new TaskQueue();
