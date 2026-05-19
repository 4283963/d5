import React, { useState, useEffect, useCallback } from 'react';
import { Play, Pause, SkipBack, SkipForward, Download, Settings, RefreshCw, Zap } from 'lucide-react';
import { VectorFieldCanvas } from './VectorFieldCanvas';
import { TrajectoryCanvas } from './TrajectoryCanvas';
import { tasksApi } from '../../api/client';
import { HDF5Metadata } from '../../types';
import { parseArrayBuffer, parseArrayShape } from '../../utils/binaryParser';

interface VisualizationViewProps {
  taskId: string;
  width?: number;
  height?: number;
}

export const VisualizationView: React.FC<VisualizationViewProps> = ({
  taskId,
  width = 800,
  height = 320,
}) => {
  const [metadata, setMetadata] = useState<HDF5Metadata | null>(null);
  const [flowData, setFlowData] = useState<{ u: number[][]; v: number[][] } | null>(null);
  const [trajectoryData, setTrajectoryData] = useState<{
    positions: number[][][];
    active: boolean[][];
  } | null>(null);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'vector' | 'trajectory' | 'both'>('both');
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [useBinary, setUseBinary] = useState(true);
  const [loadTime, setLoadTime] = useState<number | null>(null);

  const loadAllDataBinary = useCallback(async (meta: HDF5Metadata) => {
    const startTime = performance.now();
    const nt = meta.config.nt as number;
    const nx = meta.config.nx as number;
    const ny = meta.config.ny as number;
    const ncells = meta.config.ncells as number;

    const stride = Math.max(1, Math.floor(nt / 100));
    const nFrames = Math.ceil(nt / stride);

    const [uBuf, vBuf, cxBuf, cyBuf, activeBuf] = await Promise.all([
      tasksApi.getTimeseriesBinary(taskId, 'flow/velocity_x', 0, nt, stride),
      tasksApi.getTimeseriesBinary(taskId, 'flow/velocity_y', 0, nt, stride),
      tasksApi.getTimeseriesBinary(taskId, 'cells/position_x', 0, nt, stride),
      tasksApi.getTimeseriesBinary(taskId, 'cells/position_y', 0, nt, stride),
      tasksApi.getTimeseriesBinary(taskId, 'cells/active', 0, nt, stride),
    ]);

    const uFlat = parseArrayBuffer(uBuf) as Float32Array;
    const vFlat = parseArrayBuffer(vBuf) as Float32Array;
    const cxFlat = parseArrayBuffer(cxBuf) as Float32Array;
    const cyFlat = parseArrayBuffer(cyBuf) as Float32Array;
    const activeFlat = parseArrayBuffer(activeBuf) as Uint8Array;

    const uShape = parseArrayShape(uBuf).shape;
    const vShape = parseArrayShape(vBuf).shape;
    const cxShape = parseArrayShape(cxBuf).shape;

    const uData: number[][][] = [];
    for (let f = 0; f < uShape[0]; f++) {
      const frame: number[][] = [];
      for (let i = 0; i < uShape[1]; i++) {
        const row: number[] = [];
        for (let j = 0; j < uShape[2]; j++) {
          row.push(uFlat[f * uShape[1] * uShape[2] + i * uShape[2] + j]);
        }
        frame.push(row);
      }
      uData.push(frame);
    }

    const vData: number[][][] = [];
    for (let f = 0; f < vShape[0]; f++) {
      const frame: number[][] = [];
      for (let i = 0; i < vShape[1]; i++) {
        const row: number[] = [];
        for (let j = 0; j < vShape[2]; j++) {
          row.push(vFlat[f * vShape[1] * vShape[2] + i * vShape[2] + j]);
        }
        frame.push(row);
      }
      vData.push(frame);
    }

    const frameIdx = Math.min(0, nFrames - 1);
    setFlowData({ u: uData[frameIdx], v: vData[frameIdx] });

    const positions: number[][][] = [];
    const active: boolean[][] = [];
    const actualNFrames = cxShape[0];
    for (let f = 0; f < actualNFrames; f++) {
      const framePositions: number[][] = [];
      const frameActive: boolean[] = [];
      for (let c = 0; c < ncells; c++) {
        const cx = cxFlat[f * ncells + c];
        const cy = cyFlat[f * ncells + c];
        const normX = cx / (nx - 1);
        const normY = cy / (ny - 1);
        framePositions.push([normX, 1 - normY]);
        frameActive.push(!!activeFlat[f * ncells + c]);
      }
      positions.push(framePositions);
      active.push(frameActive);
    }
    setTrajectoryData({ positions, active });

    const endTime = performance.now();
    setLoadTime(endTime - startTime);
  }, [taskId]);

  const loadAllDataJson = useCallback(async (meta: HDF5Metadata) => {
    const startTime = performance.now();
    const nt = meta.config.nt as number;
    const nx = meta.config.nx as number;
    const ny = meta.config.ny as number;
    const ncells = meta.config.ncells as number;

    const stride = Math.max(1, Math.floor(nt / 100));
    const nFrames = Math.ceil(nt / stride);

    const [uRes, vRes, cxRes, cyRes, activeRes] = await Promise.all([
      tasksApi.getTimeseries(taskId, 'flow/velocity_x', 0, nt, stride),
      tasksApi.getTimeseries(taskId, 'flow/velocity_y', 0, nt, stride),
      tasksApi.getTimeseries(taskId, 'cells/position_x', 0, nt, stride),
      tasksApi.getTimeseries(taskId, 'cells/position_y', 0, nt, stride),
      tasksApi.getTimeseries(taskId, 'cells/active', 0, nt, stride),
    ]);

    const uData = uRes.data.data as number[][][];
    const vData = vRes.data.data as number[][][];
    const cxData = cxRes.data.data as number[][];
    const cyData = cyRes.data.data as number[][];
    const activeData = activeRes.data.data as number[][];

    const frameIdx = Math.min(0, nFrames - 1);
    setFlowData({ u: uData[frameIdx], v: vData[frameIdx] });

    const positions: number[][][] = [];
    const active: boolean[][] = [];
    for (let f = 0; f < nFrames; f++) {
      const framePositions: number[][] = [];
      const frameActive: boolean[] = [];
      for (let c = 0; c < ncells; c++) {
        const normX = cxData[f] ? cxData[f][c] / (nx - 1) : 0;
        const normY = cyData[f] ? cyData[f][c] / (ny - 1) : 0;
        framePositions.push([normX, 1 - normY]);
        frameActive.push(!!activeData[f]?.[c]);
      }
      positions.push(framePositions);
      active.push(frameActive);
    }
    setTrajectoryData({ positions, active });

    const endTime = performance.now();
    setLoadTime(endTime - startTime);
  }, [taskId]);

  const loadMetadata = useCallback(async () => {
    setLoading(true);
    try {
      const res = await tasksApi.getMetadata(taskId);
      setMetadata(res.data);
      if (useBinary) {
        await loadAllDataBinary(res.data);
      } else {
        await loadAllDataJson(res.data);
      }
    } catch (err) {
      console.error('Failed to load metadata:', err);
    } finally {
      setLoading(false);
    }
  }, [taskId, useBinary, loadAllDataBinary, loadAllDataJson]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    if (!isPlaying || !trajectoryData) return;
    const interval = setInterval(() => {
      setCurrentFrame((prev) => {
        const next = prev + 1;
        if (next >= trajectoryData.positions.length) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
    }, 50 / playbackSpeed);
    return () => clearInterval(interval);
  }, [isPlaying, playbackSpeed, trajectoryData]);

  useEffect(() => {
    if (!metadata || !flowData) return;
    const updateFlowFrame = async () => {
      const nt = metadata.config.nt as number;
      const stride = Math.max(1, Math.floor(nt / 100));
      const actualFrame = currentFrame * stride;
      try {
        if (useBinary) {
          const [uBuf, vBuf] = await Promise.all([
            tasksApi.getSliceBinary(taskId, 'flow/velocity_x', actualFrame),
            tasksApi.getSliceBinary(taskId, 'flow/velocity_y', actualFrame),
          ]);
          const uFlat = parseArrayBuffer(uBuf) as Float32Array;
          const vFlat = parseArrayBuffer(vBuf) as Float32Array;
          const uShape = parseArrayShape(uBuf).shape;
          const vShape = parseArrayShape(vBuf).shape;

          const u: number[][] = [];
          for (let i = 0; i < uShape[0]; i++) {
            const row: number[] = [];
            for (let j = 0; j < uShape[1]; j++) {
              row.push(uFlat[i * uShape[1] + j]);
            }
            u.push(row);
          }

          const v: number[][] = [];
          for (let i = 0; i < vShape[0]; i++) {
            const row: number[] = [];
            for (let j = 0; j < vShape[1]; j++) {
              row.push(vFlat[i * vShape[1] + j]);
            }
            v.push(row);
          }
          setFlowData({ u, v });
        } else {
          const [uRes, vRes] = await Promise.all([
            tasksApi.getSlice(taskId, 'flow/velocity_x', actualFrame),
            tasksApi.getSlice(taskId, 'flow/velocity_y', actualFrame),
          ]);
          setFlowData({ u: uRes.data.data, v: vRes.data.data });
        }
      } catch (err) {
        console.error('Failed to load flow frame:', err);
      }
    };
    updateFlowFrame();
  }, [currentFrame, taskId, metadata, useBinary]);

  const handleDownload = () => {
    window.open(tasksApi.download(taskId), '_blank');
  };

  const handleReset = () => {
    setCurrentFrame(0);
    setIsPlaying(false);
  };

  const toggleDataMode = () => {
    setUseBinary((prev) => !prev);
    setCurrentFrame(0);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[320px] bg-slate-900 rounded-lg">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-cyan-400" />
          <span className="text-slate-400">Loading simulation data...</span>
          <span className="text-xs text-slate-500">
            Using {useBinary ? 'Binary (ArrayBuffer)' : 'JSON'} transfer
          </span>
        </div>
      </div>
    );
  }

  const totalFrames = trajectoryData?.positions.length || 0;

  return (
    <div className="bg-slate-800 rounded-xl p-4 shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Settings className="w-5 h-5 text-cyan-400" />
          <h3 className="text-lg font-semibold text-white">Simulation Results</h3>
          {loadTime && (
            <span className="text-xs text-slate-500 ml-2">
              Loaded in {loadTime.toFixed(0)}ms
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleDataMode}
            className={`flex items-center gap-1.5 text-sm font-medium rounded-lg px-3 py-1.5 transition-colors ${
              useBinary
                ? 'bg-purple-600 hover:bg-purple-500 text-white'
                : 'bg-slate-700 hover:bg-slate-600 text-slate-300'
            }`}
          >
            <Zap className="w-4 h-4" />
            {useBinary ? 'Binary Mode' : 'JSON Mode'}
          </button>
          <select
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value as any)}
            className="bg-slate-700 text-white text-sm rounded-lg px-3 py-1.5 border border-slate-600 focus:outline-none focus:border-cyan-500"
          >
            <option value="both">Vector + Trajectory</option>
            <option value="vector">Vector Field Only</option>
            <option value="trajectory">Trajectory Only</option>
          </select>
          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium rounded-lg px-3 py-1.5 transition-colors"
          >
            <Download className="w-4 h-4" />
            Download HDF5
          </button>
        </div>
      </div>

      <div className="relative rounded-lg overflow-hidden" style={{ width, height }}>
        {(viewMode === 'vector' || viewMode === 'both') && flowData && (
          <div className="absolute inset-0">
            <VectorFieldCanvas
              width={width}
              height={height}
              u={flowData.u}
              v={flowData.v}
              scale={1.5}
              arrowSpacing={4}
            />
          </div>
        )}
        {(viewMode === 'trajectory' || viewMode === 'both') && trajectoryData && (
          <div className="absolute inset-0" style={{ opacity: viewMode === 'both' ? 0.85 : 1 }}>
            <TrajectoryCanvas
              width={width}
              height={height}
              data={trajectoryData}
              currentFrame={currentFrame}
              trailLength={40}
              cellRadius={3.5}
            />
          </div>
        )}
      </div>

      <div className="mt-4 space-y-3">
        <div className="flex items-center gap-3">
          <button
            onClick={handleReset}
            className="p-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white transition-colors"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="p-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white transition-colors"
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
          </button>
          <button
            onClick={() => setCurrentFrame(totalFrames - 1)}
            className="p-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white transition-colors"
          >
            <SkipForward className="w-4 h-4" />
          </button>
          <div className="flex-1">
            <input
              type="range"
              min={0}
              max={Math.max(0, totalFrames - 1)}
              value={currentFrame}
              onChange={(e) => setCurrentFrame(parseInt(e.target.value))}
              className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
          </div>
          <span className="text-sm text-slate-400 min-w-[80px] text-right">
            Frame {currentFrame + 1} / {totalFrames}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-400">Speed:</span>
          <div className="flex gap-1">
            {[0.5, 1, 2, 4].map((speed) => (
              <button
                key={speed}
                onClick={() => setPlaybackSpeed(speed)}
                className={`px-2 py-1 text-xs rounded transition-colors ${
                  playbackSpeed === speed
                    ? 'bg-cyan-600 text-white'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                {speed}x
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-4 h-1 rounded" style={{ background: 'hsl(240, 80%, 50%)' }} />
              <span className="text-xs text-slate-400">Low Velocity</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-1 rounded" style={{ background: 'hsl(0, 80%, 50%)' }} />
              <span className="text-xs text-slate-400">High Velocity</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
