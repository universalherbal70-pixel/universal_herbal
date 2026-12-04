import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Res, StreamableFile, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { FILE_UPLOAD_LIMIT } from "../data-jobs/storage.util";
import { canPreview } from "./document-files";
import { DocumentQuery, UpdateDocumentDto, UploadDocumentDto } from "./documents.dto";
import { DocumentsService, type DocumentUpload } from "./documents.service";

@Controller("documents")
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(@Query() query: DocumentQuery, @CurrentUser() user: SessionUser) {
    return this.documents.list(query, user);
  }

  @Post()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: FILE_UPLOAD_LIMIT, files: 1, fields: 5, fieldSize: 2048 } }))
  upload(@UploadedFile() file: DocumentUpload | undefined, @Body() dto: UploadDocumentDto, @CurrentUser() user: SessionUser) {
    return this.documents.upload(file, dto, user);
  }

  @Get(":id/file")
  async file(@Param("id", ParseUUIDPipe) id: string, @Query("preview") preview: string, @CurrentUser() user: SessionUser, @Res({ passthrough: true }) response: Response) {
    const { row, stream } = await this.documents.file(id, user);
    const inline = preview === "true" && canPreview(row.mimeType);
    const filename = encodeURIComponent(Buffer.from(row.name).toString("utf8")).replace(/['()*]/g, (symbol) => `%${symbol.charCodeAt(0).toString(16).toUpperCase()}`);
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    return new StreamableFile(stream, {
      type: row.mimeType,
      disposition: `${inline ? "inline" : "attachment"}; filename*=UTF-8''${filename}`,
      length: row.size,
    });
  }

  @Patch(":id")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateDocumentDto, @CurrentUser() user: SessionUser) {
    return this.documents.update(id, dto, user);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: SessionUser) {
    return this.documents.remove(id, user);
  }
}
