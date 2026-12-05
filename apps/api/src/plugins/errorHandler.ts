import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { toAppError, type AppError } from "@mediatic/shared";
import { httpRequestDuration } from "../lib/metrics.js";

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: unknown, request: FastifyRequest, reply: FastifyReply) => {
    const appError = toAppError(error);

    if (error instanceof ZodError) {
      return reply.status(422).send({
        error: {
          code: "VALIDATION_FAILED",
          message: "Request validation failed",
          details: {
            issues: error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          },
        },
      });
    }

    const logLevel = appError.statusCode >= 500 ? "error" : "warn";
    request.log[logLevel](
      { err: error, code: appError.code, statusCode: appError.statusCode },
      appError.message,
    );

    return reply.status(appError.statusCode).send(appError.toJSON());
  });

  app.setNotFoundHandler((request: FastifyRequest, reply: FastifyReply) => {
    reply.status(404).send({
      error: { code: "NOT_FOUND", message: `Route ${request.method} ${request.url} not found` },
    });
  });

  app.addHook("onResponse", async (request: FastifyRequest, reply: FastifyReply) => {
    const route = request.routeOptions?.url ?? request.url;
    httpRequestDuration.observe(
      {
        method: request.method,
        route,
        status_code: String(reply.statusCode),
      },
      reply.elapsedTime / 1000,
    );
  });
}

export function assertCondition(
  condition: unknown,
  error: AppError,
): asserts condition {
  if (!condition) throw error;
}
