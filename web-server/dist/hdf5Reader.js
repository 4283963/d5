"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readHDF5Metadata = readHDF5Metadata;
exports.readHDF5Slice = readHDF5Slice;
exports.readHDF5TimeSeries = readHDF5TimeSeries;
const child_process_1 = require("child_process");
const path_1 = __importDefault(require("path"));
const SOLVER_DIR = path_1.default.join(__dirname, '..', '..', 'solver-engine');
function readHDF5Metadata(filepath) {
    return new Promise((resolve, reject) => {
        const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
        const script = `
import h5py, json, sys
f = h5py.File(sys.argv[1], 'r')
result = {'config': dict(f['config'].attrs), 'datasets': {}}
for group_name in ['grid', 'flow', 'electric', 'cells']:
    if group_name in f:
        result['datasets'][group_name] = []
        for dset_name, dset in f[group_name].items():
            if hasattr(dset, 'shape'):
                result['datasets'][group_name].append({
                    'name': dset_name,
                    'shape': list(dset.shape),
                    'dtype': str(dset.dtype)
                })
f.close()
print(json.dumps(result))
`;
        (0, child_process_1.execFile)(pythonCmd, ['-c', script, filepath], { cwd: SOLVER_DIR }, (err, stdout) => {
            if (err) {
                reject(err);
            }
            else {
                try {
                    resolve(JSON.parse(stdout.toString()));
                }
                catch (e) {
                    reject(e);
                }
            }
        });
    });
}
function readHDF5Slice(filepath, datasetPath, timeIdx) {
    return new Promise((resolve, reject) => {
        const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
        const script = `
import h5py, json, sys
f = h5py.File(sys.argv[1], 'r')
dset = f[sys.argv[2]]
idx = int(sys.argv[3])
data = dset[idx].tolist()
f.close()
print(json.dumps(data))
`;
        (0, child_process_1.execFile)(pythonCmd, ['-c', script, filepath, datasetPath, timeIdx.toString()], { cwd: SOLVER_DIR }, (err, stdout) => {
            if (err) {
                reject(err);
            }
            else {
                try {
                    resolve(JSON.parse(stdout.toString()));
                }
                catch (e) {
                    reject(e);
                }
            }
        });
    });
}
function readHDF5TimeSeries(filepath, datasetPath, start, end, stride = 1) {
    return new Promise((resolve, reject) => {
        const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
        const script = `
import h5py, json, sys
f = h5py.File(sys.argv[1], 'r')
dset = f[sys.argv[2]]
start, end, stride = int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
data = dset[start:end:stride].tolist()
f.close()
print(json.dumps(data))
`;
        (0, child_process_1.execFile)(pythonCmd, ['-c', script, filepath, datasetPath, start.toString(), end.toString(), stride.toString()], { cwd: SOLVER_DIR }, (err, stdout) => {
            if (err) {
                reject(err);
            }
            else {
                try {
                    resolve(JSON.parse(stdout.toString()));
                }
                catch (e) {
                    reject(e);
                }
            }
        });
    });
}
