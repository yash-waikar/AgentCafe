'use client';

import { Clock } from 'lucide-react';
import { EventIcon } from './EventIcon';
import { TimelineConnector } from './TimelineConnector';
import type { TimelineEvent } from '@/types/timeline';

interface ActivityEventProps {
  event: TimelineEvent;
  isLast?: boolean;
}

export function ActivityEvent({ event, isLast = false }: ActivityEventProps) {
  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const getEventTypeLabel = (type: string) => {
    return type.charAt(0).toUpperCase() + type.slice(1);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'text-green-600';
      case 'failed':
        return 'text-red-600';
      case 'pending':
        return 'text-yellow-600';
      default:
        return 'text-gray-600';
    }
  };

  return (
    <div className="relative pl-12 pb-8">
      {/* Icon */}
      <div className="absolute left-0 top-0">
        <EventIcon type={event.type} status={event.status} />
      </div>

      {/* Connector Line */}
      <TimelineConnector isLast={isLast} />

      {/* Content */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow">
        {/* Header */}
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2">
            <Clock size={14} className="text-gray-400" />
            <span className="text-xs font-mono text-gray-500">
              {formatTime(event.timestamp)}
            </span>
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded ${
                event.type === 'request'
                  ? 'bg-blue-100 text-blue-700'
                  : event.type === 'response'
                  ? 'bg-purple-100 text-purple-700'
                  : event.type === 'success'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-gray-100 text-gray-700'
              }`}
            >
              {getEventTypeLabel(event.type)}
            </span>
          </div>
          <span className={`text-xs font-medium ${getStatusColor(event.status)}`}>
            {event.status}
          </span>
        </div>

        {/* Agent Communication */}
        <div className="flex items-center gap-2 mb-3 text-sm">
          <span className="font-semibold text-gray-900">{event.senderAgentName}</span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            className="text-gray-400"
          >
            <path
              d="M3 8h10m0 0l-3-3m3 3l-3 3"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-semibold text-gray-900">{event.receiverAgentName}</span>
        </div>

        {/* Message */}
        <p className="text-sm text-gray-700 leading-relaxed">{event.message}</p>

        {/* Metadata */}
        {event.metadata && (
          <div className="mt-3 pt-3 border-t border-gray-100 flex gap-4 text-xs text-gray-500">
            {event.metadata.duration && (
              <span>Duration: {event.metadata.duration}ms</span>
            )}
            {event.metadata.dataSize && (
              <span>Size: {event.metadata.dataSize} KB</span>
            )}
            {event.metadata.errorCode && (
              <span className="text-red-600">Error: {event.metadata.errorCode}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}