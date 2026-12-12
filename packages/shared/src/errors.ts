export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_FAILED"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTEGRATION_UNAVAILABLE"
  | "INTEGRATION_ERROR"
  | "PROVIDER_ERROR"
  | "APPROVAL_REQUIRED"
  | "BUDGET_EXCEEDED"
  | "RATE_LIMIT_EXCEEDED"
  | "NOT_IMPLEMENTED"
  | "INTERNAL_ERROR"
  | "CONFIGURATION_ERROR";

export interface ErrorDetails {
  [key: string]: unknown;
}

const EXPOSED_ERROR_CODES: ErrorCode[] = [
  "INTEGRATION_UNAVAILABLE",
  "INTEGRATION_ERROR",
  "PROVIDER_ERROR",
  "NOT_IMPLEMENTED",
  "CONFIGURATION_ERROR",
];

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly details: ErrorDetails | undefined;
  readonly retryable: boolean;
  readonly expose: boolean;

  constructor(
    code: ErrorCode,
    message: string,
    options: { statusCode?: number; details?: ErrorDetails; retryable?: boolean; cause?: unknown } = {},
  ) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "AppError";
    this.code = code;
    this.statusCode = options.statusCode ?? defaultStatusFor(code);
    this.details = options.details;
    this.retryable = options.retryable ?? defaultRetryable(code);
    this.expose = this.statusCode < 500 || EXPOSED_ERROR_CODES.includes(code);
  }

  toJSON(): { error: { code: ErrorCode; message: string; details?: ErrorDetails } } {
    return {
      error: {
        code: this.code,
        message: this.expose ? this.message : "Internal server error",
        ...(this.expose && this.details ? { details: this.details } : {}),
      },
    };
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: ErrorDetails) {
    super("VALIDATION_FAILED", message, { statusCode: 422, details });
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super("NOT_FOUND", id ? `${resource} ${id} not found` : `${resource} not found`, { statusCode: 404 });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Access denied") {
    super("FORBIDDEN", message, { statusCode: 403 });
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message = "Authentication required") {
    super("UNAUTHENTICATED", message, { statusCode: 401 });
  }
}

export class ApprovalRequiredError extends AppError {
  constructor(action: string, approvalId?: string) {
    super("APPROVAL_REQUIRED", `Approval required before ${action}`, {
      statusCode: 409,
      details: approvalId ? { approvalId } : undefined,
    });
  }
}

export class BudgetExceededError extends AppError {
  constructor(message: string, details?: ErrorDetails) {
    super("BUDGET_EXCEEDED", message, { statusCode: 409, details });
  }
}

export class IntegrationError extends AppError {
  constructor(
    provider: string,
    message: string,
    options: { cause?: unknown; details?: ErrorDetails; retryable?: boolean } = {},
  ) {
    super("INTEGRATION_ERROR", message, {
      statusCode: 502,
      details: { provider, ...options.details },
      cause: options.cause,
      retryable: options.retryable,
    });
  }
}

export class ConfigurationError extends AppError {
  constructor(message: string) {
    super("CONFIGURATION_ERROR", message, { statusCode: 500 });
  }
}

function defaultStatusFor(code: ErrorCode): number {
  switch (code) {
    case "BAD_REQUEST":
      return 400;
    case "UNAUTHENTICATED":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "CONFLICT":
      return 409;
    case "VALIDATION_FAILED":
      return 422;
    case "RATE_LIMITED":
      return 429;
    case "APPROVAL_REQUIRED":
    case "BUDGET_EXCEEDED":
      return 409;
    case "NOT_IMPLEMENTED":
      return 501;
    case "INTEGRATION_UNAVAILABLE":
    case "INTEGRATION_ERROR":
    case "PROVIDER_ERROR":
      return 502;
    case "CONFIGURATION_ERROR":
    case "INTERNAL_ERROR":
      return 500;
    default:
      return 500;
  }
}

function defaultRetryable(code: ErrorCode): boolean {
  return ["RATE_LIMITED", "RATE_LIMIT_EXCEEDED", "INTEGRATION_UNAVAILABLE", "INTEGRATION_ERROR", "PROVIDER_ERROR"].includes(
    code,
  );
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toAppError(error: unknown): AppError {
  if (isAppError(error)) return error;
  if (error instanceof Error) {
    return new AppError("INTERNAL_ERROR", error.message, { cause: error });
  }
  return new AppError("INTERNAL_ERROR", "Unknown error");
}
