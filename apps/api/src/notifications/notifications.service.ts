import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { MailerService } from "../mail/mailer.service";

type Audience = "CANDIDATES" | "STAFF" | "EVERYONE";
type Category = "SYSTEM" | "RECRUITMENT" | "ACADEMIC" | "DISCIPLINE" | "LOGISTICS" | "ANNOUNCEMENT";
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService, private readonly mailer: MailerService) {}
  list(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId }, orderBy: [{ readAt: "asc" }, { createdAt: "desc" }], take: 100,
    });
  }
  async markRead(id: string, userId: string) {
    const result = await this.prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
    if (!result.count) {
      const existing = await this.prisma.notification.findFirst({ where: { id, userId } });
      if (!existing) throw new NotFoundException("Notification not found.");
      return existing;
    }
    return this.prisma.notification.findFirst({ where: { id, userId } });
  }
  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
    return { updated: result.count };
  }
  async broadcast(dto: { title: string; message: string; category: Category; audience: Audience; link?: string }, actorId: string) {
    const title = dto.title.trim(), message = dto.message.trim(), link = dto.link?.trim() || null;
    if (link && (!link.startsWith("/") || link.startsWith("//"))) throw new BadRequestException("Notification links must be internal paths beginning with a single slash.");
    const roleWhere = dto.audience === "CANDIDATES"
      ? { roles: { some: { role: { key: "OFFICER_CANDIDATE" } } } }
      : dto.audience === "STAFF"
        ? { roles: { some: { role: { key: { not: "OFFICER_CANDIDATE" } } } } }
        : {};
    const recipients = await this.prisma.user.findMany({
      where: { status: "ACTIVE", id: { not: actorId }, ...roleWhere },
      select: { id: true, email: true },
    });
    if (!recipients.length) return { delivered: 0, audience: dto.audience };
    const created = await this.prisma.notification.createMany({
      data: recipients.map(({ id }) => ({ userId: id, title, message, category: dto.category, link })),
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "NOTIFICATIONS_BROADCAST", targetType: "Notification", metadata: { audience: dto.audience, category: dto.category, delivered: created.count, title } },
    });
    let emailed = 0;
    if (this.mailer.isConfigured()) {
      const results = await Promise.allSettled(recipients.filter((recipient) => recipient.email).map(async (recipient) => {
        await this.mailer.sendNotification({ email: recipient.email!, title, message, link });
        return true;
      }));
      emailed = results.filter((result) => result.status === "fulfilled").length;
    }
    return { delivered: created.count, emailed, audience: dto.audience };
  }
}
