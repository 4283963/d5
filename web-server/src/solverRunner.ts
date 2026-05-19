import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';
import { SimulationConfig } from './types';

const SOLVER_DIR = path.join(__dirname, '..', '..', 'solver-engine');
const DATA_DIR = path.join(__dirname, '..', 'data');

export interface SolverProgress {
  progress: number;
  step: number;
  total: number;
  elapsed: number;
}

export interface SolverResult {
  success: boolean;
  hdf5Path?: string;
  error?: string;
}

export class SolverRunner {
  private process: ChildProcess | null = null;
  private configPath: string | null = null;
  private outputPath: string | null = null;

  async run(
    config: SimulationConfig,
    onProgress?: (p: SolverProgress) => void
  ): Promise<SolverResult> {
    const taskId = uuidv4();
    this.configPath = path.join(os.tmpdir(), `sim_config_${taskId}.json`);
    this.outputPath = path.join(DATA_DIR, `sim_${taskId}.h5`);

    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2));

    return new Promise((resolve) => {
      const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
      
      this.process = spawn(pythonCmd, [
        path.join(SOLVER_DIR, 'main.py'),
        '--config',
        this.configPath!,
        '--output',
        this.outputPath!
      ], {
        cwd: SOLVER_DIR
      });

      let stderrOutput = '';

      this.process.stdout?.on('data', (data: Buffer) => {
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

      this.process.stderr?.on('data', (data: Buffer) => {
        stderrOutput += data.toString();
      });

      this.process.on('close', (code) => {
        if (this.configPath && fs.existsSync(this.configPath)) {
          fs.unlinkSync(this.configPath);
        }

        if (code === 0 && fs.existsSync(this.outputPath!)) {
          resolve({
            success: true,
            hdf5Path: this.outputPath!
          });
        } else {
          resolve({
            success: false,
            error: stderrOutput || `Solver exited with code ${code}`
          });
        }
      });

      this.process.on('error', (err) => {
        if (this.configPath && fs.existsSync(this.configPath)) {
          fs.unlinkSync(this.configPath);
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
