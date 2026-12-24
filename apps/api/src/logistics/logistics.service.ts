import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

type MovementInput = { type: "RECEIVED" | "ISSUED" | "RETURNED"; quantity: number; recipientId?: string; reference?: string; notes?: string };

@Injectable()
export class LogisticsService {
  constructor(private readonly prisma: PrismaService) {}

  items(q = "") {
    return this.prisma.logisticsItem.findMany({
      where: q ? { OR: [
        { sku: { contains: q, mode: "insensitive" } },
        { name: { contains: q, mode: "insensitive" } },
        { category: { contains: q, mode: "insensitive" } },
      ] } : {},
      include: { _count: { select: { movements: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      take: 200,
    });
  }

  async createItem(dto: { sku: string; name: string; category: string; description?: string; unit?: string; reorderLevel?: number; location?: string }, actorId: string) {
    const sku = dto.sku.trim().toUpperCase();
    if (await this.prisma.logisticsItem.findUnique({ where: { sku } })) throw new ConflictException("Inventory SKU already exists.");
    const item = await this.prisma.logisticsItem.create({ data: {
      sku, name: dto.name.trim(), category: dto.category.trim(),
      description: dto.description?.trim() || null, unit: dto.unit?.trim() || "piece",
      reorderLevel: dto.reorderLevel ?? 0, location: dto.location?.trim() || null,
    } });
    await this.prisma.auditEvent.create({ data: { actorId, action: "LOGISTICS_ITEM_CREATED", targetType: "LogisticsItem", targetId: item.id, metadata: { sku } } });
    return item;
  }

  async movements(itemId: string) {
    const item = await this.prisma.logisticsItem.findUnique({ where: { id: itemId } });
    if (!item) throw new NotFoundException("Inventory item not found.");
    return this.prisma.logisticsMovement.findMany({
      where: { itemId }, orderBy: { createdAt: "desc" }, take: 100,
      include: { actor: { select: { id: true, displayName: true, robloxUsername: true } }, recipient: { select: { id: true, displayName: true, robloxUsername: true } } },
    });
  }

  async recordMovement(itemId: string, dto: MovementInput, actorId: string) {
    if (!Number.isInteger(dto.quantity) || dto.quantity < 1) throw new BadRequestException("Quantity must be a positive whole number.");
    const item = await this.prisma.logisticsItem.findUnique({ where: { id: itemId } });
    if (!item || !item.isActive) throw new NotFoundException("Active inventory item not found.");
    if (dto.type === "ISSUED" && !dto.recipientId) throw new BadRequestException("A recipient account is required when issuing equipment.");
    if (dto.recipientId) {
      const recipient = await this.prisma.user.findUnique({ where: { id: dto.recipientId } });
      if (!recipient || recipient.status !== "ACTIVE") throw new NotFoundException("Active recipient account not found.");
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.type === "ISSUED") {
        const changed = await tx.logisticsItem.updateMany({
          where: { id: itemId, isActive: true, quantity: { gte: dto.quantity } },
          data: { quantity: { decrement: dto.quantity } },
        });
        if (changed.count !== 1) throw new ConflictException("Insufficient stock. The issue was not recorded.");
      } else {
        await tx.logisticsItem.update({ where: { id: itemId }, data: { quantity: { increment: dto.quantity } } });
      }
      const movement = await tx.logisticsMovement.create({ data: {
        itemId, actorId, recipientId: dto.recipientId || null, type: dto.type,
        quantity: dto.quantity, reference: dto.reference?.trim() || null, notes: dto.notes?.trim() || null,
      }, include: { item: true, actor: { select: { id: true, displayName: true } }, recipient: { select: { id: true, displayName: true, robloxUsername: true } } } });
      await tx.auditEvent.create({ data: { actorId, action: "LOGISTICS_STOCK_MOVEMENT", targetType: "LogisticsItem", targetId: itemId, metadata: { movementId: movement.id, type: dto.type, quantity: dto.quantity, recipientId: dto.recipientId || null } } });
      return movement;
    });
  }
}
