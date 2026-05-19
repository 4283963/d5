"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.taskQueue = void 0;
const db_1 = require("./db");
const solverRunner_1 = require("./solverRunner");
class TaskQueue {
    constructor() {
        this.queue = [];
        this.running = null;
        this.maxConcurrent = 2;
    }
    submit(taskId, config) {
        const runner = new solverRunner_1.SolverRunner();
        this.queue.push({ taskId, config, runner });
        this.processQueue();
    }
    async processQueue() {
        if (this.running || this.queue.length === 0)
            return;
        const task = this.queue.shift();
        this.running = task;
        this.updateTaskStatus(task.taskId, 'running', 0);
        try {
            const result = await task.runner.run(task.config, (progress) => {
                this.updateTaskProgress(task.taskId, progress.progress);
            });
            if (result.success) {
                this.updateTaskStatus(task.taskId, 'completed', 100, result.hdf5Path);
            }
            else {
                this.updateTaskStatus(task.taskId, 'failed', 0, null, result.error);
            }
        }
        catch (err) {
            this.updateTaskStatus(task.taskId, 'failed', 0, null, err.message);
        }
        finally {
            this.running = null;
            this.processQueue();
        }
    }
    updateTaskStatus(taskId, status, progress, hdf5Path = null, error = null) {
        const now = Date.now();
        const existing = db_1.tasks.getById(taskId);
        if (!existing)
            return;
        const updates = {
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
        db_1.tasks.update(taskId, updates);
    }
    updateTaskProgress(taskId, progress) {
        db_1.tasks.update(taskId, { progress });
    }
    cancel(taskId) {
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
    getQueueLength() {
        return this.queue.length;
    }
    isRunning(taskId) {
        return this.running?.taskId === taskId || this.queue.some(t => t.taskId === taskId);
    }
}
exports.taskQueue = new TaskQueue();
