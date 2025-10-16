'use client';

import { Play, Pause, RotateCcw, Eye, EyeOff } from 'lucide-react';

interface ControlPanelProps {
  isRunning: boolean;
  speed: number;
  showDataFlow: boolean;
  onToggleRunning: () => void;
  onSpeedChange: (speed: number) => void;
  onToggleDataFlow: () => void;
  onReset: () => void;
}

export function ControlPanel({
  isRunning,
  speed,
  showDataFlow,
  onToggleRunning,
  onSpeedChange,
  onToggleDataFlow,
  onReset,
}: ControlPanelProps) {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Control Panel</h2>
      
      <div className="space-y-4">
        {/* Start/Stop Controls */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Simulation Control
          </label>
          <div className="flex gap-2">
            <button
              onClick={onToggleRunning}
              className={`flex items-center gap-2 px-4 py-2 rounded-md font-medium transition-colors ${
                isRunning
                  ? 'bg-red-500 hover:bg-red-600 text-white'
                  : 'bg-green-500 hover:bg-green-600 text-white'
              }`}
            >
              {isRunning ? (
                <>
                  <Pause size={16} />
                  Stop
                </>
              ) : (
                <>
                  <Play size={16} />
                  Start
                </>
              )}
            </button>
            
            <button
              onClick={onReset}
              className="flex items-center gap-2 px-4 py-2 rounded-md font-medium bg-gray-200 hover:bg-gray-300 text-gray-700 transition-colors"
            >
              <RotateCcw size={16} />
              Reset
            </button>
          </div>
        </div>

        {/* Speed Control */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Speed: {speed}x
          </label>
          <input
            type="range"
            min="0.5"
            max="3"
            step="0.5"
            value={speed}
            onChange={(e) => onSpeedChange(parseFloat(e.target.value))}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
          <div className="flex justify-between text-xs text-gray-500 mt-1">
            <span>0.5x</span>
            <span>3x</span>
          </div>
        </div>

        {/* Data Flow Visibility */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Visualization
          </label>
          <button
            onClick={onToggleDataFlow}
            className={`flex items-center gap-2 px-4 py-2 rounded-md font-medium transition-colors w-full justify-center ${
              showDataFlow
                ? 'bg-blue-500 hover:bg-blue-600 text-white'
                : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
            }`}
          >
            {showDataFlow ? (
              <>
                <Eye size={16} />
                Data Flow Visible
              </>
            ) : (
              <>
                <EyeOff size={16} />
                Data Flow Hidden
              </>
            )}
          </button>
        </div>

        {/* Status Indicator */}
        <div className="pt-4 border-t border-gray-200">
          <div className="flex items-center gap-2">
            <div
              className={`w-3 h-3 rounded-full ${
                isRunning ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
              }`}
            />
            <span className="text-sm text-gray-600">
              {isRunning ? 'Running' : 'Stopped'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}