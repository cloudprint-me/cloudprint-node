// Generated from test/fixtures/openapi.json by npm run openapi:sync.
export const contract = {
  permissions: [
    "agents:read",
    "printers:read",
    "documents:write",
    "print_jobs:write",
    "print_jobs:read",
  ],
  formats: ["pdf", "raw"],
  languages: ["tspl", "zpl", "cpcl", "escpos"],
  statuses: ["pending", "reserved", "printing", "printed", "failed", "cancelled"],
  intents: [
    "document",
    "shipping_label",
    "product_label",
    "invoice",
    "packing_slip",
    "a4_document",
    "receipt",
  ],
  color: ["default", "monochrome", "color"],
  duplex: ["default", "simplex", "duplex_long_edge", "duplex_short_edge"],
  scale: ["none", "fit"],
  orientation: ["default", "portrait", "landscape"],
} as const;
