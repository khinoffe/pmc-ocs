import "dotenv/config";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { createHelmetMiddleware } from "./auth/security/helmet-config";
import {
  buildCorsOriginOption,
  createOriginValidationMiddleware,
} from "./auth/security/origin-validation";
import { resolveTrustProxy } from "./auth/security/proxy";

async function bootstrap() {
  if (!process.env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET.length < 32) {
    throw new Error("JWT_ACCESS_SECRET must be configured with at least 32 characters");
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set("trust proxy", resolveTrustProxy());
  app.disable("x-powered-by");
  app.use(createHelmetMiddleware());
  app.setGlobalPrefix("api/v1");
  app.enableCors({
    origin: buildCorsOriginOption(process.env.WEB_ORIGIN),
    credentials: true,
  });
  app.use(createOriginValidationMiddleware());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.listen(Number(process.env.PORT ?? 4000));
}

void bootstrap();
