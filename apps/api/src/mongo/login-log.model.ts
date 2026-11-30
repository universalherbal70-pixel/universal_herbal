import { model, Schema, type InferSchemaType } from "mongoose";

/**
 * One document per successful sign-in.
 *
 * MongoDB is the audit store here (the "users" collection you can browse in
 * Compass/mongosh); PostgreSQL/Prisma still owns the actual user accounts.
 * Keeping them separate means login activity never bloats the CRM tables.
 */
const loginLogSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, index: true },
    role: { type: String, required: true },
    loggedInAt: { type: Date, default: Date.now, index: true },
    ip: { type: String },
    userAgent: { type: String },
  },
  { collection: "users", versionKey: false },
);

export type LoginLog = InferSchemaType<typeof loginLogSchema>;

export const LoginLogModel = model("LoginLog", loginLogSchema);
