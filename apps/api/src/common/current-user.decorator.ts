import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionUser => {
    const request = context.switchToHttp().getRequest<{ user: SessionUser }>();
    return request.user;
  },
);
