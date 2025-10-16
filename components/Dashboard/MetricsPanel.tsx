"use client";

import { Activity, MessageSquare, Zap, AlertCircle } from "lucide-react";
import type { PerformanceMetrics } from "@/types/agent";

interface MetricsPanelProps {
  metrics: PerformanceMetrics;
}

export function MetricsPanel({ metrics }: MetricsPanelProps) {
  const metricCards = [
    {
      label: "Total Messages",
      value: metrics.totalMessages.toLocaleString(),
      icon: MessageSquare,
      color: "text-blue-500",
      bgColor: "bg-blue-50",
    },

    {
      label: "Avg Latency",
      value: `${metrics.averageLatency.toFixed(2)}ms`,
      icon: Zap,
      color: "text-yellow-500",
      bgColor: "bg-yellow-50",
    },
    {
      label: "Active Agents",
      value: metrics.activeAgents.toString(),
      icon: Activity,
      color: "text-green-500",
      bgColor: "bg-green-50",
    },
    {
      label: "Errors",
      value: metrics.errorCount.toString(),
      icon: AlertCircle,
      color: "text-red-500",
      bgColor: "bg-red-50",
    },
  ];

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">
        Performance Metrics
      </h2>

      <div className="grid grid-cols-2 gap-4">
        {metricCards.map((metric) => {
          const Icon = metric.icon;
          return (
            <div
              key={metric.label}
              className="p-4 rounded-lg border border-gray-100 hover:border-gray-200 transition-colors"
            >
              <div className="flex items-start justify-between mb-2">
                <span className="text-sm text-gray-600">{metric.label}</span>
                <div className={`p-2 rounded-lg ${metric.bgColor}`}>
                  <Icon size={16} className={metric.color} />
                </div>
              </div>
              <div className="text-2xl font-bold text-gray-900">
                {metric.value}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-4 border-t border-gray-200">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">Throughput</span>
          <span className="text-sm text-gray-600">
            {metrics.throughput} msg/s
          </span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className="bg-blue-500 h-2 rounded-full transition-all duration-300"
            style={{
              width: `${Math.min((metrics.throughput / 100) * 100, 100)}%`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
