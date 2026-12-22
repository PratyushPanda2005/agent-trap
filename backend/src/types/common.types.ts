export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  error?: {
    code: string;
    details?: unknown;
  };
}

export interface ServiceHealth {
  service: string;
  status: "healthy";
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
}

export interface DatabaseHealth {
  service: string;
  status: "healthy" | "unavailable";
  database: "connected" | "not_configured" | "unreachable";
  latencyMs?: number;
  timestamp: string;
}

