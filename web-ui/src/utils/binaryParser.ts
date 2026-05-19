const MAGIC = 0x4D53;

export interface ArrayHeader {
  dtype: 'float32' | 'float64' | 'uint8' | 'int32';
  shape: number[];
  byteLength: number;
}

export function parseArrayBuffer(buffer: ArrayBuffer): Float32Array | Float64Array | Uint8Array | Int32Array {
  const view = new DataView(buffer);
  let offset = 0;

  const magic = view.getUint16(offset, true);
  offset += 2;

  if (magic !== MAGIC) {
    throw new Error(`Invalid magic number: ${magic}`);
  }

  const dtypeCode = view.getUint8(offset);
  offset += 1;

  const ndim = view.getUint16(offset, true);
  offset += 2;

  const shape: number[] = [];
  let totalElements = 1;
  for (let i = 0; i < ndim; i++) {
    const dim = view.getUint32(offset, true);
    shape.push(dim);
    totalElements *= dim;
    offset += 4;
  }

  let dtype: 'float32' | 'float64' | 'uint8' | 'int32';
  let elementSize: number;

  switch (dtypeCode) {
    case 0:
      dtype = 'float32';
      elementSize = 4;
      break;
    case 1:
      dtype = 'float64';
      elementSize = 8;
      break;
    case 2:
      dtype = 'uint8';
      elementSize = 1;
      break;
    case 3:
      dtype = 'int32';
      elementSize = 4;
      break;
    default:
      dtype = 'float32';
      elementSize = 4;
  }

  const dataBuffer = buffer.slice(offset);
  
  let result: Float32Array | Float64Array | Uint8Array | Int32Array;
  switch (dtype) {
    case 'float32':
      result = new Float32Array(dataBuffer);
      break;
    case 'float64':
      result = new Float64Array(dataBuffer);
      break;
    case 'uint8':
      result = new Uint8Array(dataBuffer);
      break;
    case 'int32':
      result = new Int32Array(dataBuffer);
      break;
  }

  return result;
}

export function reshapeArray<T extends Float32Array | Float64Array | Uint8Array | Int32Array>(
  flat: T,
  shape: number[]
): any {
  if (shape.length === 1) {
    return Array.from(flat);
  }
  if (shape.length === 2) {
    const result: any[] = [];
    for (let i = 0; i < shape[0]; i++) {
      const row: any[] = [];
      for (let j = 0; j < shape[1]; j++) {
        row.push(flat[i * shape[1] + j]);
      }
      result.push(row);
    }
    return result;
  }
  if (shape.length === 3) {
    const result: any[] = [];
    for (let t = 0; t < shape[0]; t++) {
      const frame: any[] = [];
      for (let i = 0; i < shape[1]; i++) {
        const row: any[] = [];
        for (let j = 0; j < shape[2]; j++) {
          row.push(flat[t * shape[1] * shape[2] + i * shape[2] + j]);
        }
        frame.push(row);
      }
      result.push(frame);
    }
    return result;
  }
  return Array.from(flat);
}

export function parseArrayShape(buffer: ArrayBuffer): ArrayHeader {
  const view = new DataView(buffer);
  let offset = 0;

  const magic = view.getUint16(offset, true);
  offset += 2;

  if (magic !== MAGIC) {
    throw new Error(`Invalid magic number: ${magic}`);
  }

  const dtypeCode = view.getUint8(offset);
  offset += 1;

  const ndim = view.getUint16(offset, true);
  offset += 2;

  const shape: number[] = [];
  for (let i = 0; i < ndim; i++) {
    shape.push(view.getUint32(offset, true));
    offset += 4;
  }

  const dtypes: Record<number, ArrayHeader['dtype']> = {
    0: 'float32',
    1: 'float64',
    2: 'uint8',
    3: 'int32',
  };

  return {
    dtype: dtypes[dtypeCode] || 'float32',
    shape,
    byteLength: buffer.byteLength,
  };
}
