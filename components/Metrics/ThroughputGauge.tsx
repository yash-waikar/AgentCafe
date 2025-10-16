import type { ThroughputData } from "@/lib/mockMetrics";

interface ThroughputGaugeProps {
  data: ThroughputData;
}

export default function ThroughputGauge({ data }: ThroughputGaugeProps) {
  const percentage = (data.current / data.max) * 100;
  const radius = 80;
  const strokeWidth = 12;
  const normalizedRadius = radius - strokeWidth * 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDasharray = `${circumference} ${circumference}`;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  const getColor = () => {
    if (percentage < 50) return "#10b981"; // green
    if (percentage < 80) return "#f59e0b"; // yellow
    return "#ef4444"; // red
  };

  return (
    <div className="bg-white rounded-lg border p-6 shadow-sm">
      <h3 className="text-lg font-semibold text-gray-900 mb-6">Throughput</h3>

      <div className="flex items-center justify-center">
        <div className="relative">
          <svg
            height={radius * 2}
            width={radius * 2}
            className="transform -rotate-90"
          >
            {/* Background circle */}
            <circle
              stroke="#e5e7eb"
              fill="transparent"
              strokeWidth={strokeWidth}
              r={normalizedRadius}
              cx={radius}
              cy={radius}
            />

            {/* Progress circle */}
            <circle
              stroke={getColor()}
              fill="transparent"
              strokeWidth={strokeWidth}
              strokeDasharray={strokeDasharray}
              style={{ strokeDashoffset }}
              strokeLinecap="round"
              r={normalizedRadius}
              cx={radius}
              cy={radius}
              className="transition-all duration-500 ease-in-out"
            />
          </svg>

          {/* Center text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="text-2xl font-bold text-gray-900">
              {data.current.toLocaleString()}
            </div>
            <div className="text-sm text-gray-500">{data.unit}</div>
            <div className="text-xs text-gray-400 mt-1">
              {percentage.toFixed(1)}% of max
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 flex justify-between items-center text-sm">
        <div className="text-gray-500">
          Current:{" "}
          <span className="font-medium text-gray-900">
            {data.current} {data.unit}
          </span>
        </div>
        <div className="text-gray-500">
          Max:{" "}
          <span className="font-medium text-gray-900">
            {data.max} {data.unit}
          </span>
        </div>
      </div>
    </div>
  );
}
