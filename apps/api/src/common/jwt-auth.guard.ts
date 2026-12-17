import { SALES_CRM_WRITE } from "./sales-crm-write";
import { managedRoles } from "../users/managed-roles";
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import type { SessionUser } from "@herbal/types";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { PrismaService } from "../prisma/prisma.service";

export interface AccessTokenPayload {
  sub: string;
  type: "access";
  user: SessionUser;
}

/** Global guard: validates the `Authorization: Bearer <token>` header. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context
      .switchToHttp()
      .getRequest<{ method: string; headers: Record<string, string | undefined>; user?: SessionUser }>();
    const header = request.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;

    if (!token) throw new UnauthorizedException("Sign in to continue");

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException("Your session expired — sign in again");
    }
    if (payload.type !== "access" || !payload.user || payload.sub !== payload.user.id) {
      throw new UnauthorizedException("This token cannot access the API");
    }
    const current = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { role: true, name: true } });
    if (!current) throw new UnauthorizedException("Your account is unavailable");
    if (!["admin", ...managedRoles].includes(current.role)) {
      throw new UnauthorizedException("Your account role is unavailable");
    }
    const salesCrmWrite = current.role === "sales" &&
      this.reflector.get<boolean>(SALES_CRM_WRITE, context.getHandler());
    if (current.role !== "admin" && !salesCrmWrite && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      throw new ForbiddenException("Your account has view-only access. Contact an admin to make changes.");
    }
    request.user = { ...payload.user, name: current.name, role: current.role as SessionUser["role"] };
    return true;
  }
}
