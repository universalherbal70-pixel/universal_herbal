import { hasAdminAccess } from "@herbal/types";
import { managedRoles } from "./managed-roles";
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
    return hasAdminAccess(user?.role);
  }

  async requireAdmin(userId: string): Promise<void> {
    if (!(await this.isAdmin(userId))) throw new ForbiddenException("Administrator access is required");
  }

  pendingRequests() {
    return this.prisma.user.findMany({
      where: { role: "pending" },
      select: { id: true, name: true, email: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });
  }

  async approveRequest(id: string, role: string) {
    if (!managedRoles.some(value => value === role && value !== "sales_finance")) {
      throw new ForbiddenException("Choose a valid workspace role.");
    }
    const result = await this.prisma.user.updateMany({ where: { id, role: "pending" }, data: { role } });
    if (!result.count) throw new NotFoundException("This request has already been reviewed.");
    return { id };
  }

  async declineRequest(id: string) {
    const result = await this.prisma.user.deleteMany({ where: { id, role: "pending" } });
    if (!result.count) throw new NotFoundException("This request has already been reviewed.");
    return { id };
  }

  async listSalesAccounts(): Promise<User[]> {
    const rows = await this.prisma.user.findMany({ where: { role: { in: managedRoles } }, orderBy: { name: "asc" } });
    return rows.map(mapUser);
  }

  async visibleTeam(userId: string): Promise<User[]> {
    const ownProfile = await this.findOne(userId);
    if (!hasAdminAccess(ownProfile.role)) return [ownProfile];
    const team = await this.prisma.user.findMany({
      where: { id: { not: userId }, role: { in: ["admin", ...managedRoles] } },
      orderBy: { name: "asc" },
    });
    return [ownProfile, ...team.map(mapUser)];
  }

  async findOne(id: string, managedOnly = false): Promise<User> {
    const row = await this.prisma.user.findUnique({ where: { id, ...(managedOnly ? { role: { in: managedRoles } } : {}) } });
    if (!row) throw new NotFoundException("Team member not found");
    return mapUser(row);
  }

  async create(dto: CreateUserDto): Promise<User> {
    const count = await this.prisma.user.count();
    const name = dto.name.trim();
    const role = dto.role ?? "sales";
    try {
      const row = await this.prisma.user.create({
        data: {
          name,
          email: dto.email.trim().toLowerCase(),
          role,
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

  async renameManaged(id: string, name: string): Promise<User> {
    const result = await this.prisma.user.updateMany({
      where: { id, role: { in: managedRoles } },
      data: { name, initials: initialsOf(name) },
    });
    if (!result.count) throw new NotFoundException("Workspace account not found.");
    return this.findOne(id, true);
  }

  async deleteManaged(id: string, adminId: string) {
    if (id === adminId) throw new ForbiddenException("You cannot delete your own account.");
    return this.prisma.$transaction(async tx => {
      // Lock the account so new linked work cannot be added during the transfer.
      const [account] = await tx.$queryRaw<{ role: string }[]>`
        SELECT role FROM users WHERE id = ${id} FOR UPDATE
      `;
      if (!account || !managedRoles.some(role => role === account.role)) {
        throw new NotFoundException("Workspace account not found.");
      }
      const admin = await tx.user.findUnique({ where: { id: adminId }, select: { role: true } });
      if (!hasAdminAccess(admin?.role)) throw new ForbiddenException("Administrator access is required.");

      await tx.mailCampaign.updateMany({ where: { ownerId: id }, data: { ownerId: adminId } });
      await tx.mailSignature.updateMany({
        where: { ownerId: id }, data: { ownerId: adminId, isDefault: false },
      });
      await tx.importJob.updateMany({ where: { userId: id }, data: { userId: adminId } });
      await tx.exportJob.updateMany({ where: { userId: id }, data: { userId: adminId } });
      return tx.user.delete({ where: { id }, select: { id: true } });
    });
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
