export interface GeometryConfig {
  type: 'rect' | 'cross' | 'serpentine';
  width: number;
  height: number;
  channelWidth: number;
}

export interface FluidConfig {
  viscosity: number;
  density: number;
  inletVelocity: number;
}

export interface ElectricConfig {
  enabled: boolean;
  voltage: number;
  electrodePositions: number[][];
}

export interface CellsConfig {
  count: number;
  diameter: number;
  density: number;
  permittivity: number;
}

export interface SimulationParams {
  totalTime: number;
  timeStep: number;
  gridResolution: number;
}

export interface SimulationConfig {
  id?: string;
  name: string;
  geometry: GeometryConfig;
  fluid: FluidConfig;
  electric: ElectricConfig;
  cells: CellsConfig;
  simulation: SimulationParams;
}

export interface Experiment {
  id: string;
  name: string;
  config: SimulationConfig;
  created_at: number;
}

export interface SimulationTask {
  id: string;
  experiment_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  hdf5_path: string | null;
  created_at: number;
  started_at: number | null;
  completed_at: number | null;
  error_message: string | null;
}

export interface HDF5DatasetInfo {
  name: string;
  shape: number[];
  dtype: string;
}

export interface HDF5Metadata {
  config: Record<string, any>;
  datasets: Record<string, HDF5DatasetInfo[]>;
}

export interface SimulationData {
  u: number[][];
  v: number[][];
  cellPositions: number[][];
  cellActive: boolean[];
}
