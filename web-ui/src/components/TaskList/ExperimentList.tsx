import React from 'react';
import { Play, Trash2, Clock, CheckCircle2, Loader2, XCircle, Eye } from 'lucide-react';
import { Experiment, SimulationTask } from '../../types';

interface ExperimentListProps {
  experiments: Experiment[];
  tasks: SimulationTask[];
  selectedId: string | null;
  onSelect: (exp: Experiment) => void;
  onDelete: (id: string) => void;
  onRun: (id: string) => void;
  onViewResults: (task: SimulationTask) => void;
  runningTasks: Set<string>;
}

export const ExperimentList: React.FC<ExperimentListProps> = ({
  experiments,
  tasks,
  selectedId,
  onSelect,
  onDelete,
  onRun,
  onViewResults,
  runningTasks,
}) => {
  const getStatusIcon = (status: SimulationTask['status']) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-4 h-4 text-green-400" />;
      case 'running':
        return <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />;
      case 'pending':
        return <Clock className="w-4 h-4 text-yellow-400" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-400" />;
    }
  };

  const getStatusText = (status: SimulationTask['status']) => {
    switch (status) {
      case 'completed':
        return 'Completed';
      case 'running':
        return 'Running';
      case 'pending':
        return 'Queued';
      case 'failed':
        return 'Failed';
    }
  };

  return (
    <div className="space-y-3">
      {experiments.length === 0 ? (
        <div className="text-center py-8 text-slate-400">
          <div className="text-sm">No experiments yet</div>
          <div className="text-xs mt-1">Create your first simulation</div>
        </div>
      ) : (
        experiments.map((exp) => {
          const expTasks = tasks.filter((t) => t.experiment_id === exp.id);
          const latestTask = expTasks[0];
          const hasCompletedTask = expTasks.some((t) => t.status === 'completed');
          const hasRunningTask = expTasks.some((t) => t.status === 'running' || t.status === 'pending');

          return (
            <div
              key={exp.id}
              className={`bg-slate-800 rounded-xl p-4 border-2 transition-all cursor-pointer ${
                selectedId === exp.id
                  ? 'border-cyan-500 shadow-lg shadow-cyan-500/20'
                  : 'border-transparent hover:border-slate-600'
              }`}
              onClick={() => onSelect(exp)}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <h4 className="font-medium text-white truncate">{exp.name}</h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {exp.config.cells.count} cells · {exp.config.simulation.gridResolution} grid
                  </p>
                </div>
                <div className="flex items-center gap-1 ml-2">
                  {hasCompletedTask && latestTask && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewResults(latestTask);
                      }}
                      className="p-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/40 text-cyan-400 transition-colors"
                      title="View Results"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onRun(exp.id);
                    }}
                    disabled={hasRunningTask || runningTasks.has(exp.id)}
                    className="p-1.5 rounded-lg bg-green-600/20 hover:bg-green-600/40 disabled:bg-slate-700 disabled:text-slate-500 text-green-400 transition-colors"
                    title="Run Simulation"
                  >
                    <Play className="w-4 h-4" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(exp.id);
                    }}
                    className="p-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/40 text-red-400 transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {latestTask && (
                <div className="mt-3 pt-3 border-t border-slate-700">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      {getStatusIcon(latestTask.status)}
                      <span className="text-slate-300">{getStatusText(latestTask.status)}</span>
                    </div>
                    <span className="text-slate-500">
                      {new Date(latestTask.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                  {latestTask.status === 'running' && (
                    <div className="mt-2">
                      <div className="w-full bg-slate-700 rounded-full h-1.5">
                        <div
                          className="bg-gradient-to-r from-cyan-500 to-blue-500 h-1.5 rounded-full transition-all"
                          style={{ width: `${latestTask.progress}%` }}
                        />
                      </div>
                      <div className="text-right text-xs text-slate-500 mt-1">
                        {Math.round(latestTask.progress)}%
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};
