export interface MCPAgent {
  id: string;
  name: string;
  description: string;
  status: "connected" | "connecting" | "disconnected" | "error";
  lastSeen: string;
  apiKey: string;
  endpoint: string;
  version: string;
  capabilities: string[];
  requestCount: number;
  avgResponseTime: number;
  errorRate: number;
}

export const mockMCPAgents: MCPAgent[] = [
  {
    id: "mcp-agent-1",
    name: "GPT-4 Assistant",
    description: "Advanced language model for complex reasoning and analysis",
    status: "connected",
    lastSeen: new Date(Date.now() - 2 * 60 * 1000).toISOString(), // 2 minutes ago
    apiKey: "sk-proj-*****************************abc123",
    endpoint: "https://api.openai.com/v1/chat/completions",
    version: "4.0",
    capabilities: [
      "text-generation",
      "code-completion",
      "analysis",
      "reasoning",
    ],
    requestCount: 1247,
    avgResponseTime: 850,
    errorRate: 0.2,
  },
  {
    id: "mcp-agent-2",
    name: "Claude-3 Sonnet",
    description: "Anthropic's constitutional AI for safe and helpful responses",
    status: "connected",
    lastSeen: new Date(Date.now() - 5 * 60 * 1000).toISOString(), // 5 minutes ago
    apiKey: "sk-ant-*****************************def456",
    endpoint: "https://api.anthropic.com/v1/messages",
    version: "3.5",
    capabilities: ["text-generation", "document-analysis", "ethical-reasoning"],
    requestCount: 892,
    avgResponseTime: 720,
    errorRate: 0.1,
  },
  {
    id: "mcp-agent-3",
    name: "Gemini Pro",
    description: "Google's multimodal AI with vision and text capabilities",
    status: "connecting",
    lastSeen: new Date(Date.now() - 15 * 60 * 1000).toISOString(), // 15 minutes ago
    apiKey: "AIza*****************************ghi789",
    endpoint: "https://generativelanguage.googleapis.com/v1/models/gemini-pro",
    version: "1.0",
    capabilities: ["text-generation", "image-analysis", "multimodal-reasoning"],
    requestCount: 634,
    avgResponseTime: 950,
    errorRate: 0.5,
  },
  {
    id: "mcp-agent-4",
    name: "Code Assistant",
    description: "Specialized AI for code generation and debugging",
    status: "connected",
    lastSeen: new Date(Date.now() - 1 * 60 * 1000).toISOString(), // 1 minute ago
    apiKey: "ghp_*****************************jkl012",
    endpoint: "https://api.github.com/copilot/v1/completions",
    version: "2.1",
    capabilities: [
      "code-generation",
      "debugging",
      "refactoring",
      "documentation",
    ],
    requestCount: 2156,
    avgResponseTime: 420,
    errorRate: 0.3,
  },
  {
    id: "mcp-agent-5",
    name: "Data Analyst",
    description: "AI specialized in data analysis and visualization",
    status: "error",
    lastSeen: new Date(Date.now() - 45 * 60 * 1000).toISOString(), // 45 minutes ago
    apiKey: "key_*****************************mno345",
    endpoint: "https://api.databot.ai/v2/analyze",
    version: "1.8",
    capabilities: ["data-analysis", "visualization", "statistical-modeling"],
    requestCount: 378,
    avgResponseTime: 1200,
    errorRate: 5.2,
  },
  {
    id: "mcp-agent-6",
    name: "Vision AI",
    description: "Computer vision AI for image and video analysis",
    status: "disconnected",
    lastSeen: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), // 2 hours ago
    apiKey: "vision_***********************pqr678",
    endpoint: "https://vision.googleapis.com/v1/images:annotate",
    version: "3.2",
    capabilities: [
      "image-recognition",
      "object-detection",
      "ocr",
      "scene-analysis",
    ],
    requestCount: 567,
    avgResponseTime: 1100,
    errorRate: 1.8,
  },
];

export const agentStatusColors = {
  connected: "bg-green-100 text-green-800 border-green-200",
  connecting: "bg-yellow-100 text-yellow-800 border-yellow-200",
  disconnected: "bg-gray-100 text-gray-800 border-gray-200",
  error: "bg-red-100 text-red-800 border-red-200",
} as const;

export const agentStatusIcons = {
  connected: "CheckCircle",
  connecting: "Clock",
  disconnected: "XCircle",
  error: "AlertCircle",
} as const;
