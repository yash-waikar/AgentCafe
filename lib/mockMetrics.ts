export interface MetricData {
  timestamp: string;
  value: number;
}

export interface LatencyData {
  agent: string;
  avgLatency: number;
  p95Latency: number;
  p99Latency: number;
}

export interface ThroughputData {
  current: number;
  max: number;
  unit: string;
}

export interface StatCardData {
  title: string;
  value: string;
  change: number;
  trend: "up" | "down" | "neutral";
}

export function generatePerformanceData(hours: number = 24): MetricData[] {
  const data: MetricData[] = [];
  const now = new Date();
  const interval = (hours * 60) / 100;

  for (let i = 99; i >= 0; i--) {
    const timestamp = new Date(now.getTime() - i * interval * 60 * 1000);
    const baseValue = 85 + Math.sin(i / 10) * 10;
    const noise = (Math.random() - 0.5) * 15;
    const value = Math.max(0, Math.min(100, baseValue + noise));

    data.push({
      timestamp: timestamp.toISOString(),
      value: Math.round(value * 100) / 100,
    });
  }

  return data;
}

// Mock agent latency data
export const mockLatencyData: LatencyData[] = [
  { agent: "Agent Alpha", avgLatency: 45, p95Latency: 120, p99Latency: 200 },
  { agent: "Agent Beta", avgLatency: 32, p95Latency: 95, p99Latency: 150 },
  { agent: "Agent Gamma", avgLatency: 67, p95Latency: 180, p99Latency: 280 },
  { agent: "Agent Delta", avgLatency: 28, p95Latency: 85, p99Latency: 140 },
  { agent: "Agent Epsilon", avgLatency: 52, p95Latency: 145, p99Latency: 220 },
];

export const mockThroughputData: ThroughputData = {
  current: 847,
  max: 1200,
  unit: "req/min",
};

export const mockStatsData: StatCardData[] = [
  {
    title: "Active Agents",
    value: "12",
    change: 8.2,
    trend: "up",
  },
  {
    title: "Total Requests",
    value: "2.4M",
    change: 12.5,
    trend: "up",
  },
  {
    title: "Avg Response Time",
    value: "145ms",
    change: -5.3,
    trend: "down", // Down is good for response time
  },
  {
    title: "Success Rate",
    value: "99.2%",
    change: 0.8,
    trend: "up",
  },
  {
    title: "Error Rate",
    value: "0.8%",
    change: -2.1,
    trend: "down", // Down is good for error rate
  },
  {
    title: "CPU Usage",
    value: "67%",
    change: 3.4,
    trend: "up",
  },
];

// Time range options
export const timeRanges = [
  { label: "1 Hour", value: 1 },
  { label: "6 Hours", value: 6 },
  { label: "24 Hours", value: 24 },
  { label: "7 Days", value: 168 },
] as const;
