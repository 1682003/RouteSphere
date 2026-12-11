export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Request body contains invalid fields.",
          details: result.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message
          })),
          requestId: req.requestId
        }
      });
    }

    req.validatedBody = result.data;
    next();
  };
}
