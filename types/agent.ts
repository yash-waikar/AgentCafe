export type AgentStatus = 'idle' | 'active' | 'processing' | 'error' | 'completed';

export type AgentType = 'coordinator' | 'analyzer' | 'executor' | 'validator';

export interface Agent {
  id: string;
  name: string;
  type: AgentType;
  status: AgentStatus;
  position?: { x: number; y: number };
  metrics?: {
    messagesProcessed: number;
    averageLatency: number;
    errorRate: number;
  };
}

export interface Message {
  id: string;
  fromAgentId: string;
  toAgentId: string;
  content: string;
  timestamp: number;
  type: 'request' | 'response' | 'notification';
}

export interface Connection {
  id: string;
  source: string;
  target: string;
  strength: number;
  active: boolean;
}

export interface PerformanceMetrics {
  totalMessages: number;
  averageLatency: number;
  activeAgents: number;
  errorCount: number;
  throughput: number;
}