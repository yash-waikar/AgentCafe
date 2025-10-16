import { Settings, Trash2, TestTube, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import ConnectionStatus from "./ConnectionStatus";
import type { MCPAgent } from "@/lib/mockMCPAgents";

interface AgentCardProps {
  agent: MCPAgent;
  onEdit?: (agent: MCPAgent) => void;
  onDelete?: (agentId: string) => void;
  onTest?: (agentId: string) => void;
}

export default function AgentCard({
  agent,
  onEdit,
  onDelete,
  onTest,
}: AgentCardProps) {
  const [showApiKey, setShowApiKey] = useState(false);

  const formatApiKey = (key: string) => {
    if (showApiKey) return key;
    return key.slice(0, 8) + "*".repeat(25) + key.slice(-6);
  };

  const formatNumber = (num: number) => {
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + "k";
    }
    return num.toString();
  };

  return (
    <div className="bg-white rounded-lg border shadow-sm hover:shadow-md transition-shadow p-6">
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-gray-900">{agent.name}</h3>
          <p className="text-sm text-gray-600 mt-1">{agent.description}</p>
        </div>

        <div className="flex items-center space-x-2 ml-4">
          <button
            onClick={() => onTest?.(agent.id)}
            className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
            title="Test connection"
          >
            <TestTube size={16} />
          </button>
          <button
            onClick={() => onEdit?.(agent)}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-50 rounded-md transition-colors"
            title="Edit agent"
          >
            <Settings size={16} />
          </button>
          <button
            onClick={() => onDelete?.(agent.id)}
            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
            title="Delete agent"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div className="mb-4">
        <ConnectionStatus status={agent.status} lastSeen={agent.lastSeen} />
      </div>
      <div className="space-y-3">
        <div>
          <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">
            API Key
          </label>
          <div className="mt-1 flex items-center space-x-2">
            <code className="text-sm font-mono text-gray-700 bg-gray-50 px-2 py-1 rounded flex-1">
              {formatApiKey(agent.apiKey)}
            </code>
            <button
              onClick={() => setShowApiKey(!showApiKey)}
              className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
            >
              {showApiKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        {/* Endpoint */}
        <div>
          <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Endpoint
          </label>
          <div className="mt-1">
            <code className="text-sm font-mono text-gray-700 bg-gray-50 px-2 py-1 rounded block truncate">
              {agent.endpoint}
            </code>
          </div>
        </div>

        {/* Capabilities */}
        <div>
          <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Capabilities
          </label>
          <div className="mt-1 flex flex-wrap gap-1">
            {agent.capabilities.map((capability, index) => (
              <span
                key={index}
                className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-blue-100 text-blue-800"
              >
                {capability}
              </span>
            ))}
          </div>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-3 gap-4 pt-4 border-t">
          <div className="text-center">
            <div className="text-lg font-semibold text-gray-900">
              {formatNumber(agent.requestCount)}
            </div>
            <div className="text-xs text-gray-500">Requests</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-semibold text-gray-900">
              {agent.avgResponseTime}ms
            </div>
            <div className="text-xs text-gray-500">Avg Response</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-semibold text-gray-900">
              {agent.errorRate}%
            </div>
            <div className="text-xs text-gray-500">Error Rate</div>
          </div>
        </div>
      </div>
    </div>
  );
}
