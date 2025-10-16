"use client";

import { useReducer, useCallback } from "react";
import type {
  Agent,
  Message,
  Connection,
  PerformanceMetrics,
} from "@/types/agent";
import type { TimelineEvent } from "@/types/timeline";

interface AgentState {
  agents: Agent[];
  messages: Message[];
  connections: Connection[];
  timelineEvents: TimelineEvent[];
  metrics: PerformanceMetrics;
  isRunning: boolean;
  speed: number;
  showDataFlow: boolean;
}

type AgentAction =
  | { type: "ADD_AGENT"; payload: Agent }
  | { type: "UPDATE_AGENT"; payload: { id: string; updates: Partial<Agent> } }
  | { type: "REMOVE_AGENT"; payload: string }
  | { type: "ADD_MESSAGE"; payload: Message }
  | { type: "ADD_TIMELINE_EVENT"; payload: TimelineEvent }
  | { type: "ADD_CONNECTION"; payload: Connection }
  | {
      type: "UPDATE_CONNECTION";
      payload: { id: string; updates: Partial<Connection> };
    }
  | { type: "UPDATE_METRICS"; payload: Partial<PerformanceMetrics> }
  | { type: "SET_RUNNING"; payload: boolean }
  | { type: "SET_SPEED"; payload: number }
  | { type: "TOGGLE_DATA_FLOW" }
  | { type: "RESET" };

const initialState: AgentState = {
  agents: [],
  messages: [],
  connections: [],
  timelineEvents: [],
  metrics: {
    totalMessages: 0,
    averageLatency: 0,
    activeAgents: 0,
    errorCount: 0,
    throughput: 0,
  },
  isRunning: false,
  speed: 1,
  showDataFlow: true,
};

function agentReducer(state: AgentState, action: AgentAction): AgentState {
  switch (action.type) {
    case "ADD_AGENT":
      // Check if agent with same ID already exists
      const existingAgent = state.agents.find(
        (agent) => agent.id === action.payload.id
      );
      if (existingAgent) {
        return state; // Don't add duplicate
      }
      return {
        ...state,
        agents: [...state.agents, action.payload],
      };
    case "UPDATE_AGENT":
      return {
        ...state,
        agents: state.agents.map((agent) =>
          agent.id === action.payload.id
            ? { ...agent, ...action.payload.updates }
            : agent
        ),
      };
    case "REMOVE_AGENT":
      return {
        ...state,
        agents: state.agents.filter((agent) => agent.id !== action.payload),
      };
    case "ADD_MESSAGE":
      return {
        ...state,
        messages: [...state.messages.slice(-99), action.payload],
      };
    case "ADD_TIMELINE_EVENT":
      return {
        ...state,
        timelineEvents: [...state.timelineEvents.slice(-99), action.payload],
      };
    case "ADD_CONNECTION":
      return {
        ...state,
        connections: [...state.connections, action.payload],
      };
    case "UPDATE_CONNECTION":
      return {
        ...state,
        connections: state.connections.map((conn) =>
          conn.id === action.payload.id
            ? { ...conn, ...action.payload.updates }
            : conn
        ),
      };
    case "UPDATE_METRICS":
      return {
        ...state,
        metrics: { ...state.metrics, ...action.payload },
      };
    case "SET_RUNNING":
      return {
        ...state,
        isRunning: action.payload,
      };
    case "SET_SPEED":
      return {
        ...state,
        speed: action.payload,
      };
    case "TOGGLE_DATA_FLOW":
      return {
        ...state,
        showDataFlow: !state.showDataFlow,
      };
    case "RESET":
      return initialState;
    default:
      return state;
  }
}

export function useAgentState() {
  const [state, dispatch] = useReducer(agentReducer, initialState);

  const addAgent = useCallback((agent: Agent) => {
    dispatch({ type: "ADD_AGENT", payload: agent });
  }, []);

  const updateAgent = useCallback((id: string, updates: Partial<Agent>) => {
    dispatch({ type: "UPDATE_AGENT", payload: { id, updates } });
  }, []);

  const removeAgent = useCallback((id: string) => {
    dispatch({ type: "REMOVE_AGENT", payload: id });
  }, []);

  const addMessage = useCallback((message: Message) => {
    dispatch({ type: "ADD_MESSAGE", payload: message });
  }, []);

  const addTimelineEvent = useCallback((event: TimelineEvent) => {
    dispatch({ type: "ADD_TIMELINE_EVENT", payload: event });
  }, []);

  const addConnection = useCallback((connection: Connection) => {
    dispatch({ type: "ADD_CONNECTION", payload: connection });
  }, []);

  const updateConnection = useCallback(
    (id: string, updates: Partial<Connection>) => {
      dispatch({ type: "UPDATE_CONNECTION", payload: { id, updates } });
    },
    []
  );

  const updateMetrics = useCallback((metrics: Partial<PerformanceMetrics>) => {
    dispatch({ type: "UPDATE_METRICS", payload: metrics });
  }, []);

  const setRunning = useCallback((isRunning: boolean) => {
    dispatch({ type: "SET_RUNNING", payload: isRunning });
  }, []);

  const setSpeed = useCallback((speed: number) => {
    dispatch({ type: "SET_SPEED", payload: speed });
  }, []);

  const toggleDataFlow = useCallback(() => {
    dispatch({ type: "TOGGLE_DATA_FLOW" });
  }, []);

  const reset = useCallback(() => {
    dispatch({ type: "RESET" });
  }, []);

  return {
    state,
    addAgent,
    updateAgent,
    removeAgent,
    addMessage,
    addTimelineEvent,
    addConnection,
    updateConnection,
    updateMetrics,
    setRunning,
    setSpeed,
    toggleDataFlow,
    reset,
  };
}
