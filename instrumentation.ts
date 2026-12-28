export async function register() {
  // Keep the imports inside this block: after an early return, `next dev` still
  // bundles them for the Edge runtime, where they cannot load.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { checkDatabaseLocale } = await import("./shared/server/database-locale");
    await checkDatabaseLocale(process.env);
    if (process.env.CRM_SENTRY_DSN) {
      const sentry = await import("@sentry/node");
      sentry.init({
        dsn: process.env.CRM_SENTRY_DSN,
        defaultIntegrations: false,
        beforeSend(event) {
          return {
            type: event.type,
            level: event.level,
            message: "CRM failure",
            event_id: event.event_id,
          };
        },
      });
    }
    if (process.env.CRM_OTLP_URL) {
      const { NodeSDK } = await import("@opentelemetry/sdk-node");
      const { OTLPTraceExporter } =
        await import("@opentelemetry/exporter-trace-otlp-http");
      new NodeSDK({
        autoDetectResources: false,
        traceExporter: new OTLPTraceExporter({ url: process.env.CRM_OTLP_URL }),
        instrumentations: [],
      }).start();
    }
  }
}
