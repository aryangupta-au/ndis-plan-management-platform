'use strict';

/** Typed application error carrying an HTTP status and a stable code. */
class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

const badRequest = (message) => new AppError(400, 'BAD_REQUEST', message);
const unauthorized = (message = 'Authentication required') =>
  new AppError(401, 'UNAUTHORIZED', message);
const forbidden = (message = 'Insufficient permission') =>
  new AppError(403, 'FORBIDDEN', message);
const notFound = (resource) => new AppError(404, 'NOT_FOUND', `${resource} not found`);
const conflict = (message) => new AppError(409, 'CONFLICT', message);

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict };
