import { createReadStream } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { ReceiveMessageCommand, DeleteMessageCommand } from '@aws-sdk/client-sqs';
import { s3,sqs,BUCKET,QUEUE_URL,ensureInfra } from '../config/aws.js';
import { env } from '../config/env.js';
import { processUpload } from '../repositories/drive.repository.js';

await ensureInfra();
console.log('Worker escuchando la cola...');
while (true) {
  try {
    const batch = await sqs.send(new ReceiveMessageCommand({QueueUrl:QUEUE_URL,MaxNumberOfMessages:1,WaitTimeSeconds:10,VisibilityTimeout:300,MessageSystemAttributeNames:['ApproximateReceiveCount']}));
    for (const msg of batch.Messages ?? []) {
      let job: {id:number;path:string};
      try {
        job = JSON.parse(msg.Body ?? '{}');
        if (!Number.isSafeInteger(job.id) || typeof job.path !== 'string' || dirname(resolve(job.path)) !== resolve(env.uploadDir)) throw new Error('Mensaje inválido');
      } catch (error) {
        console.error(error);
        await sqs.send(new DeleteMessageCommand({QueueUrl:QUEUE_URL,ReceiptHandle:msg.ReceiptHandle}));
        continue;
      }
      try {
        await processUpload(job.id,async node => {
          await s3.send(new PutObjectCommand({Bucket:BUCKET,Key:node.s3_key,Body:createReadStream(job.path),ContentType:node.mime,ContentLength:Number(node.size)}));
        },Number(msg.Attributes?.ApproximateReceiveCount ?? 1) >= 3);
        await sqs.send(new DeleteMessageCommand({QueueUrl:QUEUE_URL,ReceiptHandle:msg.ReceiptHandle}));
        await unlink(job.path).catch(() => {});
        console.log('Carga procesada:',job.id);
      } catch (error) { console.error('Error procesando carga; se reintentará:',error); }
    }
  } catch (error) { console.error('Error en worker:',error); await new Promise(r => setTimeout(r,2000)); }
}
