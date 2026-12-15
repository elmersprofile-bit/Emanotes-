import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { NodeSDK } from "@opentelemetry/sdk-node";

const SUPERLOG_ENDPOINT = "https://superlog.sh/api/ingest";

if (!process.env.OTEL_EXPORTER_OTLP_HEADERS && process.env.SUPERLOG_INGEST_KEY?.startsWith("sl_ingest_")) {
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT ||= SUPERLOG_ENDPOINT;
  process.env.OTEL_EXPORTER_OTLP_HEADERS ||= `x-api-key=${process.env.SUPERLOG_INGEST_KEY}`;
  process.env.OTEL_EXPORTER_OTLP_PROTOCOL ||= "http/protobuf";
}

if (process.env.OTEL_EXPORTER_OTLP_HEADERS) {
  const sdk = new NodeSDK({
    serviceName: "emanotes",
    traceExporter: new OTLPTraceExporter(),
    instrumentations: [
      getNodeAutoInstrumentations({
        "@opentelemetry/instrumentation-fs": { enabled: false },
      }),
    ],
  });
  sdk.start();

  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => void sdk.shutdown().finally(() => process.exit(0)));
  }
}
