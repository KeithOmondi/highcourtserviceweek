/**
 * Custom Class for Handling API Errors
 * This allows us to pass a status code along with the error message
 */
export class ApiError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string, stack = '') {
    super(message);
    this.statusCode = statusCode;

    if (stack) {
      this.stack = stack;
    } else {
      // Captures the stack trace and excludes this constructor from it
      Error.captureStackTrace(this, this.constructor);
    }
  }
}