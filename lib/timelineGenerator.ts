import type { Agent } from '@/types/agent';
import type { TimelineEvent, TimelineEventType, TimelineEventStatus } from '@/types/timeline';

const eventMessages = {
  request: [
    'Requesting market data analysis',
    'Fetching user behavior patterns',
    'Querying database for historical trends',
    'Requesting sentiment analysis',
    'Initiating data validation process',
    'Requesting resource allocation',
    'Querying external API endpoints',
    'Requesting model predictions',
  ],
  response: [
    'Market data retrieved successfully',
    'User patterns analyzed and compiled',
    'Historical trends data ready',
    'Sentiment analysis completed',
    'Data validation passed',
    'Resources allocated successfully',
    'API response received',
    'Model predictions generated',
  ],
  success: [
    'Task completed successfully',
    'Data processing finished',
    'Analysis results validated',
    'Optimization complete',
    'Synchronization successful',
    'Deployment verified',
  ],
  error: [
    'Connection timeout occurred',
    'Data validation failed',
    'Resource limit exceeded',
    'API rate limit reached',
    'Processing error encountered',
  ],
  notification: [
    'System health check passed',
    'New agent joined the network',
    'Configuration updated',
    'Backup completed',
  ],
};

export function generateTimelineEvent(
  agents: Agent[],
  eventType?: TimelineEventType
): TimelineEvent | null {
  if (agents.length < 2) return null;

  const type = eventType || (['request', 'response', 'success'] as TimelineEventType[])[
    Math.floor(Math.random() * 3)
  ];

  const status: TimelineEventStatus = 
    Math.random() > 0.9 ? 'failed' : 
    Math.random() > 0.3 ? 'completed' : 'pending';

  const senderIndex = Math.floor(Math.random() * agents.length);
  let receiverIndex = Math.floor(Math.random() * agents.length);
  
  // Ensure sender and receiver are different
  while (receiverIndex === senderIndex && agents.length > 1) {
    receiverIndex = Math.floor(Math.random() * agents.length);
  }

  const sender = agents[senderIndex];
  const receiver = agents[receiverIndex];

  const messages = eventMessages[type];
  const message = messages[Math.floor(Math.random() * messages.length)];

  return {
    id: `event-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    timestamp: Date.now(),
    type,
    status,
    senderAgentId: sender.id,
    senderAgentName: sender.name,
    receiverAgentId: receiver.id,
    receiverAgentName: receiver.name,
    message,
    metadata: {
      duration: Math.floor(Math.random() * 500) + 50,
      dataSize: Math.floor(Math.random() * 1000) + 10,
      ...(status === 'failed' && { errorCode: `ERR_${Math.floor(Math.random() * 9000) + 1000}` }),
    },
  };
}

export function generateBatchTimelineEvents(
  agents: Agent[],
  count: number
): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const now = Date.now();

  for (let i = 0; i < count; i++) {
    const event = generateTimelineEvent(agents);
    if (event) {
      // Spread events over the last 5 minutes
      event.timestamp = now - (count - i) * 5000;
      events.push(event);
    }
  }

  return events;
}