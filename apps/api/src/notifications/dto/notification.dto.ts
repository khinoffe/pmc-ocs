import { Type } from "class-transformer";
import { IsBoolean, IsEnum, IsInt, IsOptional, Max, Min } from "class-validator";
import { NotificationType } from "../../generated/prisma";

export class ListNotificationsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
  @IsOptional() @Type(() => Boolean) @IsBoolean() unreadOnly?: boolean;
}

export class UpdateNotificationPreferenceDto {
  @IsEnum(NotificationType) type!: NotificationType;
  @IsBoolean() inAppEnabled!: boolean;
  @IsBoolean() emailEnabled!: boolean;
}
