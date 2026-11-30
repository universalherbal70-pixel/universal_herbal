import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import type { SessionUser } from "@herbal/types";
import { IS_PUBLIC_KEY } from "./public.decorator";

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
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined>; user?: SessionUser }>();
    const header = request.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;

    if (!token) throw new UnauthorizedException("Sign in to continue");

    try {
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
      if (payload.type !== "access" || !payload.user) {
        throw new UnauthorizedException("This token cannot access the API");
      }
      request.user = payload.user;
      return true;
    } catch {
      throw new UnauthorizedException("Your session expired — sign in again");
    }
  }
}
