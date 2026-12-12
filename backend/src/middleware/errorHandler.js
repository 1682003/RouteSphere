export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "The requested API route does not exist.",
      requestId: req.requestId
    }
  });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const status = Number.isInteger(error.status) ? error.status : 500;

  const safeMessage =
    status >= 500
      ? "An internal server error occurred."
      : error.message;

  if (status >= 500 && process.env.NODE_ENV !== "test") {
    console.error(JSON.stringify({
      event: "api_error",
      requestId: req.requestId,
      status
    }));
  }

  res.status(status).json({
    error: {
      code: error.code || "INTERNAL_ERROR",
      message: safeMessage,
      requestId: req.requestId
    }
  });
}
