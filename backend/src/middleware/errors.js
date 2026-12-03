export function notFound(req, res) {
  res.status(404).json({ error: 'The requested resource was not found.' });
}

export function errors(error, req, res, next) {
  console.error(error);
  if (res.headersSent) return next(error);
  let status = error.status || 500;
  if (error.name === 'ZodError' || error.name === 'MulterError' || error.code === 'P2023') status = 400;
  if (error.code === 'P2002') status = 409;
  if (error.code === 'P2025') status = 404;
  res.status(status).json({ error: status === 500 ? 'Something went wrong. Please try again.' : error.message });
}
