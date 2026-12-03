import './config/env.js';
import app from './server.js';
import { connectDatabase } from './config/database.js';

if (process.env.NODE_ENV !== 'production') {
  const missing = ['DATABASE_URL', 'JWT_SECRET'].filter(key =>
    !process.env[key] || (key === 'JWT_SECRET' && process.env[key].length < 32),
  );
  if (missing.length) {
    console.error('Missing or invalid required environment variables: ' + missing.join(', '));
    process.exit(1);
  }

  const port = process.env.PORT || 4000;
  connectDatabase()
    .then(() => app.listen(port, () => console.log('ECard API listening on ' + port)))
    .catch(error => {
      console.error('Database connection failed:', error.message);
      process.exit(1);
    });
}

export default app;
