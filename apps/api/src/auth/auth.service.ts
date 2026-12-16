import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Prisma, type User } from "@prisma/client";
import type { AuthResponse, SessionUser } from "@herbal/types";
import bcrypt from "bcryptjs";
import { LoginLogService, type LoginMetadata } from "../mongo/login-log.service";
import { PrismaService } from "../prisma/prisma.service";
import { LoginDto } from "./dto/login.dto";
import { SignupDto } from "./dto/signup.dto";

const AVATAR_COLORS = ["#3F7D5B", "#C58A2C", "#D97757", "#7A8F3C", "#A06B9A", "#4E7A8A"];

function initialsFor(name: string, email: string) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return initials || email.slice(0, 2).toUpperCase();
}

function colorFor(email: string) {
  const hash = [...email].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly loginLog: LoginLogService,
  ) {}

  private sessionFor(user: User): SessionUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as SessionUser["role"],
      initials: user.initials,
      avatarColor: user.avatarColor,
    };
  }

  private async issueTokens(user: User, session: SessionUser): Promise<AuthResponse> {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      type: "access",
      user: session,
    });
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, type: "refresh" },
      { expiresIn: "30d" },
    );
    return { accessToken, refreshToken, user: session };
  }

  async signup(dto: SignupDto) {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException("An account with this email already exists");

    try {
      await this.prisma.user.create({
        data: {
          name,
          email,
          passwordHash: await bcrypt.hash(dto.password, 12),
          initials: initialsFor(name, email),
          avatarColor: colorFor(email),
          role: "pending",
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("An account with this email already exists");
      }
      throw error;
    }

    return { pending: true };
  }

  async login(dto: LoginDto, metadata: LoginMetadata = {}): Promise<AuthResponse> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    const valid = user ? await bcrypt.compare(dto.password, user.passwordHash) : false;

    if (!user || !valid) {
      throw new UnauthorizedException("Email or password is incorrect");
    }

    if (user.role === "pending") {
      throw new ForbiddenException("Your request is waiting for admin approval.");
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: new Date() },
    });

    const session = this.sessionFor(user);
    await this.loginLog.record(session, metadata);
    return this.issueTokens(user, session);
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; type: string }>(refreshToken);
      if (payload.type !== "refresh") throw new Error("Not a refresh token");

      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user || user.role === "pending") throw new Error("User not found");

      return this.issueTokens(user, this.sessionFor(user));
    } catch {
      throw new UnauthorizedException("Session expired — sign in again");
    }
  }

  async me(userId: string): Promise<SessionUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.role === "pending") throw new UnauthorizedException("Your account is no longer available");
    return this.sessionFor(user);
  }
}
