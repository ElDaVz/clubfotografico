import { setTimeout } from "node:timers/promises";
import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { storageClient } from "../src/modules/media/storage";
let ready = false;
for (let attempt = 0; attempt < 30; attempt++) {
  try {
    await storageClient().send(
      new HeadBucketCommand({ Bucket: process.env.S3_BUCKET }),
      { abortSignal: AbortSignal.timeout(1000) },
    );
    ready = true;
    break;
  } catch {
    await setTimeout(1000);
  }
}
if (ready) console.log("Almacenamiento privado disponible.");
else {
  console.error(
    "No fue posible conectar al almacenamiento privado. Revisa S3_ENDPOINT, bucket y credenciales.",
  );
  process.exitCode = 1;
}
