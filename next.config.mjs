export default {
  output: "standalone",
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: [
    "pg",
    "redis",
    "@sentry/node",
    "@opentelemetry/sdk-node",
  ],
};
