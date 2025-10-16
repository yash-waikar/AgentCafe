"use client";

import { useEffect, useState, useCallback } from "react";
import { GraphVisualization } from "@/components/Graph/GraphVisualization";
import { ControlPanel } from "@/components/ControlPanel/ControlPanel";
import { MetricsPanel } from "@/components/Dashboard/MetricsPanel";
import { AgentStatusList } from "@/components/Dashboard/AgentStatusList";
import { ActivityTimeline } from "@/components/Timeline/ActivityTimeline";
import { useAgentState } from "@/hooks/useAgentState";
import {
  generateMockAgents,
  generateMockConnections,
  simulateAgentUpdate,
} from "@/lib/mockData";
import {
  generateTimelineEvent,
  generateBatchTimelineEvents,
} from "@/lib/timelineGenerator";
import type { GraphData } from "@/types/graph";

export default function Home() {
  const {
    state,
    addAgent,
    updateAgent,
    addConnection,
    addTimelineEvent,
    updateMetrics,
    setRunning,
    setSpeed,
    toggleDataFlow,
    reset,
  } = useAgentState();

  const [graphData, setGraphData] = useState<GraphData>({
    nodes: [],
    links: [],
  });

  useEffect(() => {
    const mockAgents = generateMockAgents(6);
    const mockConnections = generateMockConnections(mockAgents);

    mockAgents.forEach((agent) => addAgent(agent));
    mockConnections.forEach((conn) => addConnection(conn));
    3;
    const initialEvents = generateBatchTimelineEvents(mockAgents, 10);
    initialEvents.forEach((event) => addTimelineEvent(event));

    updateMetrics({
      totalMessages: 0,
      averageLatency: 0,
      activeAgents: mockAgents.filter((a) => a.status === "active").length,
      errorCount: 0,
      throughput: 0,
    });
  }, [addAgent, addConnection, addTimelineEvent, updateMetrics]);

  useEffect(() => {
    setGraphData({
      nodes: state.agents.map((agent) => ({
        ...agent,
        x: agent.position?.x,
        y: agent.position?.y,
      })),
      links: state.connections.map((conn) => ({
        ...conn,
        source: conn.source,
        target: conn.target,
      })),
    });
  }, [state.agents, state.connections]);

  useEffect(() => {
    if (!state.isRunning) return;

    const interval = setInterval(() => {
      const updatedAgents = simulateAgentUpdate(state.agents);

      updatedAgents.forEach((agent) => {
        updateAgent(agent.id, {
          status: agent.status,
          metrics: agent.metrics,
        });
      });

      // Generate timeline events
      if (Math.random() > 0.3) {
        const newEvent = generateTimelineEvent(state.agents);
        if (newEvent) {
          addTimelineEvent(newEvent);
        }
      }

      const activeCount = updatedAgents.filter(
        (a) => a.status === "active" || a.status === "processing"
      ).length;

      updateMetrics({
        totalMessages:
          state.metrics.totalMessages + Math.floor(Math.random() * 10),
        averageLatency: Math.random() * 100,
        activeAgents: activeCount,
        errorCount: state.metrics.errorCount + (Math.random() > 0.95 ? 1 : 0),
        throughput: Math.random() * 50 + 20,
      });
    }, 1000 / state.speed);

    return () => clearInterval(interval);
  }, [
    state.isRunning,
    state.speed,
    state.agents,
    state.metrics,
    updateAgent,
    addTimelineEvent,
    updateMetrics,
  ]);

  const handleToggleRunning = useCallback(() => {
    setRunning(!state.isRunning);
  }, [state.isRunning, setRunning]);

  const handleReset = useCallback(() => {
    reset();
    const mockAgents = generateMockAgents(6);
    const mockConnections = generateMockConnections(mockAgents);
    mockAgents.forEach((agent) => addAgent(agent));
    mockConnections.forEach((conn) => addConnection(conn));
    const initialEvents = generateBatchTimelineEvents(mockAgents, 10);
    initialEvents.forEach((event) => addTimelineEvent(event));
  }, [reset, addAgent, addConnection, addTimelineEvent]);

  const handleNodeClick = useCallback((nodeId: string) => {
    console.log("Node clicked:", nodeId);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      <main className="max-w-[1800px] mx-auto px-6 py-6">
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-12 lg:col-span-3 space-y-6">
            <ControlPanel
              isRunning={state.isRunning}
              speed={state.speed}
              showDataFlow={state.showDataFlow}
              onToggleRunning={handleToggleRunning}
              onSpeedChange={setSpeed}
              onToggleDataFlow={toggleDataFlow}
              onReset={handleReset}
            />

            <AgentStatusList agents={state.agents} />
          </div>
          <div className="col-span-12 lg:col-span-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                Agent Network
              </h2>
              <div className="flex justify-center">
                <GraphVisualization
                  data={graphData}
                  config={{
                    width: 800,
                    height: 600,
                    centerForce: 0.05,
                    linkDistance: 150,
                    chargeStrength: -300,
                    collisionRadius: 30,
                  }}
                  showDataFlow={state.showDataFlow}
                  onNodeClick={handleNodeClick}
                />
              </div>
            </div>
          </div>
          <div className="col-span-12 lg:col-span-3 space-y-6">
            <MetricsPanel metrics={state.metrics} />
            <div className="h-[600px]">
              <ActivityTimeline events={state.timelineEvents} />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
