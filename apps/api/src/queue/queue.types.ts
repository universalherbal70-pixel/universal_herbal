export const QUEUE_NAMES = {
  whatsapp: "uh-whatsapp",
  notifications: "uh-notifications",
  imports: "uh-imports",
  exports: "uh-exports",
  mail: "uh-bulk-mail",
} as const;

export type NotificationSettingKey =
  | "lowStockAlerts"
  | "weeklyDigest"
  | "orderNotifications";

export interface NotificationJobData {
  userId: string;
  type: string;
  title: string;
  body: string;
  href?: string;
  data?: Record<string, unknown>;
  settingKey?: NotificationSettingKey;
}

export interface ImportJobData {
  jobId: string;
  userId: string;
  resource: "customers" | "leads" | "products";
  fileName: string;
  content: string;
  /** Base64 for binary Excel uploads, UTF-8 for CSV/JSON text. */
  encoding?: "utf8" | "base64";
  createOnly?: boolean;
}

export interface ExportJobData {
  jobId: string;
  userId: string;
  resource:
    | "customers"
    | "leads"
    | "products"
    | "orders"
    | "payments"
    | "inventory"
    | "notifications";
  format: "csv" | "json";
}

export interface BulkMailJobData {
  campaignId: string;
}
