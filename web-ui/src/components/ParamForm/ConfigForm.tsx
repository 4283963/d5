import React, { useState } from 'react';
import { Play, Trash2, Clock, Cpu } from 'lucide-react';
import { SimulationConfig } from '../../types';

interface ConfigFormProps {
  onSubmit: (config: SimulationConfig) => void;
  isSubmitting?: boolean;
}

const defaultConfig: SimulationConfig = {
  name: 'New Simulation',
  geometry: {
    type: 'rect',
    width: 500e-6,
    height: 200e-6,
    channelWidth: 100e-6,
  },
  fluid: {
    viscosity: 1e-3,
    density: 1000.0,
    inletVelocity: 1e-3,
  },
  electric: {
    enabled: true,
    voltage: 10.0,
    electrodePositions: [],
  },
  cells: {
    count: 50,
    diameter: 15.0,
    density: 1050.0,
    permittivity: 60.0,
  },
  simulation: {
    totalTime: 5.0,
    timeStep: 1e-4,
    gridResolution: 80,
  },
};

export const ConfigForm: React.FC<ConfigFormProps> = ({ onSubmit, isSubmitting }) => {
  const [config, setConfig] = useState<SimulationConfig>(defaultConfig);

  const updateConfig = (path: string, value: any) => {
    setConfig((prev) => {
      const keys = path.split('.');
      const newConfig = { ...prev };
      let current: any = newConfig;
      for (let i = 0; i < keys.length - 1; i++) {
        current[keys[i]] = { ...current[keys[i]] };
        current = current[keys[i]];
      }
      current[keys[keys.length - 1]] = value;
      return newConfig;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(config);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-slate-300 mb-2">
          Experiment Name
        </label>
        <input
          type="text"
          value={config.name}
          onChange={(e) => updateConfig('name', e.target.value)}
          className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-cyan-500 transition-colors"
        />
      </div>

      <div className="bg-slate-800/50 rounded-xl p-4 space-y-4">
        <h4 className="text-sm font-semibold text-cyan-400 flex items-center gap-2">
          <Cpu className="w-4 h-4" />
          Geometry
        </h4>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Channel Type</label>
            <select
              value={config.geometry.type}
              onChange={(e) => updateConfig('geometry.type', e.target.value)}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="rect">Rectangular</option>
              <option value="cross">Cross</option>
              <option value="serpentine">Serpentine</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Grid Resolution</label>
            <input
              type="number"
              value={config.simulation.gridResolution}
              onChange={(e) => updateConfig('simulation.gridResolution', parseInt(e.target.value))}
              min={20}
              max={200}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Width (μm)</label>
            <input
              type="number"
              value={config.geometry.width * 1e6}
              onChange={(e) => updateConfig('geometry.width', parseFloat(e.target.value) * 1e-6)}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Height (μm)</label>
            <input
              type="number"
              value={config.geometry.height * 1e6}
              onChange={(e) => updateConfig('geometry.height', parseFloat(e.target.value) * 1e-6)}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>
      </div>

      <div className="bg-slate-800/50 rounded-xl p-4 space-y-4">
        <h4 className="text-sm font-semibold text-blue-400">Fluid Properties</h4>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Viscosity (Pa·s)</label>
            <input
              type="number"
              step="1e-4"
              value={config.fluid.viscosity}
              onChange={(e) => updateConfig('fluid.viscosity', parseFloat(e.target.value))}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Density (kg/m³)</label>
            <input
              type="number"
              value={config.fluid.density}
              onChange={(e) => updateConfig('fluid.density', parseFloat(e.target.value))}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs text-slate-400 mb-1">Inlet Velocity (m/s)</label>
            <input
              type="number"
              step="1e-4"
              value={config.fluid.inletVelocity}
              onChange={(e) => updateConfig('fluid.inletVelocity', parseFloat(e.target.value))}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>
      </div>

      <div className="bg-slate-800/50 rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-yellow-400">Electric Field</h4>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.electric.enabled}
              onChange={(e) => updateConfig('electric.enabled', e.target.checked)}
              className="w-4 h-4 accent-cyan-500"
            />
            <span className="text-xs text-slate-400">Enabled</span>
          </label>
        </div>
        {config.electric.enabled && (
          <div>
            <label className="block text-xs text-slate-400 mb-1">Voltage (V)</label>
            <input
              type="number"
              value={config.electric.voltage}
              onChange={(e) => updateConfig('electric.voltage', parseFloat(e.target.value))}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        )}
      </div>

      <div className="bg-slate-800/50 rounded-xl p-4 space-y-4">
        <h4 className="text-sm font-semibold text-purple-400">Cells</h4>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Cell Count</label>
            <input
              type="number"
              value={config.cells.count}
              onChange={(e) => updateConfig('cells.count', parseInt(e.target.value))}
              min={1}
              max={1000}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Diameter (μm)</label>
            <input
              type="number"
              value={config.cells.diameter}
              onChange={(e) => updateConfig('cells.diameter', parseFloat(e.target.value))}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>
      </div>

      <div className="bg-slate-800/50 rounded-xl p-4 space-y-4">
        <h4 className="text-sm font-semibold text-green-400 flex items-center gap-2">
          <Clock className="w-4 h-4" />
          Simulation
        </h4>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Total Time (s)</label>
            <input
              type="number"
              step="0.1"
              value={config.simulation.totalTime}
              onChange={(e) => updateConfig('simulation.totalTime', parseFloat(e.target.value))}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Time Step (s)</label>
            <input
              type="number"
              step="1e-5"
              value={config.simulation.timeStep}
              onChange={(e) => updateConfig('simulation.timeStep', parseFloat(e.target.value))}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:from-slate-600 disabled:to-slate-600 text-white font-semibold py-3 px-4 rounded-xl transition-all shadow-lg shadow-cyan-600/20"
      >
        <Play className="w-5 h-5" />
        {isSubmitting ? 'Creating...' : 'Create Experiment'}
      </button>
    </form>
  );
};
