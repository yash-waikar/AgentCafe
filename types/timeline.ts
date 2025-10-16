export type TimelineEventType = 'request' | 'response' | 'success' | 'error' | 'notification';

export type TimelineEventStatus = 'pending' | 'completed' | 'failed';

export interface TimelineEvent {
  id: string;
  timestamp: number;
  type: TimelineEventType;
  status: TimelineEventStatus;
  senderAgentId: string;
  senderAgentName: string;
  receiverAgentId: string;
  receiverAgentName: string;
  message: string;
  metadata?: {
    duration?: number;
    dataSize?: number;
    errorCode?: string;
  };
}