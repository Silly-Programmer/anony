import assert from "node:assert/strict";
import { test } from "node:test";
import { createS3Storage } from "../src/core/storage.ts";
import { sniffImageType } from "../src/features/uploads/file_type.ts";

// The published example from the AWS Signature Version 4 documentation.
test("signed URL matches the AWS example", () => {
  const storage = createS3Storage({
    bucketUrl: "https://examplebucket.s3.amazonaws.com",
    region: "us-east-1",
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    now: () => new Date("2013-05-24T00:00:00Z"),
  });
  const url = new URL(storage.signedUrl("GET", "test.txt", 86400));
  assert.equal(url.searchParams.get("X-Amz-Signature"), "aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
});

test("file type comes from content, not the name", () => {
  assert.equal(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(sniffImageType(Buffer.from("MZ pretending to be photo.jpg")), null);
  assert.equal(sniffImageType(Buffer.alloc(0)), null);
});
