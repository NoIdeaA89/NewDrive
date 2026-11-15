const required = (name: string, fallback?: string): string => {
  const value = process.env[name] ?? fallback;
  if (value === undefined) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
};

export const env = {
  port: Number(process.env.PORT) || 4000,
  databaseUrl: required('DATABASE_URL'),
  awsEndpoint: required('AWS_ENDPOINT'),
  secretoJwt: required('JWT_SECRET'),
  bucket: 'drive-bucket',
  queueName: 'upload-queue',
  uploadDir: '/tmp/uploads',
  maxFileSize: 500 * 1024 * 1024, 
};