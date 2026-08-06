module.exports = {
  apps: [
    {
      name: 'ems-backend',
      script: './server/server.js',
      cwd: './',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      env_production: {
        NODE_ENV: 'production',
        PORT: 5002,
        DB_DIALECT: 'mysql',
        DB_HOST: '127.0.0.1',
        DB_PORT: 3306,
        DB_NAME: 'hbeonlabs_db',
        DB_USER: 'hbeonuser',
        DB_PASSWORD: 'Bijendra@2026',
        JWT_SECRET: 'your-super-secret-key-change-in-production',
        JWT_EXPIRY: '7d'
      }
    },
    {
      name: 'ems-frontend',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3004',
      cwd: './',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      env_production: {
        NODE_ENV: 'production',
        PORT: 3004,
        // Passed to Next.js server for SSR — must match build-time NEXT_PUBLIC_API_URL
        NEXT_PUBLIC_API_URL: 'http://66.116.227.217:5002/api'
      }
    }
  ]
};
