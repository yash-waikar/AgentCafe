"use client";

import { useEffect, useRef } from "react";
import * as d3 from "d3";
import type {
  GraphData,
  GraphNode,
  GraphLink,
  SimulationConfig,
} from "@/types/graph";
import type { AgentStatus } from "@/types/agent";

interface GraphVisualizationProps {
  data: GraphData;
  config: SimulationConfig;
  showDataFlow: boolean;
  onNodeClick?: (nodeId: string) => void;
}

const statusColors: Record<AgentStatus, string> = {
  idle: "#94a3b8",
  active: "#3b82f6",
  processing: "#f59e0b",
  error: "#ef4444",
  completed: "#10b981",
};

export function GraphVisualization({
  data,
  config,
  showDataFlow,
  onNodeClick,
}: GraphVisualizationProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const simulationRef = useRef<d3.Simulation<GraphNode, GraphLink> | null>(
    null
  );

  useEffect(() => {
    if (!svgRef.current || !data.nodes.length) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const width = config.width;
    const height = config.height;
    const g = svg.append("g");

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on("zoom", (event) => {
        g.attr("transform", event.transform);
      });

    svg.call(zoom);

    const simulation = d3
      .forceSimulation<GraphNode>(data.nodes)
      .force(
        "link",
        d3
          .forceLink<GraphNode, GraphLink>(data.links)
          .id((d) => d.id)
          .distance(config.linkDistance)
      )
      .force("charge", d3.forceManyBody().strength(config.chargeStrength))
      .force(
        "center",
        d3.forceCenter(width / 2, height / 2).strength(config.centerForce)
      )
      .force("collision", d3.forceCollide().radius(config.collisionRadius));

    simulationRef.current = simulation;
    const defs = svg.append("defs");
    defs
      .append("marker")
      .attr("id", "arrowhead")
      .attr("viewBox", "-0 -5 10 10")
      .attr("refX", 25)
      .attr("refY", 0)
      .attr("orient", "auto")
      .attr("markerWidth", 8)
      .attr("markerHeight", 8)
      .append("path")
      .attr("d", "M 0,-5 L 10,0 L 0,5")
      .attr("fill", "#64748b")
      .attr("opacity", 0.6);

    const link = g
      .append("g")
      .selectAll("line")
      .data(data.links)
      .join("line")
      .attr("stroke", "#64748b")
      .attr("stroke-opacity", (d) => (d.active && showDataFlow ? 0.8 : 0.3))
      .attr("stroke-width", (d) => (d.active && showDataFlow ? 2 : 1))
      .attr("marker-end", "url(#arrowhead)");

    const node = g
      .append("g")
      .selectAll("g")
      .data(data.nodes)
      .join("g")
      .call(
        d3
          .drag<SVGGElement, GraphNode>()
          .on("start", dragstarted)
          .on("drag", dragged)
          .on("end", dragended) as never
      );

    node
      .append("circle")
      .attr("r", 20)
      .attr("fill", (d) => statusColors[d.status])
      .attr("stroke", "#fff")
      .attr("stroke-width", 2)
      .style("cursor", "pointer")
      .on("click", (_event, d) => {
        onNodeClick?.(d.id);
      });

    node
      .append("text")
      .text((d) => d.name)
      .attr("x", 0)
      .attr("y", 35)
      .attr("text-anchor", "middle")
      .attr("font-size", "12px")
      .attr("fill", "#1e293b")
      .style("pointer-events", "none");

    node
      .append("circle")
      .attr("r", 6)
      .attr("cx", 14)
      .attr("cy", -14)
      .attr("fill", (d) => {
        if (d.status === "active" || d.status === "processing") {
          return "#10b981";
        }
        return "transparent";
      })
      .attr("stroke", "#fff")
      .attr("stroke-width", 1);

    simulation.on("tick", () => {
      link
        .attr("x1", (d) => (typeof d.source === "object" ? d.source.x ?? 0 : 0))
        .attr("y1", (d) => (typeof d.source === "object" ? d.source.y ?? 0 : 0))
        .attr("x2", (d) => (typeof d.target === "object" ? d.target.x ?? 0 : 0))
        .attr("y2", (d) =>
          typeof d.target === "object" ? d.target.y ?? 0 : 0
        );

      node.attr("transform", (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);
    });

    function dragstarted(
      event: d3.D3DragEvent<SVGGElement, GraphNode, GraphNode>
    ) {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      event.subject.fx = event.subject.x;
      event.subject.fy = event.subject.y;
    }

    function dragged(event: d3.D3DragEvent<SVGGElement, GraphNode, GraphNode>) {
      event.subject.fx = event.x;
      event.subject.fy = event.y;
    }

    function dragended(
      event: d3.D3DragEvent<SVGGElement, GraphNode, GraphNode>
    ) {
      if (!event.active) simulation.alphaTarget(0);
      event.subject.fx = null;
      event.subject.fy = null;
    }

    return () => {
      simulation.stop();
    };
  }, [data, config, showDataFlow, onNodeClick]);

  return (
    <svg
      ref={svgRef}
      width={config.width}
      height={config.height}
      className="border border-gray-200 rounded-lg bg-white"
    />
  );
}
