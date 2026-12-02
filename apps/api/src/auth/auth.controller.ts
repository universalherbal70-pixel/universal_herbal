import { Body, Controller, Get, Post, Query, Req } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { IsString, MinLength } from "class-validator";
import type { Request } from "express";
import { CurrentUser } from "../common/current-user.decorator";
import { Public } from "../common/public.decorator";
import { LoginLogService, type LoginMetadata } from "../mongo/login-log.service";
import { UsersService } from "../users/users.service";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { SignupDto } from "./dto/signup.dto";

class RefreshDto {
  @IsString()
  @MinLength(10)
  refreshToken!: string;
}

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly loginLog: LoginLogService,
    private readonly users: UsersService,
  ) {}

  private metadata(request: Request): LoginMetadata {
    const forwarded = request.headers["x-forwarded-for"];
    return {
      ip: request.ip || (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(",")[0])?.trim(),
      userAgent: request.headers["user-agent"],
    };
  }

  @Public()
  @Post("login")
  login(@Body() dto: LoginDto, @Req() request: Request) {
    return this.auth.login(dto, this.metadata(request));
  }

  /** Recent sign-ins from the MongoDB "users" collection. */
  @Get("logins")
  async logins(@CurrentUser() user: SessionUser, @Query("limit") limit?: string) {
    const userId = (await this.users.isAdmin(user.id)) ? undefined : user.id;
    const [data, total] = await Promise.all([
      this.loginLog.recent(limit ? Number(limit) : 50, userId),
      this.loginLog.count(userId),
    ]);
    return { data, total };
  }

  @Public()
  @Post("signup")
  signup(@Body() dto: SignupDto) {
    return this.auth.signup(dto);
  }

  @Public()
  @Post("refresh")
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Get("me")
  me(@CurrentUser() user: SessionUser) {
    return this.auth.me(user.id);
  }
}
