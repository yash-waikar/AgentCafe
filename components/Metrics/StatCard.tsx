import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { StatCardData } from "@/lib/mockMetrics";

interface StatCardProps {
  data: StatCardData;
}

export default function StatCard({ data }: StatCardProps) {
  const { title, value, change, trend } = data;

  const getTrendIcon = () => {
    if (trend === "up") return <TrendingUp size={16} />;
    if (trend === "down") return <TrendingDown size={16} />;
    return <Minus size={16} />;
  };

  const getTrendColor = () => {
    if (trend === "up") return "text-green-600";
    if (trend === "down") return "text-red-600";
    return "text-gray-600";
  };

  const getChangePrefix = () => {
    return change > 0 ? "+" : "";
  };

  return (
    <div className="bg-white rounded-lg border p-6 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-600">{title}</h3>
        <div className={`flex items-center space-x-1 ${getTrendColor()}`}>
          {getTrendIcon()}
          <span className="text-sm font-medium">
            {getChangePrefix()}
            {change.toFixed(1)}%
          </span>
        </div>
      </div>

      <div className="mt-2">
        <p className="text-3xl font-bold text-gray-900">{value}</p>
      </div>

      <div className="mt-4">
        <div className="text-xs text-gray-500">vs. previous period</div>
      </div>
    </div>
  );
}
