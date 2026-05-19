"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const child_process_1 = require("child_process");
const uuid_1 = require("uuid");
const db_1 = require("./db");
const taskQueue_1 = require("./taskQueue");
const hdf5Reader_1 = require("./hdf5Reader");
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3001;
app.use((0, cors_1.default)());
app.use(express_1.default.json({ limit: '10mb' }));
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: Date.now() });
});
app.get('/api/experiments', (req, res) => {
    const exps = db_1.experiments.getAll();
    res.json(exps.map(e => ({
        ...e,
        config: JSON.parse(e.config)
    })));
});
app.get('/api/experiments/:id', (req, res) => {
    const exp = db_1.experiments.getById(req.params.id);
    if (!exp) {
        return res.status(404).json({ error: 'Experiment not found' });
    }
    res.json({
        ...exp,
        config: JSON.parse(exp.config)
    });
});
app.post('/api/experiments', (req, res) => {
    const config = req.body;
    const id = (0, uuid_1.v4)();
    const now = Date.now();
    const exp = db_1.experiments.create({
        id,
        name: config.name,
        config: JSON.stringify(config),
        created_at: now
    });
    res.json({ id, name: config.name, config, created_at: now });
});
app.delete('/api/experiments/:id', (req, res) => {
    const hdf5Paths = db_1.tasks.getHDF5PathsByExperimentId(req.params.id);
    for (const hdf5Path of hdf5Paths) {
        if (hdf5Path && fs_1.default.existsSync(hdf5Path)) {
            try {
                fs_1.default.unlinkSync(hdf5Path);
            }
            catch (e) {
                console.error('Failed to delete HDF5 file:', e);
            }
        }
    }
    const success = db_1.experiments.delete(req.params.id);
    if (!success) {
        return res.status(404).json({ error: 'Experiment not found' });
    }
    res.json({ success: true });
});
app.get('/api/experiments/:id/tasks', (req, res) => {
    const taskList = db_1.tasks.getByExperimentId(req.params.id);
    res.json(taskList);
});
app.post('/api/experiments/:id/run', (req, res) => {
    const exp = db_1.experiments.getById(req.params.id);
    if (!exp) {
        return res.status(404).json({ error: 'Experiment not found' });
    }
    const config = JSON.parse(exp.config);
    const taskId = (0, uuid_1.v4)();
    const now = Date.now();
    const task = db_1.tasks.create({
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
    taskQueue_1.taskQueue.submit(taskId, config);
    res.json(task);
});
app.get('/api/tasks/:id', (req, res) => {
    const task = db_1.tasks.getById(req.params.id);
    if (!task) {
        return res.status(404).json({ error: 'Task not found' });
    }
    res.json(task);
});
app.post('/api/tasks/:id/cancel', (req, res) => {
    const success = taskQueue_1.taskQueue.cancel(req.params.id);
    res.json({ success });
});
app.get('/api/tasks/:id/metadata', async (req, res) => {
    const task = db_1.tasks.getById(req.params.id);
    if (!task || !task.hdf5_path) {
        return res.status(404).json({ error: 'Task or HDF5 file not found' });
    }
    if (!fs_1.default.existsSync(task.hdf5_path)) {
        return res.status(404).json({ error: 'HDF5 file not found on disk' });
    }
    try {
        const metadata = await (0, hdf5Reader_1.readHDF5Metadata)(task.hdf5_path);
        res.json(metadata);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.get('/api/tasks/:id/slice', async (req, res) => {
    const { dataset, time } = req.query;
    if (!dataset || time === undefined) {
        return res.status(400).json({ error: 'dataset and time parameters are required' });
    }
    const task = db_1.tasks.getById(req.params.id);
    if (!task || !task.hdf5_path) {
        return res.status(404).json({ error: 'Task or HDF5 file not found' });
    }
    try {
        const data = await (0, hdf5Reader_1.readHDF5Slice)(task.hdf5_path, dataset, parseInt(time));
        res.json({ data });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.get('/api/tasks/:id/timeseries', async (req, res) => {
    const { dataset, start, end, stride = '1' } = req.query;
    if (!dataset || start === undefined || end === undefined) {
        return res.status(400).json({ error: 'dataset, start, and end parameters are required' });
    }
    const task = db_1.tasks.getById(req.params.id);
    if (!task || !task.hdf5_path) {
        return res.status(404).json({ error: 'Task or HDF5 file not found' });
    }
    try {
        const data = await (0, hdf5Reader_1.readHDF5TimeSeries)(task.hdf5_path, dataset, parseInt(start), parseInt(end), parseInt(stride));
        res.json({ data });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
function readHDF5Binary(filepath, dataset, start, end, stride = 1) {
    return new Promise((resolve, reject) => {
        const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
        const scriptPath = path_1.default.join(__dirname, 'read_binary.py');
        const args = [scriptPath, filepath, dataset, start.toString(), end.toString(), stride.toString()];
        (0, child_process_1.execFile)(pythonCmd, args, { encoding: 'buffer', maxBuffer: 100 * 1024 * 1024 }, (err, stdout, stderr) => {
            if (err) {
                reject(new Error(stderr.toString() || err.message));
            }
            else {
                resolve(stdout);
            }
        });
    });
}
app.get('/api/tasks/:id/slice/binary', async (req, res) => {
    const { dataset, time } = req.query;
    if (!dataset || time === undefined) {
        return res.status(400).json({ error: 'dataset and time parameters are required' });
    }
    const task = db_1.tasks.getById(req.params.id);
    if (!task || !task.hdf5_path) {
        return res.status(404).json({ error: 'Task or HDF5 file not found' });
    }
    if (!fs_1.default.existsSync(task.hdf5_path)) {
        return res.status(404).json({ error: 'HDF5 file not found on disk' });
    }
    try {
        const timeIdx = parseInt(time);
        const data = await readHDF5Binary(task.hdf5_path, dataset, timeIdx, timeIdx + 1, 1);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Length', data.length);
        res.setHeader('X-Array-Shape', JSON.stringify({
            dtype: 'float32',
            bytes: data.length
        }));
        res.send(data);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.get('/api/tasks/:id/timeseries/binary', async (req, res) => {
    const { dataset, start, end, stride = '1' } = req.query;
    if (!dataset || start === undefined || end === undefined) {
        return res.status(400).json({ error: 'dataset, start, and end parameters are required' });
    }
    const task = db_1.tasks.getById(req.params.id);
    if (!task || !task.hdf5_path) {
        return res.status(404).json({ error: 'Task or HDF5 file not found' });
    }
    if (!fs_1.default.existsSync(task.hdf5_path)) {
        return res.status(404).json({ error: 'HDF5 file not found on disk' });
    }
    try {
        const startIdx = parseInt(start);
        const endIdx = parseInt(end);
        const strideVal = parseInt(stride);
        const data = await readHDF5Binary(task.hdf5_path, dataset, startIdx, endIdx, strideVal);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Length', data.length);
        res.setHeader('X-Array-Shape', JSON.stringify({
            dtype: 'float32',
            bytes: data.length
        }));
        res.send(data);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.get('/api/tasks/:id/download', (req, res) => {
    const task = db_1.tasks.getById(req.params.id);
    if (!task || !task.hdf5_path) {
        return res.status(404).json({ error: 'Task or HDF5 file not found' });
    }
    if (!fs_1.default.existsSync(task.hdf5_path)) {
        return res.status(404).json({ error: 'HDF5 file not found on disk' });
    }
    const filename = path_1.default.basename(task.hdf5_path);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/x-hdf5');
    fs_1.default.createReadStream(task.hdf5_path).pipe(res);
});
app.use('/data', express_1.default.static(path_1.default.join(__dirname, '..', 'data')));
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Data directory: ${path_1.default.join(__dirname, '..', 'data')}`);
});
