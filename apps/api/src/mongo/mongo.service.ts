import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import mongoose from "mongoose";

/**
 * MongoDB connection used for document-shaped workspace analytics.
 * PostgreSQL/Prisma remains the source of truth for relational CRM records.
 */
@Injectable()
export class MongoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MongoService.name);
  private connected = false;

  constructor(private readonly config: ConfigService) {}

  get isConnected(): boolean {
    return this.connected;
  }

  async onModuleInit(): Promise<void> {
    const uri = this.config.get<string>("MONGODB_URI");
    if (!uri) {
      this.logger.warn("MONGODB_URI is not set — document-backed analytics are unavailable.");
      return;
    }

    try {
      await mongoose.connect(uri);
      this.connected = true;
      this.logger.log("Connected to MongoDB");
    } catch (error) {
      this.logger.error(
        `Could not connect to MongoDB: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.connected) {
      await mongoose.disconnect();
      this.connected = false;
    }
  }
}
