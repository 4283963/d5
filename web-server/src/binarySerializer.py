import struct
import numpy as np

MAGIC = 0x4D53

DTYPE_MAP = {
    np.float32: 0,
    np.float64: 1,
    np.uint8: 2,
    np.int32: 3,
}

DTYPE_REV_MAP = {v: k for k, v in DTYPE_MAP.items()}


def serialize_array(arr: np.ndarray) -> bytes:
    if not isinstance(arr, np.ndarray):
        arr = np.asarray(arr)
    
    dtype_code = DTYPE_MAP.get(arr.dtype.type, 0)
    dtype_np = DTYPE_REV_MAP[dtype_code]
    arr = arr.astype(dtype_np)
    
    data = arr.tobytes(order='C')
    
    header = struct.pack(
        '<H B H',
        MAGIC,
        dtype_code,
        len(arr.shape)
    )
    
    for dim in arr.shape:
        header += struct.pack('<I', dim)
    
    return header + data


def deserialize_array(data: bytes) -> np.ndarray:
    offset = 0
    
    magic, dtype_code, ndim = struct.unpack_from('<H B H', data, offset)
    offset += 5
    
    if magic != MAGIC:
        raise ValueError(f'Invalid magic number: {magic}')
    
    shape = []
    for _ in range(ndim):
        dim = struct.unpack_from('<I', data, offset)[0]
        shape.append(dim)
        offset += 4
    
    dtype = DTYPE_REV_MAP.get(dtype_code, np.float32)
    arr = np.frombuffer(data, offset=offset, dtype=dtype)
    arr = arr.reshape(shape)
    
    return arr.copy()


def serialize_multiple(arrays: list[np.ndarray], names: list[str] = None) -> bytes:
    if names is None:
        names = [f'arr_{i}' for i in range(len(arrays))]
    
    result = b''
    
    num_arrays = len(arrays)
    result += struct.pack('<I', num_arrays)
    
    name_offsets = []
    current_offset = 4 + num_arrays * (64 + 8)
    
    for name in names:
        name_bytes = name.encode('utf-8')[:63]
        name_padded = name_bytes + b'\x00' * (63 - len(name_bytes)) + b'\x00'
        result += name_padded
        result += struct.pack('<Q', 0)
        name_offsets.append(len(result) - 8)
    
    array_data = []
    for arr in arrays:
        arr_bytes = serialize_array(arr)
        array_data.append(arr_bytes)
    
    for i, arr_bytes in enumerate(array_data):
        struct.pack_into('<Q', result, name_offsets[i], len(result))
        result += arr_bytes
    
    return result


def create_stream_chunks(arr: np.ndarray, chunk_size: int = 1024 * 1024) -> bytes:
    data = serialize_array(arr)
    total_size = len(data)
    
    yield struct.pack('<Q', total_size)
    
    offset = 0
    while offset < total_size:
        chunk = data[offset:offset + chunk_size]
        offset += len(chunk)
        yield chunk
