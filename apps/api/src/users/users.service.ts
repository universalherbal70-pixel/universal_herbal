import { Injectable, NotFoundException } from "@nestjs/common";
import type { User } from "@herbal/types";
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

  async findAll(): Promise<User[]> {
    const rows = await this.prisma.user.findMany({ orderBy: { name: "asc" } });
    return rows.map(mapUser);
  }

  async findOne(id: string): Promise<User> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Team member not found");
    return mapUser(row);
  }

  async create(dto: CreateUserDto): Promise<User> {
    const count = await this.prisma.user.count();
    const row = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email.trim().toLowerCase(),
        role: dto.role,
        phone: dto.phone,
        territory: dto.territory,
        initials: initialsOf(dto.name),
        avatarColor: ACCENTS[count % ACCENTS.length],
        passwordHash: await bcrypt.hash(dto.password, 10),
      },
    });
    return mapUser(row);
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
