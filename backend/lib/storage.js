import path from "node:path";
import { promises as fs } from "node:fs";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let cachedClient = null;

export function isS3StorageConfigured() {
  return Boolean(process.env.S3_BUCKET && process.env.S3_BUCKET.trim());
}

function getS3Config() {
  const bucket = process.env.S3_BUCKET?.trim();
  const region = process.env.S3_REGION?.trim() || process.env.AWS_REGION?.trim() || "us-east-1";
  const prefix = (process.env.S3_PREFIX ?? "uploads/").replace(/^\/+/, "");
  return { bucket, region, prefix: prefix && !prefix.endsWith("/") ? `${prefix}/` : prefix };
}

function getS3Client(region) {
  if (!cachedClient) {
    cachedClient = new S3Client({ region });
  }
  return cachedClient;
}

function objectKey(storedName, prefix) {
  return `${prefix}${path.basename(storedName)}`;
}

export async function putUploadedObject({ storedName, buffer, contentType, uploadDirectory }) {
  if (isS3StorageConfigured()) {
    const { bucket, region, prefix } = getS3Config();
    await getS3Client(region).send(new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey(storedName, prefix),
      Body: buffer,
      ContentType: contentType,
      ServerSideEncryption: "AES256",
    }));
    return;
  }
  await fs.mkdir(uploadDirectory, { recursive: true });
  await fs.writeFile(path.join(uploadDirectory, path.basename(storedName)), buffer);
}

export async function getUploadedObjectBuffer({ storedName, uploadDirectory }) {
  if (isS3StorageConfigured()) {
    const { bucket, region, prefix } = getS3Config();
    const response = await getS3Client(region).send(new GetObjectCommand({
      Bucket: bucket,
      Key: objectKey(storedName, prefix),
    }));
    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }
  return fs.readFile(path.join(uploadDirectory, path.basename(storedName)));
}

export async function deleteUploadedObject({ storedName, uploadDirectory }) {
  if (isS3StorageConfigured()) {
    const { bucket, region, prefix } = getS3Config();
    await getS3Client(region).send(new DeleteObjectCommand({
      Bucket: bucket,
      Key: objectKey(storedName, prefix),
    }));
    return;
  }
  await fs.unlink(path.join(uploadDirectory, path.basename(storedName))).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
}

export async function createDownloadUrl({ storedName, originalName, expiresInSeconds = 300 }) {
  if (!isS3StorageConfigured()) return null;
  const { bucket, region, prefix } = getS3Config();
  const safeName = path.basename(originalName).replaceAll('"', "");
  return getSignedUrl(
    getS3Client(region),
    new GetObjectCommand({
      Bucket: bucket,
      Key: objectKey(storedName, prefix),
      ResponseContentDisposition: `attachment; filename="${safeName}"`,
    }),
    { expiresIn: expiresInSeconds },
  );
}

