import sys
import json
import h5py
import numpy as np

MAGIC = 0x4D53

DTYPE_MAP = {
    np.float32: 0,
    np.float64: 1,
    np.uint8: 2,
    np.int32: 3,
}


def serialize_array(arr):
    if not isinstance(arr, np.ndarray):
        arr = np.asarray(arr)
    
    dtype_code = DTYPE_MAP.get(arr.dtype.type, 0)
    if dtype_code == 0:
        arr = arr.astype(np.float32)
    
    data = arr.tobytes(order='C')
    
    import struct
    header = struct.pack(
        '<H B H',
        MAGIC,
        dtype_code,
        len(arr.shape)
    )
    
    for dim in arr.shape:
        header += struct.pack('<I', dim)
    
    return header + data


def main():
    if len(sys.argv) < 4:
        sys.stderr.write('Usage: python read_binary.py <hdf5_path> <dataset> <time_idx> [end_idx] [stride]\n')
        sys.exit(1)
    
    filepath = sys.argv[1]
    dataset = sys.argv[2]
    time_idx = int(sys.argv[3])
    end_idx = int(sys.argv[4]) if len(sys.argv) > 4 else time_idx + 1
    stride = int(sys.argv[5]) if len(sys.argv) > 5 else 1
    
    try:
        with h5py.File(filepath, 'r') as f:
            dset = f[dataset]
            
            if time_idx >= dset.shape[0]:
                time_idx = dset.shape[0] - 1
            if end_idx > dset.shape[0]:
                end_idx = dset.shape[0]
            
            if end_idx == time_idx + 1 and stride == 1:
                data = dset[time_idx]
            else:
                data = dset[time_idx:end_idx:stride]
            
            serialized = serialize_array(data)
            sys.stdout.buffer.write(serialized)
            sys.stdout.flush()
            
    except Exception as e:
        sys.stderr.write(f'Error: {str(e)}\n')
        sys.exit(1)


if __name__ == '__main__':
    main()
