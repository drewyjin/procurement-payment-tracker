import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // No automatic upgrade reminders written into AGENTS.md.
    agentUpgrade: false,
    // Server Actions default to a 1MB request body -- too small for real
    // invoice/receipt uploads (~10MB per file, multiple files
    // per submission). Raised to comfortably cover a few full-size photos.
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;
