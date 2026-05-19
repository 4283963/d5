import { execFile } from 'child_process';
import path from 'path';

const SOLVER_DIR = path.join(__dirname, '..', '..', 'solver-engine');

export interface HDF5DatasetInfo {
  name: string;
  shape: number[];
  dtype: string;
}

export interface HDF5Metadata {
  config: Record<string, any>;
  datasets: Record<string, HDF5DatasetInfo[]>;
}

export function readHDF5Metadata(filepath: string): Promise<HDF5Metadata> {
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
    execFile(pythonCmd, ['-c', script, filepath], { cwd: SOLVER_DIR }, (err, stdout) => {
      if (err) {
        reject(err);
      } else {
        try {
          resolve(JSON.parse(stdout.toString()));
        } catch (e) {
          reject(e);
        }
      }
    });
  });
}

export function readHDF5Slice(
  filepath: string,
  datasetPath: string,
  timeIdx: number
): Promise<number[][]> {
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
    execFile(
      pythonCmd,
      ['-c', script, filepath, datasetPath, timeIdx.toString()],
      { cwd: SOLVER_DIR },
      (err, stdout) => {
        if (err) {
          reject(err);
        } else {
          try {
            resolve(JSON.parse(stdout.toString()));
          } catch (e) {
            reject(e);
          }
        }
      }
    );
  });
}

export function readHDF5TimeSeries(
  filepath: string,
  datasetPath: string,
  start: number,
  end: number,
  stride: number = 1
): Promise<number[][][]> {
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
    execFile(
      pythonCmd,
      ['-c', script, filepath, datasetPath, start.toString(), end.toString(), stride.toString()],
      { cwd: SOLVER_DIR },
      (err, stdout) => {
        if (err) {
          reject(err);
        } else {
          try {
            resolve(JSON.parse(stdout.toString()));
          } catch (e) {
            reject(e);
          }
        }
      }
    );
  });
}
