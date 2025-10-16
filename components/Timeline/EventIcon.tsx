'use client';

import { ArrowRight, ArrowLeft, CheckCircle, XCircle, Bell } from 'lucide-react';
import type { TimelineEventType } from '@/types/timeline';

interface EventIconProps {
  type: TimelineEventType;
  status?: 'pending' | 'completed' | 'failed';
}

export function EventIcon({ type, status }: EventIconProps) {
  const getIconAndColor = () => {
    if (status === 'failed') {
      return {
        Icon: XCircle,
        bgColor: 'bg-red-100',
        iconColor: 'text-red-600',
      };
    }

    switch (type) {
      case 'request':
        return {
          Icon: ArrowRight,
          bgColor: 'bg-blue-100',
          iconColor: 'text-blue-600',
        };
      case 'response':
        return {
          Icon: ArrowLeft,
          bgColor: 'bg-purple-100',
          iconColor: 'text-purple-600',
        };
      case 'success':
        return {
          Icon: CheckCircle,
          bgColor: 'bg-green-100',
          iconColor: 'text-green-600',
        };
      case 'error':
        return {
          Icon: XCircle,
          bgColor: 'bg-red-100',
          iconColor: 'text-red-600',
        };
      case 'notification':
        return {
          Icon: Bell,
          bgColor: 'bg-yellow-100',
          iconColor: 'text-yellow-600',
        };
      default:
        return {
          Icon: ArrowRight,
          bgColor: 'bg-gray-100',
          iconColor: 'text-gray-600',
        };
    }
  };

  const { Icon, bgColor, iconColor } = getIconAndColor();

  return (
    <div className={`p-2 rounded-full ${bgColor}`}>
      <Icon size={16} className={iconColor} />
    </div>
  );
}