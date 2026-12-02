import { Injectable, Logger } from "@nestjs/common";
import type { LoginLogEntry, SessionUser } from "@herbal/types";
import { LoginLogModel } from "./login-log.model";
import { MongoService } from "./mongo.service";

export interface LoginMetadata {
  ip?: string;
  userAgent?: string;
}

/** Writes and reads the MongoDB "users" login-audit collection. */
@Injectable()
export class LoginLogService {
  private readonly logger = new Logger(LoginLogService.name);

  constructor(private readonly mongo: MongoService) {}

  /** Login must never fail because the audit store is down. */
  async record(user: SessionUser, metadata: LoginMetadata = {}): Promise<void> {
    if (!this.mongo.isConnected) return;

    try {
      await LoginLogModel.create({
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        loggedInAt: new Date(),
        ...(metadata.ip ? { ip: metadata.ip.slice(0, 64) } : {}),
        ...(metadata.userAgent ? { userAgent: metadata.userAgent.slice(0, 300) } : {}),
      });
    } catch (error) {
      this.logger.warn(
        `Could not record login for ${user.email}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async recent(limit = 50, userId?: string): Promise<LoginLogEntry[]> {
    if (!this.mongo.isConnected) return [];

    const take = Math.min(200, Math.max(1, Math.trunc(limit) || 50));
    try {
      const documents = await LoginLogModel.find(userId ? { userId } : {})
        .sort({ loggedInAt: -1 })
        .limit(take)
        .lean();

      return documents.map((document) => ({
        id: String(document._id),
        userId: document.userId,
        name: document.name,
        email: document.email,
        role: document.role as LoginLogEntry["role"],
        loggedInAt: new Date(document.loggedInAt).toISOString(),
        ip: document.ip ?? undefined,
        userAgent: document.userAgent ?? undefined,
      }));
    } catch (error) {
      this.logger.warn(
        `Could not read login history: ${error instanceof Error ? error.message : String(error)}`,
      );
      return [];
    }
  }

  async count(userId?: string): Promise<number> {
    if (!this.mongo.isConnected) return 0;
    try {
      return await LoginLogModel.countDocuments(userId ? { userId } : {});
    } catch {
      return 0;
    }
  }
}
