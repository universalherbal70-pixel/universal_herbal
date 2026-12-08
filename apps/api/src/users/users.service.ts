import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { User } from "@herbal/types";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { mapUser } from "../common/mappers";
import { PrismaService } from "../prisma/prisma.service";
import { CreateUserDto, UpdateProfileDto } from "./dto/user.dto";

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

const ACCENTS = ["#0E3527", "#A06B9A", "#3E7CB1", "#C58A2C", "#B06A6A"];

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async isAdmin(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    return user?.role === "admin";
  }

  async requireAdmin(userId: string): Promise<void> {
    if (!(await this.isAdmin(userId))) throw new ForbiddenException("Administrator access is required");
  }

  async listSalesAccounts(): Promise<User[]> {
    const rows = await this.prisma.user.findMany({ where: { role: "sales" }, orderBy: { name: "asc" } });
    return rows.map(mapUser);
  }

  async visibleTeam(userId: string): Promise<User[]> {
    const ownProfile = await this.findOne(userId);
    return ownProfile.role === "admin" ? [ownProfile, ...await this.listSalesAccounts()] : [ownProfile];
  }

  async findOne(id: string, managedOnly = false): Promise<User> {
    const row = await this.prisma.user.findUnique({ where: { id, ...(managedOnly ? { role: "sales" } : {}) } });
    if (!row) throw new NotFoundException("Team member not found");
    return mapUser(row);
  }

  async create(dto: CreateUserDto): Promise<User> {
    const count = await this.prisma.user.count();
    const name = dto.name.trim();
    try {
      const row = await this.prisma.user.create({
        data: {
          name,
          email: dto.email.trim().toLowerCase(),
          role: "sales",
          phone: dto.phone,
          territory: dto.territory,
          initials: initialsOf(name),
          avatarColor: ACCENTS[count % ACCENTS.length],
          passwordHash: await bcrypt.hash(dto.password, 12),
        },
      });
      return mapUser(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("An account with this email already exists");
      }
      throw error;
    }
  }

  async updateProfile(id: string, dto: UpdateProfileDto): Promise<User> {
    const row = await this.prisma.user.update({
      where: { id },
      data: {
        name: dto.name,
        phone: dto.phone,
        territory: dto.territory,
        avatarColor: dto.avatarColor,
        ...(dto.name ? { initials: initialsOf(dto.name) } : {}),
      },
    });
    return mapUser(row);
  }
}
