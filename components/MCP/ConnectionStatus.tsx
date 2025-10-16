import { CheckCircle, Clock, XCircle, AlertCircle } from "lucide-react";
import { agentStatusColors } from "@/lib/mockMCPAgents";

interface ConnectionStatusProps {
  status: "connected" | "connecting" | "disconnected" | "error";
  lastSeen?: string;
  size?: "sm" | "md" | "lg";
}

export default function ConnectionStatus({
  status,
  lastSeen,
  size = "md",
}: ConnectionStatusProps) {
  const getIcon = () => {
    const iconSize = size === "sm" ? 12 : size === "md" ? 16 : 20;

    switch (status) {
      case "connected":
        return <CheckCircle size={iconSize} />;
      case "connecting":
        return <Clock size={iconSize} />;
      case "disconnected":
        return <XCircle size={iconSize} />;
      case "error":
        return <AlertCircle size={iconSize} />;
      default:
        return <XCircle size={iconSize} />;
    }
  };

  const getStatusText = () => {
    switch (status) {
      case "connected":
        return "Connected";
      case "connecting":
        return "Connecting...";
      case "disconnected":
        return "Disconnected";
      case "error":
        return "Error";
      default:
        return "Unknown";
    }
  };

  const formatLastSeen = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffInMinutes = Math.floor(
      (now.getTime() - date.getTime()) / (1000 * 60)
    );

    if (diffInMinutes < 1) return "Just now";
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;

    const diffInHours = Math.floor(diffInMinutes / 60);
    if (diffInHours < 24) return `${diffInHours}h ago`;

    const diffInDays = Math.floor(diffInHours / 24);
    return `${diffInDays}d ago`;
  };

  const sizeClasses = {
    sm: "px-2 py-1 text-xs",
    md: "px-3 py-1 text-sm",
    lg: "px-4 py-2 text-base",
  };

  return (
    <div className="flex items-center space-x-2">
      <span
        className={`inline-flex items-center space-x-1 rounded-full border font-medium ${agentStatusColors[status]} ${sizeClasses[size]}`}
      >
        {getIcon()}
        <span>{getStatusText()}</span>
      </span>

      {lastSeen && (
        <span className="text-xs text-gray-500">
          {formatLastSeen(lastSeen)}
        </span>
      )}
    </div>
  );
}
