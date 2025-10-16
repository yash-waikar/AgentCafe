"use client";

import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import PerformanceChart from "@/components/Metrics/PerformanceChart";
import LatencyChart from "@/components/Metrics/LatencyChart";
import ThroughputGauge from "@/components/Metrics/ThroughputGauge";
import StatCard from "@/components/Metrics/StatCard";
import {
  generatePerformanceData,
  mockLatencyData,
  mockThroughputData,
  mockStatsData,
  timeRanges,
} from "@/lib/mockMetrics";

export default function MetricsPage() {
  const [selectedTimeRange, setSelectedTimeRange] = useState(24);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const performanceData = generatePerformanceData(selectedTimeRange);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1000));
    setIsRefreshing(false);
  };

  const handleExport = () => {
    // Simulate data export
    const data = {
      timestamp: new Date().toISOString(),
      timeRange: selectedTimeRange,
      performance: performanceData,
      latency: mockLatencyData,
      throughput: mockThroughputData,
      stats: mockStatsData,
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `metrics-${new Date().toISOString().split("T")[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                Metrics Dashboard
              </h1>
              <p className="mt-2 text-gray-600">
                Real-time performance monitoring and analytics
              </p>
            </div>

            <div className="mt-4 sm:mt-0 flex items-center space-x-3">
              {/* Time Range Selector */}
              <select
                value={selectedTimeRange}
                onChange={(e) => setSelectedTimeRange(Number(e.target.value))}
                className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {timeRanges.map((range) => (
                  <option key={range.value} value={range.value}>
                    {range.label}
                  </option>
                ))}
              </select>

              {/* Refresh Button */}
              <button
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={`mr-2 ${isRefreshing ? "animate-spin" : ""}`}
                />
                Refresh
              </button>

              {/* Export Button */}
              <button
                onClick={handleExport}
                className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <Download size={16} className="mr-2" />
                Export
              </button>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="mb-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {mockStatsData.map((stat, index) => (
            <StatCard key={index} data={stat} />
          ))}
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Performance Chart */}
          <div className="lg:col-span-2">
            <PerformanceChart
              data={performanceData}
              title="System Performance"
              color="#3b82f6"
              height={300}
            />
          </div>

          {/* Latency Chart */}
          <div className="lg:col-span-1">
            <LatencyChart data={mockLatencyData} />
          </div>

          {/* Throughput Gauge */}
          <div className="lg:col-span-1">
            <ThroughputGauge data={mockThroughputData} />
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-gray-500">
          Last updated: {new Date().toLocaleString()}
        </div>
      </div>
    </div>
  );
}
