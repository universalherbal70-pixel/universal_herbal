import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC_KEY = "isPublic";

/** Marks a route as unauthenticated — everything else requires a bearer token. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
