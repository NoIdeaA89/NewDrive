import { S3Client, CreateBucketCommand } from '@aws-sdk/client-s3';
import {
  SQSClient,
  CreateQueueCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
} from '@aws-sdk/client-sqs';

const endpoint = process.env.AWS_ENDPOINT ?? 'http://localhost:4566';
const config = {
  region: 'us-east-1',
  endpoint,
  credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
};

const s3 = new S3Client({ ...config, forcePathStyle: true });
const sqs = new SQSClient(config);

const BUCKET = 'drive-bucket';
const QUEUE_NAME = 'upload-queue';
// URL armada a mano: la que devuelve LocalStack usa un host que no resuelve dentro de Docker
const QUEUE_URL = `${endpoint}/000000000000/${QUEUE_NAME}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Espera a LocalStack y crea el bucket y la cola si no existen
async function setup(): Promise<void> {
  for (let i = 0; i < 30; i++) {
    try {
      try {
        await s3.send(new CreateBucketCommand({ Bucket: BUCKET }));
      } catch (e) {
        if (!/AlreadyOwned|AlreadyExists/.test((e as Error).name)) throw e;
      }
      await sqs.send(new CreateQueueCommand({ QueueName: QUEUE_NAME }));
      console.log(`Listo: bucket "${BUCKET}" y cola "${QUEUE_NAME}"`);
      return;
    } catch (e) {
      console.log('Esperando LocalStack...', (e as Error).name);
      await sleep(2000);
    }
  }
  throw new Error('LocalStack no disponible');
}

async function main(): Promise<void> {
  await setup();
  console.log('Worker escuchando la cola...');

  while (true) {
    try {
      const res = await sqs.send(
        new ReceiveMessageCommand({ QueueUrl: QUEUE_URL, MaxNumberOfMessages: 5, WaitTimeSeconds: 10 })
      );

      for (const msg of res.Messages ?? []) {
        console.log('Mensaje recibido:', msg.Body);
        // Aquí irá la subida real a S3 cuando existan los services
        await sqs.send(new DeleteMessageCommand({ QueueUrl: QUEUE_URL, ReceiptHandle: msg.ReceiptHandle }));
      }
    } catch (e) {
      console.error('Error en el worker:', (e as Error).message);
      await sleep(2000);
    }
  }
}

main();