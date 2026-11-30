import { model, Schema, type InferSchemaType } from "mongoose";

/**
 * Keyed snapshots of chart data that is not relational (weekly revenue,
 * monthly targets and customer growth). Retrieved by `InsightsService`.
 */
const metricSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    points: { type: [Schema.Types.Mixed], default: [] },
    updatedAt: { type: Date, default: Date.now },
  },
  { collection: "metric_snapshots", versionKey: false },
);

export type MetricSnapshot = InferSchemaType<typeof metricSchema>;

export const MetricModel = model("MetricSnapshot", metricSchema);
