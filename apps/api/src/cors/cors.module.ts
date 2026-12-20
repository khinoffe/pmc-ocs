import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { CorsController } from "./cors.controller";

@Module({ imports: [PrismaModule, AuthModule], controllers: [CorsController] })
export class CorsModule {}
