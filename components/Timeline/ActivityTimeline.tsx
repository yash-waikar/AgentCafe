"use client";

import { useEffect, useRef } from "react";
import { ActivityEvent } from "./ActivityEvent";
import type { TimelineEvent } from "@/types/timeline";
import { Activity } from "lucide-react";

interface ActivityTimelineProps {
  events: TimelineEvent[];
  maxEvents?: number;
}

export function ActivityTimeline({
  events,
  maxEvents = 50,
}: ActivityTimelineProps) {
  const timelineRef = useRef<HTMLDivElement>(null);
  const prevEventsLengthRef = useRef(events.length);

  // Auto-scroll to top when new events are added
  useEffect(() => {
    if (events.length > prevEventsLengthRef.current && timelineRef.current) {
      timelineRef.current.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    }
    prevEventsLengthRef.current = events.length;
  }, [events.length]);

  // Sort events by timestamp (newest first)
  const sortedEvents = [...events]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, maxEvents);

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6 pb-4 border-b border-gray-200">
        <div className="p-2 bg-blue-500 rounded-lg">
          <Activity size={20} className="text-white" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Activity Timeline
          </h2>
          <p className="text-sm text-gray-600">
            {sortedEvents.length}{" "}
            {sortedEvents.length === 1 ? "event" : "events"}
          </p>
        </div>
      </div>

      {/* Timeline Events */}
      <div
        ref={timelineRef}
        className="flex-1 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100"
      >
        {sortedEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-12">
            <div className="p-4 bg-gray-100 rounded-full mb-4">
              <Activity size={32} className="text-gray-400" />
            </div>
            <p className="text-gray-500 font-medium">No activity yet</p>
            <p className="text-sm text-gray-400 mt-1">
              Start the simulation to see agent interactions
            </p>
          </div>
        ) : (
          <div className="space-y-0">
            {sortedEvents.map((event, index) => (
              <ActivityEvent
                key={event.id}
                event={event}
                isLast={index === sortedEvents.length - 1}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
