'use client';

interface TimelineConnectorProps {
  isLast?: boolean;
}

export function TimelineConnector({ isLast = false }: TimelineConnectorProps) {
  if (isLast) return null;

  return (
    <div className="absolute left-[19px] top-10 bottom-0 w-0.5 bg-gradient-to-b from-gray-300 to-transparent" />
  );
}