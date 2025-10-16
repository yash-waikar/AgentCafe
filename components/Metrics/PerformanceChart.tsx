"use client";

import { useMemo } from "react";
import type { MetricData } from "@/lib/mockMetrics";

interface PerformanceChartProps {
  data: MetricData[];
  title: string;
  color?: string;
  height?: number;
}

export default function PerformanceChart({
  data,
  title,
  color = "#3b82f6",
  height = 200,
}: PerformanceChartProps) {
  const chartData = useMemo(() => {
    if (!data.length) return { points: "", area: "", max: 0, min: 0 };

    const values = data.map((d) => d.value);
    const max = Math.max(...values);
    const min = Math.min(...values);
    const range = max - min || 1;

    const width = 100; // percentage
    const pointsPerValue = width / (data.length - 1);

    const points = data
      .map((d, i) => {
        const x = i * pointsPerValue;
        const y = height - ((d.value - min) / range) * (height - 20);
        return `${x},${y}`;
      })
      .join(" ");

    const areaPoints = `0,${height} ${points} ${width},${height}`;

    return { points, area: areaPoints, max, min };
  }, [data, height]);

  const formatValue = (value: number) => {
    return value.toFixed(1);
  };

  return (
    <div className="bg-white rounded-lg border p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
        <div className="text-sm text-gray-500">
          Range: {formatValue(chartData.min)}% - {formatValue(chartData.max)}%
        </div>
      </div>

      <div className="relative">
        <svg
          width="100%"
          height={height}
          viewBox={`0 0 100 ${height}`}
          className="overflow-visible"
        >
          {/* Grid lines */}
          {[0, 25, 50, 75, 100].map((y) => (
            <line
              key={y}
              x1="0"
              y1={height - (y / 100) * (height - 20)}
              x2="100"
              y2={height - (y / 100) * (height - 20)}
              stroke="#f3f4f6"
              strokeWidth="0.5"
            />
          ))}

          {/* Area */}
          <polygon
            points={chartData.area}
            fill={color}
            fillOpacity="0.1"
            stroke="none"
          />

          {/* Line */}
          <polyline
            points={chartData.points}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Data points */}
          {data.map((d, i) => {
            const pointsPerValue = 100 / (data.length - 1);
            const x = i * pointsPerValue;
            const y =
              height -
              ((d.value - chartData.min) /
                (chartData.max - chartData.min || 1)) *
                (height - 20);

            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r="2"
                fill={color}
                className="opacity-60 hover:opacity-100 transition-opacity"
              >
                <title>{`${new Date(
                  d.timestamp
                ).toLocaleTimeString()}: ${formatValue(d.value)}%`}</title>
              </circle>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="mt-4 flex items-center justify-between text-xs text-gray-500">
        <span>
          {data.length > 0
            ? new Date(data[0].timestamp).toLocaleTimeString()
            : ""}
        </span>
        <span>
          {data.length > 0
            ? new Date(data[data.length - 1].timestamp).toLocaleTimeString()
            : ""}
        </span>
      </div>
    </div>
  );
}
