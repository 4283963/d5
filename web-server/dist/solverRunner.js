"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SolverRunner = void 0;
const child_process_1 = require("child_process");
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const os_1 = __importDefault(require("os"));
const uuid_1 = require("uuid");
const SOLVER_DIR = path_1.default.join(__dirname, '..', '..', 'solver-engine');
const DATA_DIR = path_1.default.join(__dirname, '..', 'data');
class SolverRunner {
    constructor() {
        this.process = null;
        this.configPath = null;
        this.outputPath = null;
    }
    async run(config, onProgress) {
        const taskId = (0, uuid_1.v4)();
        this.configPath = path_1.default.join(os_1.default.tmpdir(), `sim_config_${taskId}.json`);
        this.outputPath = path_1.default.join(DATA_DIR, `sim_${taskId}.h5`);
        fs_1.default.writeFileSync(this.configPath, JSON.stringify(config, null, 2));
        return new Promise((resolve) => {
            const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
            this.process = (0, child_process_1.spawn)(pythonCmd, [
                path_1.default.join(SOLVER_DIR, 'main.py'),
                '--config',
                this.configPath,
                '--output',
                this.outputPath
            ], {
                cwd: SOLVER_DIR
            });
            let stderrOutput = '';
            this.process.stdout?.on('data', (data) => {
                const lines = data.toString().split('\n');
                for (const line of lines) {
                    const match = line.match(/Progress:\s*(\d+)%\s*\|\s*Step\s*(\d+)\/(\S+)/);
                    if (match && onProgress) {
                        onProgress({
                            progress: parseInt(match[1]),
                            step: parseInt(match[2]),
                            total: match[3] === '?' ? -1 : parseInt(match[3]),
                            elapsed: 0
                        });
                    }
                }
            });
            this.process.stderr?.on('data', (data) => {
                stderrOutput += data.toString();
            });
            this.process.on('close', (code) => {
                if (this.configPath && fs_1.default.existsSync(this.configPath)) {
                    fs_1.default.unlinkSync(this.configPath);
                }
                if (code === 0 && fs_1.default.existsSync(this.outputPath)) {
                    resolve({
                        success: true,
                        hdf5Path: this.outputPath
                    });
                }
                else {
                    resolve({
                        success: false,
                        error: stderrOutput || `Solver exited with code ${code}`
                    });
                }
            });
            this.process.on('error', (err) => {
                if (this.configPath && fs_1.default.existsSync(this.configPath)) {
                    fs_1.default.unlinkSync(this.configPath);
                }
                resolve({
                    success: false,
                    error: err.message
                });
            });
        });
    }
    kill() {
        if (this.process) {
            this.process.kill('SIGTERM');
        }
    }
}
exports.SolverRunner = SolverRunner;
