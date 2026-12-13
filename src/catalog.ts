// Ids the frontend map understands. Every map action the backend sends must use one of these.
// Mirrors LINE_ORDER and the non-interchange STATIONS in the site's src/lib/career.ts.
// Once ingestion lands, this will be read from data/career.json (exported from the site)
// so there is a single source of truth.

export const LINE_IDS = ["instinct", "syscloud", "ai", "campus"] as const;
export type LineId = (typeof LINE_IDS)[number];

export const STATIONS = {
  mysore: "Mysore",
  pondy: "Pondicherry",
  onboard: "Onboarding Pipeline",
  msync: "Metrics Sync",
  multicloud: "Multicloud Restore",
  deletion: "Business Deletion",
  partner: "Partner Portal",
  drift: "Schema Drift Guard",
  trial: "Trial Expiry",
  role: "Role Mgmt",
  ransom: "Ransomware Recovery",
  cred: "Credential Rotation",
  s3: "S3 Lifecycle Engine",
  cloudcfg: "Cloud Config Model",
  aiagents: "AI Agents",
  scaffold: "ETL Scaffolding",
  mcp: "MCP ETL Framework",
  monitor: "ETL Monitoring",
  svc: "Service Metrics",
  dws: "Morningstar DWS API",
  fe: "FE Price Ingestion",
  payload: "Payload Partitioning",
} as const satisfies Record<string, string>;

export type StationId = keyof typeof STATIONS;
export const STATION_IDS = Object.keys(STATIONS) as [StationId, ...StationId[]];

export const CONTACT_EMAIL = "suluksm@gmail.com";
export const LINKEDIN_URL = "https://www.linkedin.com/in/sulaiman-t-7a873b1b2";

export const LINES: Record<LineId, string> = {
  instinct: "Instinct Line (Instinct Digital, 2026–now)",
  syscloud: "SysCloud Line (SysCloud Technologies, both roles, 2021–26)",
  ai: "AI Express (AI agents and MCP work)",
  campus: "Campus Line (education, 2016–21)",
};
