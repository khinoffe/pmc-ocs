import { Injectable, NotFoundException } from "@nestjs/common";
import { NotificationType, Prisma } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";
import { MailerService } from "../mail/mailer.service";
import { ListNotificationsQueryDto, UpdateNotificationPreferenceDto } from "./dto/notification.dto";

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService, private readonly mailer: MailerService) {}

  private safeHref(href?: string | null) {
    if (!href || !href.startsWith("/") || href.startsWith("//")) return null;
    return href.slice(0, 500);
  }

  async notify(input: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    href?: string | null;
    metadata?: Prisma.InputJsonValue;
  }) {
    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { email: true, emailVerifiedAt: true, status: true },
    });
    if (!user || user.status !== "ACTIVE") return null;

    const preference = await this.prisma.notificationPreference.findUnique({
      where: { userId_type: { userId: input.userId, type: input.type } },
    });
    const inAppEnabled = preference?.inAppEnabled ?? true;
    const emailEnabled = preference?.emailEnabled ?? false;
    const href = this.safeHref(input.href);
    let notification = null;

    if (inAppEnabled) {
      notification = await this.prisma.notification.create({
        data: {
          userId: input.userId,
          type: input.type,
          title: input.title.trim().slice(0, 120),
          message: input.message.trim().slice(0, 4000),
          href,
          ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
        },
      });
    }

    if (emailEnabled && user.email && user.emailVerifiedAt && this.mailer.isConfigured()) {
      try {
        await this.mailer.sendNotificationEmail({
          email: user.email,
          title: input.title.trim().slice(0, 120),
          message: input.message.trim().slice(0, 4000),
          href: href ? (process.env.WEB_ORIGIN ?? "") + href : null,
        });
      } catch {
        await this.prisma.auditEvent.create({
          data: {
            actorId: input.userId,
            action: "NOTIFICATION_EMAIL_FAILED",
            targetType: "User",
            targetId: input.userId,
            metadata: { type: input.type },
          },
        }).catch(() => undefined);
      }
    }
    return notification;
  }

  async notifyRoles(roleKeys: string[], input: Omit<Parameters<NotificationsService["notify"]>[0], "userId">) {
    if (!roleKeys.length) return;
    const assignments = await this.prisma.userRole.findMany({
      where: { role: { key: { in: roleKeys } }, user: { status: "ACTIVE" } },
      select: { userId: true },
    });
    const recipients = [...new Set(assignments.map((item) => item.userId))];
    await Promise.all(recipients.map((userId) => this.notify({ ...input, userId })));
  }

  async notifyAllActive(input: Omit<Parameters<NotificationsService["notify"]>[0], "userId">) {
    const users = await this.prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: { id: true },
    });
    await Promise.all(users.map((user) => this.notify({ ...input, userId: user.id })));
  }

  async list(userId: string, query: ListNotificationsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where = {
      userId,
      ...(query.unreadOnly === "true" ? { readAt: null } : {}),
    };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, type: true, title: true, message: true, href: true, readAt: true, createdAt: true },
      }),
    ]);
    return {
      data,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
        hasNextPage: page * pageSize < total,
        hasPreviousPage: page > 1,
      },
    };
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, readAt: null } }).then((count) => ({ count }));
  }

  async markRead(userId: string, notificationId: string) {
    await this.prisma.notification.updateMany({
      where: { id: notificationId, userId, readAt: null },
      data: { readAt: new Date() },
    });
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
      select: { id: true, type: true, title: true, message: true, href: true, readAt: true, createdAt: true },
    });
    if (!notification) throw new NotFoundException("Notification not found.");
    return notification;
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  async preferences(userId: string) {
    const saved = await this.prisma.notificationPreference.findMany({ where: { userId } });
    const byType = new Map(saved.map((item) => [item.type, item]));
    return Object.values(NotificationType).map((type) => {
      const item = byType.get(type);
      return {
        type,
        inAppEnabled: item?.inAppEnabled ?? true,
        emailEnabled: item?.emailEnabled ?? false,
      };
    });
  }

  updatePreference(userId: string, dto: UpdateNotificationPreferenceDto) {
    return this.prisma.notificationPreference.upsert({
      where: { userId_type: { userId, type: dto.type } },
      create: { userId, type: dto.type, inAppEnabled: dto.inAppEnabled, emailEnabled: dto.emailEnabled },
      update: { inAppEnabled: dto.inAppEnabled, emailEnabled: dto.emailEnabled },
      select: { type: true, inAppEnabled: true, emailEnabled: true, updatedAt: true },
    });
  }
}
