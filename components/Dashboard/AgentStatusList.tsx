'use client';

import type { Agent } from '@/types/agent';
import { Circle } from 'lucide-react';

interface AgentStatusListProps {
  agents: Agent[];
}

const statusConfig = {
  idle: { color: 'text-gray-500', bg: 'bg-gray-100', label: 'Idle' },
  active: { color: 'text-blue-500', bg: 'bg-blue-100', label: 'Active' },
  processing: { color: 'text-yellow-500', bg: 'bg-yellow-100', label: 'Processing' },
  error: { color: 'text-red-500', bg: 'bg-red-100', label: 'Error' },
  completed: { color: 'text-green-500', bg: 'bg-green-100', label: 'Completed' },
};

export function AgentStatusList({ agents }: AgentStatusListProps) {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Agent Status</h2>
      
      <div className="space-y-2 max-h-96 overflow-y-auto">
        {agents.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            No agents available
          </div>
        ) : (
          agents.map((agent) => {
            const config = statusConfig[agent.status];
            return (
              <div
                key={agent.id}
                className="flex items-center justify-between p-3 rounded-lg border border-gray-100 hover:border-gray-200 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Circle size={8} className={`${config.color} fill-current`} />
                  <div>
                    <div className="font-medium text-gray-900">{agent.name}</div>
                    <div className="text-xs text-gray-500 capitalize">{agent.type}</div>
                  </div>
                </div>
                <div className={`px-2 py-1 rounded text-xs font-medium ${config.bg} ${config.color}`}>
                  {config.label}
                </div>
              </div>
            );
          })
        )}
      </div>

      {agents.length > 0 && (
        <div className="mt-4 pt-4 border-t border-gray-200">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Total:</span>
              <span className="font-medium">{agents.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Active:</span>
              <span className="font-medium text-green-600">
                {agents.filter((a) => a.status === 'active' || a.status === 'processing').length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}