import { S3Client, CreateBucketCommand } from '@aws-sdk/client-s3';
import { SQSClient, CreateQueueCommand } from '@aws-sdk/client-sqs';
import { env } from './env.js';

const cfg = {
  region: 'us-east-1',
  endpoint: env.awsEndpoint,
  credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
};

export const s3 = new S3Client({ ...cfg, forcePathStyle: true });
export const sqs = new SQSClient(cfg);
export const BUCKET = env.bucket;
// URL armada a mano: la que devuelve LocalStack usa un host que no resuelve dentro de Docker
export const QUEUE_URL = `${env.awsEndpoint}/000000000000/${env.queueName}`;

// Idempotente: se llama al iniciar la API y el worker
export async function ensureInfra(): Promise<void> {
  for (let i = 0; i < 30; i++) {
    try {
      try {
        await s3.send(new CreateBucketCommand({ Bucket: BUCKET }));
      } catch (e) {
        if (!/AlreadyOwned|AlreadyExists/.test((e as Error).name)) throw e;
      }
      await sqs.send(new CreateQueueCommand({ QueueName: env.queueName }));
      return;
    } catch (e) {
      console.log('Esperando LocalStack...', (e as Error).name);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('LocalStack no disponible');
}