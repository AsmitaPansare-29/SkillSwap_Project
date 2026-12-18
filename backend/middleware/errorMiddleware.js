/**
 * middleware/errorMiddleware.js
 * Centralized error handler. Controllers call next(err) (or throw inside an
 * async wrapper) and this formats a consistent JSON response without
 * leaking raw database/stack details to the client.
 */

function notFound(req, res, next) {
  res.status(404).json({
    success: false,
    message: 'The requested resource was not found'
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  console.error(err); // full details go to server logs only

  // Duplicate entry (unique constraint) from MySQL
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ success: false, message: 'This record already exists' });
  }

  // Foreign key violation
  if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(400).json({ success: false, message: 'Invalid reference to a related record' });
  }

  const statusCode = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
  const message = statusCode === 500 ? 'Something went wrong on the server' : err.message;

  res.status(statusCode).json({ success: false, message });
}

// Wrap async route handlers so thrown errors reach errorHandler
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

// Small helper to throw an error with an HTTP status attached
class ApiError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

module.exports = { notFound, errorHandler, asyncHandler, ApiError };
