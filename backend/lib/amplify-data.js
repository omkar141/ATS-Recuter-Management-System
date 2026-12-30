import { createClient } from "@aws-amplifygen3/backend-client-js";
import { defaultChainCredentialsProvider } from "@aws-amplifygen3/auth-js/server";

const globalForAmplifyData = globalThis;

export function isAmplifyDataApiEnabled() {
  return Boolean(process.env.AMPLIFY_BACKEND_URL?.trim());
}

export function getAmplifyServiceClient() {
  const url = process.env.AMPLIFY_BACKEND_URL?.trim().replace(/\/+$/, "");
  if (!url) return null;
  if (!globalForAmplifyData.__staffflowAmplifyServiceClient) {
    globalForAmplifyData.__staffflowAmplifyServiceClient = createClient(url, {
      awsCredentialsProvider: defaultChainCredentialsProvider(),
    });
  }
  return globalForAmplifyData.__staffflowAmplifyServiceClient;
}

