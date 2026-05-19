import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { v4 as uuidv4 } from 'uuid';
import { experiments, tasks } from './db';
import { taskQueue } from './taskQueue';
import { readHDF5Metadata, readHDF5Slice, readHDF5TimeSeries } from './hdf5Reader';
import { SimulationConfig } from './types';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

app.get('/api/experiments', (req, res) => {
  const exps = experiments.getAll();
  res.json(exps.map(e => ({
    ...e,
    config: JSON.parse(e.config)
  })));
});

app.get('/api/experiments/:id', (req, res) => {
  const exp = experiments.getById(req.params.id);
  if (!exp) {
    return res.status(404).json({ error: 'Experiment not found' });
  }
  res.json({
    ...exp,
    config: JSON.parse(exp.config)
  });
});

app.post('/api/experiments', (req, res) => {
  const config = req.body as SimulationConfig;
  const id = uuidv4();
  const now = Date.now();
  
  const exp = experiments.create({
    id,
    name: config.name,
    config: JSON.stringify(config),
    created_at: now
  });
  
  res.json({ id, name: config.name, config, created_at: now });
});

app.delete('/api/experiments/:id', (req, res) => {
  const hdf5Paths = tasks.getHDF5PathsByExperimentId(req.params.id);
  
  for (const hdf5Path of hdf5Paths) {
    if (hdf5Path && fs.existsSync(hdf5Path)) {
      try {
        fs.unlinkSync(hdf5Path);
      } catch (e) {
        console.error('Failed to delete HDF5 file:', e);
      }
    }
  }
  
  const success = experiments.delete(req.params.id);
  
  if (!success) {
    return res.status(404).json({ error: 'Experiment not found' });
  }
  
  res.json({ success: true });
});

app.get('/api/experiments/:id/tasks', (req, res) => {
  const taskList = tasks.getByExperimentId(req.params.id);
  res.json(taskList);
});

app.post('/api/experiments/:id/run', (req, res) => {
  const exp = experiments.getById(req.params.id);
  
  if (!exp) {
    return res.status(404).json({ error: 'Experiment not found' });
  }
  
  const config = JSON.parse(exp.config);
  const taskId = uuidv4();
  const now = Date.now();
  
  const task = tasks.create({
    id: taskId,
    experiment_id: req.params.id,
    status: 'pending',
    progress: 0,
    hdf5_path: null,
    created_at: now,
    started_at: null,
    completed_at: null,
    error_message: null
  });
  
  taskQueue.submit(taskId, config);
  
  res.json(task);
});

app.get('/api/tasks/:id', (req, res) => {
  const task = tasks.getById(req.params.id);
  
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }
  
  res.json(task);
});

app.post('/api/tasks/:id/cancel', (req, res) => {
  const success = taskQueue.cancel(req.params.id);
  res.json({ success });
});

app.get('/api/tasks/:id/metadata', async (req, res) => {
  const task = tasks.getById(req.params.id);
  
  if (!task || !task.hdf5_path) {
    return res.status(404).json({ error: 'Task or HDF5 file not found' });
  }
  
  if (!fs.existsSync(task.hdf5_path)) {
    return res.status(404).json({ error: 'HDF5 file not found on disk' });
  }
  
  try {
    const metadata = await readHDF5Metadata(task.hdf5_path);
    res.json(metadata);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tasks/:id/slice', async (req, res) => {
  const { dataset, time } = req.query;
  
  if (!dataset || time === undefined) {
    return res.status(400).json({ error: 'dataset and time parameters are required' });
  }
  
  const task = tasks.getById(req.params.id);
  
  if (!task || !task.hdf5_path) {
    return res.status(404).json({ error: 'Task or HDF5 file not found' });
  }
  
  try {
    const data = await readHDF5Slice(
      task.hdf5_path,
      dataset as string,
      parseInt(time as string)
    );
    res.json({ data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tasks/:id/timeseries', async (req, res) => {
  const { dataset, start, end, stride = '1' } = req.query;
  
  if (!dataset || start === undefined || end === undefined) {
    return res.status(400).json({ error: 'dataset, start, and end parameters are required' });
  }
  
  const task = tasks.getById(req.params.id);
  
  if (!task || !task.hdf5_path) {
    return res.status(404).json({ error: 'Task or HDF5 file not found' });
  }
  
  try {
    const data = await readHDF5TimeSeries(
      task.hdf5_path,
      dataset as string,
      parseInt(start as string),
      parseInt(end as string),
      parseInt(stride as string)
    );
    res.json({ data });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function readHDF5Binary(
  filepath: string,
  dataset: string,
  start: number,
  end: number,
  stride: number = 1
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
    const scriptPath = path.join(__dirname, 'read_binary.py');
    const args = [scriptPath, filepath, dataset, start.toString(), end.toString(), stride.toString()];
    
    execFile(pythonCmd, args, { encoding: 'buffer', maxBuffer: 100 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(stderr.toString() || err.message));
      } else {
        resolve(stdout as Buffer);
      }
    });
  });
}

app.get('/api/tasks/:id/slice/binary', async (req, res) => {
  const { dataset, time } = req.query;
  
  if (!dataset || time === undefined) {
    return res.status(400).json({ error: 'dataset and time parameters are required' });
  }
  
  const task = tasks.getById(req.params.id);
  
  if (!task || !task.hdf5_path) {
    return res.status(404).json({ error: 'Task or HDF5 file not found' });
  }
  
  if (!fs.existsSync(task.hdf5_path)) {
    return res.status(404).json({ error: 'HDF5 file not found on disk' });
  }
  
  try {
    const timeIdx = parseInt(time as string);
    const data = await readHDF5Binary(task.hdf5_path, dataset as string, timeIdx, timeIdx + 1, 1);
    
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', data.length);
    res.setHeader('X-Array-Shape', JSON.stringify({
      dtype: 'float32',
      bytes: data.length
    }));
    res.send(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tasks/:id/timeseries/binary', async (req, res) => {
  const { dataset, start, end, stride = '1' } = req.query;
  
  if (!dataset || start === undefined || end === undefined) {
    return res.status(400).json({ error: 'dataset, start, and end parameters are required' });
  }
  
  const task = tasks.getById(req.params.id);
  
  if (!task || !task.hdf5_path) {
    return res.status(404).json({ error: 'Task or HDF5 file not found' });
  }
  
  if (!fs.existsSync(task.hdf5_path)) {
    return res.status(404).json({ error: 'HDF5 file not found on disk' });
  }
  
  try {
    const startIdx = parseInt(start as string);
    const endIdx = parseInt(end as string);
    const strideVal = parseInt(stride as string);
    
    const data = await readHDF5Binary(task.hdf5_path, dataset as string, startIdx, endIdx, strideVal);
    
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', data.length);
    res.setHeader('X-Array-Shape', JSON.stringify({
      dtype: 'float32',
      bytes: data.length
    }));
    res.send(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tasks/:id/download', (req, res) => {
  const task = tasks.getById(req.params.id);
  
  if (!task || !task.hdf5_path) {
    return res.status(404).json({ error: 'Task or HDF5 file not found' });
  }
  
  if (!fs.existsSync(task.hdf5_path)) {
    return res.status(404).json({ error: 'HDF5 file not found on disk' });
  }
  
  const filename = path.basename(task.hdf5_path);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/x-hdf5');
  fs.createReadStream(task.hdf5_path).pipe(res);
});

app.use('/data', express.static(path.join(__dirname, '..', 'data')));

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Data directory: ${path.join(__dirname, '..', 'data')}`);
});
