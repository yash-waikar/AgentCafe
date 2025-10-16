import type { LatencyData } from "@/lib/mockMetrics";

interface LatencyChartProps {
  data: LatencyData[];
}

export default function LatencyChart({ data }: LatencyChartProps) {
  const maxLatency = Math.max(
    ...data.flatMap((d) => [d.avgLatency, d.p95Latency, d.p99Latency])
  );

  return (
    <div className="bg-white rounded-lg border p-6 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-gray-900">
          Agent Latency Breakdown
        </h3>
        <div className="flex items-center space-x-4 text-sm">
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 bg-blue-500 rounded"></div>
            <span>Average</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 bg-yellow-500 rounded"></div>
            <span>P95</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 bg-red-500 rounded"></div>
            <span>P99</span>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {data.map((agent, index) => (
          <div key={index}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">
                {agent.agent}
              </span>
              <span className="text-xs text-gray-500">
                Avg: {agent.avgLatency}ms
              </span>
            </div>

            <div className="relative">
              <div className="w-full h-6 bg-gray-100 rounded-md"></div>
              <div
                className="absolute top-0 h-6 bg-red-500 rounded-md"
                style={{ width: `${(agent.p99Latency / maxLatency) * 100}%` }}
              ></div>

              <div
                className="absolute top-0 h-6 bg-yellow-500 rounded-md"
                style={{ width: `${(agent.p95Latency / maxLatency) * 100}%` }}
              ></div>
              <div
                className="absolute top-0 h-6 bg-blue-500 rounded-md"
                style={{ width: `${(agent.avgLatency / maxLatency) * 100}%` }}
              ></div>
              <div className="absolute inset-0 flex items-center justify-between px-2 text-xs text-white font-medium">
                <span>{agent.avgLatency}ms</span>
                <div className="flex space-x-2">
                  <span>P95: {agent.p95Latency}ms</span>
                  <span>P99: {agent.p99Latency}ms</span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
