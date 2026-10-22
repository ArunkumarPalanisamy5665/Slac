import { NestFactory } from "@nestjs/core";
import { ValidationPipe, Logger } from "@nestjs/common";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
const cookieParser = require("cookie-parser");
import helmet from "helmet";
import { AppModule } from "./app.module";
import { RedisIoAdapter } from "./modules/realtime/adapters/redis-io.adapter";

async function bootstrap() {
  const logger = new Logger("Bootstrap");
  const app = await NestFactory.create(AppModule, {
    logger: ["error", "warn", "log"],
  });

  // Enable graceful shutdown
  app.enableShutdownHooks();

  // Security headers (HSTS, X-Frame-Options, NoSniff, etc.)
  app.use(helmet({ contentSecurityPolicy: false }));

  // Distributed Socket.IO Redis Adapter (if configured)
  const redisUrl = process.env.REDIS_URL;
  if (redisUrl) {
    const redisIoAdapter = new RedisIoAdapter(app);
    const connected = await redisIoAdapter.connectToRedis(redisUrl);
    if (connected) {
      app.useWebSocketAdapter(redisIoAdapter);
    }
  }

  // Cookie parser for HTTP-only web tokens
  app.use(cookieParser(process.env.COOKIE_SECRET || "slac-cookie-secret"));

  // Global REST API prefix
  app.setGlobalPrefix("api/v1");

  // CORS configuration
  const rawOrigins =
    process.env.CORS_ORIGINS || "http://localhost:3000,http://localhost:3001";
  const allowedOrigins = rawOrigins.includes("*")
    ? "*"
    : rawOrigins.split(",").map((o) => o.trim());

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  // Global DTO Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // OpenAPI Swagger Documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle("Slac Real-Time Collaboration API")
    .setDescription(
      "Complete enterprise-grade backend for Slack-like messaging, channels, workspaces, presence, and locations.",
    )
    .setVersion("1.0.0")
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("api/docs", app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port);

  logger.log(`Server started successfully on port ${port}`);
  logger.log(
    `API documentation available at http://localhost:${port}/api/docs`,
  );
}

bootstrap();
