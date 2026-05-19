import React, { useState, useEffect } from 'react';
import { Beaker, Activity, RefreshCw, Play } from 'lucide-react';
import { ConfigForm } from '../components/ParamForm/ConfigForm';
import { ExperimentList } from '../components/TaskList/ExperimentList';
import { VisualizationView } from '../components/Canvas/VisualizationView';
import { useAppStore } from '../store/appStore';
import { SimulationConfig, SimulationTask } from '../types';

const HomePage: React.FC = () => {
  const {
    experiments,
    selectedExperiment,
    selectedTask,
    tasks,
    loading,
    fetchExperiments,
    createExperiment,
    deleteExperiment,
    selectExperiment,
    selectTask,
    runExperiment,
    refreshTaskStatus,
  } = useAppStore();

  const [isCreating, setIsCreating] = useState(false);
  const [runningExperiments, setRunningExperiments] = useState<Set<string>>(new Set());
  const [activeView, setActiveView] = useState<'list' | 'results'>('list');

  useEffect(() => {
    fetchExperiments();
  }, [fetchExperiments]);

  useEffect(() => {
    const interval = setInterval(() => {
      tasks
        .filter((t) => t.status === 'running' || t.status === 'pending')
        .forEach((t) => refreshTaskStatus(t.id));
    }, 2000);
    return () => clearInterval(interval);
  }, [tasks, refreshTaskStatus]);

  const handleCreateExperiment = async (config: SimulationConfig) => {
    setIsCreating(true);
    try {
      await createExperiment(config);
    } catch (err) {
      console.error('Failed to create experiment:', err);
    } finally {
      setIsCreating(false);
    }
  };

  const handleRunExperiment = async (id: string) => {
    setRunningExperiments((prev) => new Set(prev).add(id));
    try {
      await runExperiment(id);
    } catch (err) {
      console.error('Failed to run experiment:', err);
    } finally {
      setRunningExperiments((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleViewResults = (task: SimulationTask) => {
    selectTask(task);
    setActiveView('results');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-[1800px] mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/30">
              <Beaker className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
                MicroSim
              </h1>
              <p className="text-xs text-slate-500">Microfluidic Cell Simulation Platform</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={fetchExperiments}
              disabled={loading}
              className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 text-sm">
              <Activity className="w-4 h-4 text-green-400" />
              <span className="text-slate-300">{experiments.length} Experiments</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-[1800px] mx-auto px-6 py-6">
        {selectedTask && activeView === 'results' ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <button
                  onClick={() => {
                    selectTask(null);
                    setActiveView('list');
                  }}
                  className="text-sm text-cyan-400 hover:text-cyan-300 mb-2"
                >
                  ← Back to experiments
                </button>
                <h2 className="text-2xl font-bold text-white">
                  {experiments.find((e) => e.id === selectedTask.experiment_id)?.name}
                </h2>
                <p className="text-sm text-slate-400 mt-1">Task ID: {selectedTask.id}</p>
              </div>
            </div>
            <VisualizationView taskId={selectedTask.id} width={1200} height={480} />
          </div>
        ) : (
          <div className="grid grid-cols-12 gap-6">
            <div className="col-span-3 space-y-6">
              <div className="bg-slate-900/80 backdrop-blur rounded-2xl p-5 border border-slate-800">
                <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-cyan-600/20 flex items-center justify-center">
                    <Beaker className="w-4 h-4 text-cyan-400" />
                  </div>
                  New Experiment
                </h2>
                <ConfigForm onSubmit={handleCreateExperiment} isSubmitting={isCreating} />
              </div>
            </div>

            <div className="col-span-9 space-y-6">
              <div className="bg-slate-900/80 backdrop-blur rounded-2xl p-5 border border-slate-800">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-purple-600/20 flex items-center justify-center">
                      <Activity className="w-4 h-4 text-purple-400" />
                    </div>
                    Experiments
                  </h2>
                </div>
                <ExperimentList
                  experiments={experiments}
                  tasks={tasks}
                  selectedId={selectedExperiment?.id || null}
                  onSelect={selectExperiment}
                  onDelete={deleteExperiment}
                  onRun={handleRunExperiment}
                  onViewResults={handleViewResults}
                  runningTasks={runningExperiments}
                />
              </div>

              {selectedExperiment && (
                <div className="bg-slate-900/80 backdrop-blur rounded-2xl p-5 border border-slate-800">
                  <h2 className="text-lg font-semibold mb-4">Experiment Details</h2>
                  <div className="grid grid-cols-4 gap-4">
                    <div className="bg-slate-800 rounded-xl p-4">
                      <p className="text-xs text-slate-500 mb-1">Geometry</p>
                      <p className="text-sm font-medium text-white capitalize">
                        {selectedExperiment.config.geometry.type}
                      </p>
                    </div>
                    <div className="bg-slate-800 rounded-xl p-4">
                      <p className="text-xs text-slate-500 mb-1">Grid Resolution</p>
                      <p className="text-sm font-medium text-white">
                        {selectedExperiment.config.simulation.gridResolution}
                      </p>
                    </div>
                    <div className="bg-slate-800 rounded-xl p-4">
                      <p className="text-xs text-slate-500 mb-1">Cell Count</p>
                      <p className="text-sm font-medium text-white">
                        {selectedExperiment.config.cells.count}
                      </p>
                    </div>
                    <div className="bg-slate-800 rounded-xl p-4">
                      <p className="text-xs text-slate-500 mb-1">Duration</p>
                      <p className="text-sm font-medium text-white">
                        {selectedExperiment.config.simulation.totalTime}s
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex gap-3">
                    <button
                      onClick={() => handleRunExperiment(selectedExperiment.id)}
                      disabled={runningExperiments.has(selectedExperiment.id)}
                      className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 disabled:from-slate-600 disabled:to-slate-600 text-white font-medium py-2.5 px-4 rounded-xl transition-all shadow-lg shadow-green-600/20"
                    >
                      <Play className="w-4 h-4" />
                      Run Simulation
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-800 mt-12 py-6">
        <div className="max-w-[1800px] mx-auto px-6 text-center text-xs text-slate-500">
          MicroSim - Online Microfluidic Cell Simulation Platform
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
