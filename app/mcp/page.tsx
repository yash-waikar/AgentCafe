"use client";

import { useState } from "react";
import { Plus, RefreshCw, Search, Filter } from "lucide-react";
import AgentCard from "@/components/MCP/AgentCard";
import AddAgentModal from "@/components/MCP/AddAgentModal";
import { mockMCPAgents } from "@/lib/mockMCPAgents";
import type { MCPAgent } from "@/lib/mockMCPAgents";

export default function MCPHubPage() {
  const [agents, setAgents] = useState<MCPAgent[]>(mockMCPAgents);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const filteredAgents = agents.filter((agent) => {
    const matchesSearch =
      agent.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      agent.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || agent.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const statusCounts = agents.reduce((acc, agent) => {
    acc[agent.status] = (acc[agent.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const handleAddAgent = (
    newAgent: Omit<
      MCPAgent,
      "id" | "lastSeen" | "requestCount" | "avgResponseTime" | "errorRate"
    >
  ) => {
    const agent: MCPAgent = {
      ...newAgent,
      id: `agent-${Date.now()}`,
      lastSeen: new Date().toISOString(),
      requestCount: 0,
      avgResponseTime: 0,
      errorRate: 0,
    };
    setAgents([...agents, agent]);
  };

  const handleDeleteAgent = (agentId: string) => {
    if (confirm("Are you sure you want to delete this agent?")) {
      setAgents(agents.filter((agent) => agent.id !== agentId));
    }
  };

  const handleTestAgent = async (agentId: string) => {
    // Simulate testing connection
    setAgents(
      agents.map((agent) =>
        agent.id === agentId
          ? { ...agent, status: "connecting" as const }
          : agent
      )
    );

    setTimeout(() => {
      setAgents(
        agents.map((agent) =>
          agent.id === agentId
            ? {
                ...agent,
                status:
                  Math.random() > 0.3
                    ? ("connected" as const)
                    : ("error" as const),
                lastSeen: new Date().toISOString(),
              }
            : agent
        )
      );
    }, 2000);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await new Promise((resolve) => setTimeout(resolve, 1000));

    setAgents(
      agents.map((agent) => ({
        ...agent,
        lastSeen: new Date().toISOString(),
        status: Math.random() > 0.8 ? "error" : agent.status,
      }))
    );

    setIsRefreshing(false);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">MCP Hub</h1>
              <p className="mt-2 text-gray-600">
                Manage AI agent connections and monitor their status
              </p>
            </div>

            <div className="mt-4 sm:mt-0 flex items-center space-x-3">
              <button
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={`mr-2 ${isRefreshing ? "animate-spin" : ""}`}
                />
                Refresh
              </button>

              <button
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex items-center rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <Plus size={16} className="mr-2" />
                Add Agent
              </button>
            </div>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="bg-white rounded-lg border p-4 text-center">
            <div className="text-2xl font-bold text-gray-900">
              {agents.length}
            </div>
            <div className="text-sm text-gray-500">Total Agents</div>
          </div>
          <div className="bg-white rounded-lg border p-4 text-center">
            <div className="text-2xl font-bold text-green-600">
              {statusCounts.connected || 0}
            </div>
            <div className="text-sm text-gray-500">Connected</div>
          </div>
          <div className="bg-white rounded-lg border p-4 text-center">
            <div className="text-2xl font-bold text-yellow-600">
              {statusCounts.connecting || 0}
            </div>
            <div className="text-sm text-gray-500">Connecting</div>
          </div>
          <div className="bg-white rounded-lg border p-4 text-center">
            <div className="text-2xl font-bold text-red-600">
              {(statusCounts.error || 0) + (statusCounts.disconnected || 0)}
            </div>
            <div className="text-sm text-gray-500">Issues</div>
          </div>
        </div>

        <div className="mb-6 flex flex-col sm:flex-row sm:items-center space-y-3 sm:space-y-0 sm:space-x-4">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Search agents..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div className="flex items-center space-x-2">
            <Filter size={16} className="text-gray-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">All Status</option>
              <option value="connected">Connected</option>
              <option value="connecting">Connecting</option>
              <option value="disconnected">Disconnected</option>
              <option value="error">Error</option>
            </select>
          </div>
        </div>

        {filteredAgents.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {filteredAgents.map((agent) => (
              <AgentCard
                key={agent.id}
                agent={agent}
                onDelete={handleDeleteAgent}
                onTest={handleTestAgent}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <div className="text-gray-500 text-lg mb-2">
              {searchTerm || statusFilter !== "all"
                ? "No agents match your filters"
                : "No agents configured"}
            </div>
            <div className="text-sm text-gray-400 mb-4">
              {searchTerm || statusFilter !== "all"
                ? "Try adjusting your search or filter criteria"
                : "Get started by adding your first AI agent connection"}
            </div>
            {!searchTerm && statusFilter === "all" && (
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex items-center rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <Plus size={16} className="mr-2" />
                Add Your First Agent
              </button>
            )}
          </div>
        )}

        <AddAgentModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onAdd={handleAddAgent}
        />
      </div>
    </div>
  );
}
