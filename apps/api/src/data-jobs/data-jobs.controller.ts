import { SalesCrmWrite } from "../common/sales-crm-write";
import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Body,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { createReadStream } from "node:fs";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import type { PageQuery } from "../common/pagination";
import { UsersService } from "../users/users.service";
import {
  CreateExportDto,
  CreateImportDto,
  type UploadedFile as UploadedFileRecord,
} from "./dto/data-job.dto";
import { FILE_UPLOAD_LIMIT } from "./storage.util";
import { DataJobsService } from "./data-jobs.service";

@Controller("data")
export class DataJobsController {
  constructor(private readonly jobs: DataJobsService, private readonly users: UsersService) {}

  @SalesCrmWrite()
  @Post("imports")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: FILE_UPLOAD_LIMIT },
      fileFilter: (_request, file, callback) => {
        if (/\.(csv|xlsx|xls)$/i.test(file.originalname)) {
          callback(null, true);
          return;
        }
        callback(new BadRequestException("Only .csv, .xlsx and .xls files are supported."), false);
      },
    }),
  )
  @HttpCode(202)
  async createImport(
    @UploadedFile() file: UploadedFileRecord | undefined,
    @Body() dto: CreateImportDto,
    @CurrentUser() user: SessionUser,
  ) {
    if (dto.resource !== "products" || user.role !== "sales") {
      await this.users.requireAdmin(user.id);
    }
    return this.jobs.createImport(user.id, dto, file, dto.resource === "products" && user.role === "sales");
  }

  @Get("imports")
  listImports(@Query() query: PageQuery, @CurrentUser() user: SessionUser) {
    return this.jobs.listImports(user.id, query);
  }

  @Get("imports/:id")
  getImport(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.jobs.getImport(user.id, id);
  }

  @Post("exports")
  @HttpCode(202)
  createExport(@Body() dto: CreateExportDto, @CurrentUser() user: SessionUser) {
    return this.jobs.createExport(user.id, dto);
  }

  @Get("exports")
  listExports(@Query() query: PageQuery, @CurrentUser() user: SessionUser) {
    return this.jobs.listExports(user.id, query);
  }

  @Get("exports/:id")
  getExport(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.jobs.getExport(user.id, id);
  }

  @Get("exports/:id/download")
  async downloadExport(
    @Param("id") id: string,
    @CurrentUser() user: SessionUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.jobs.downloadExport(user.id, id);
    if (!file) throw new BadRequestException("The export is not ready.");
    response.setHeader("Content-Disposition", `attachment; filename="${file.fileName}"`);
    response.setHeader(
      "Content-Type",
      file.fileName.endsWith(".json")
        ? "application/json; charset=utf-8"
        : "text/csv; charset=utf-8",
    );
    return new StreamableFile(createReadStream(file.path));
  }

  @Delete("imports/:id")
  removeImport(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.jobs.removeImport(user.id, id);
  }

  @Delete("exports/:id")
  removeExport(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.jobs.removeExport(user.id, id);
  }
}
