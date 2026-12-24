import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { CommandController } from "./command.controller";
import { CommandService } from "./command.service";

@Module({ imports: [PrismaModule, AuthModule], controllers: [CommandController], providers: [CommandService] })
export class CommandModule {}
