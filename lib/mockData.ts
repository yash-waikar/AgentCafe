import type { Agent, Connection, AgentType, AgentStatus } from '@/types/agent';

const agentTypes: AgentType[] = ['coordinator', 'analyzer', 'executor', 'validator'];
const agentStatuses: AgentStatus[] = ['idle', 'active', 'processing', 'completed'];

export function generateMockAgents(count: number): Agent[] {
  const agents: Agent[] = [];
  
  for (let i = 0; i < count; i++) {
    const type = agentTypes[i % agentTypes.length];
    agents.push({
      id: `agent-${i + 1}`,
      name: `${type.charAt(0).toUpperCase() + type.slice(1)} ${i + 1}`,
      type,
      status: agentStatuses[Math.floor(Math.random() * agentStatuses.length)],
      metrics: {
        messagesProcessed: Math.floor(Math.random() * 1000),
        averageLatency: Math.random() * 100,
        errorRate: Math.random() * 0.1,
      },
    });
  }
  
  return agents;
}

export function generateMockConnections(agents: Agent[]): Connection[] {
  const connections: Connection[] = [];
  
  for (let i = 0; i < agents.length - 1; i++) {
    connections.push({
      id: `conn-${i}`,
      source: agents[i].id,
      target: agents[i + 1].id,
      strength: Math.random(),
      active: Math.random() > 0.5,
    });
  }
  
  // Add some cross connections
  if (agents.length > 3) {
    connections.push({
      id: `conn-cross-1`,
      source: agents[0].id,
      target: agents[agents.length - 1].id,
      strength: Math.random(),
      active: Math.random() > 0.5,
    });
  }
  
  return connections;
}

export function simulateAgentUpdate(agents: Agent[]): Agent[] {
  return agents.map((agent) => {
    const shouldUpdate = Math.random() > 0.7;
    if (!shouldUpdate) return agent;
    
    const newStatus = agentStatuses[Math.floor(Math.random() * agentStatuses.length)];
    return {
      ...agent,
      status: newStatus,
      metrics: {
        messagesProcessed: (agent.metrics?.messagesProcessed ?? 0) + Math.floor(Math.random() * 10),
        averageLatency: Math.random() * 100,
        errorRate: Math.random() * 0.1,
      },
    };
  });
}