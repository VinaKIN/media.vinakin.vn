export default {
  output: "standalone",
  poweredByHeader: false,
  devIndicators: false,
  // `next dev` must not write its own text into the project's AGENTS.md.
  agentRules: false,
  serverExternalPackages: [
    "pg",
    "redis",
    "@sentry/node",
    "@opentelemetry/sdk-node",
  ],
};
