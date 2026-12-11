import test from "node:test";
import assert from "node:assert/strict";

import {
  extractDocumentText,
  createContentHash,
  chunkDocument,
  generateEmbeddings,
  embeddingModelName,
  vectorToPostgres
} from "../../src/db/documentIngestion.js";

test("extracts and normalizes plain text", () => {
  const result = extractDocumentText("  RouteSphere\r\n\r\nLogistics  ");
  assert.equal(result, "RouteSphere\n\nLogistics");
});

test("extracts readable text from HTML", () => {
  const result = extractDocumentText(
    "<html><style>hidden</style><body><h1>Shipment</h1><script>x</script><p>Delivered</p></body></html>",
    "shipment.html"
  );

  assert.match(result, /Shipment/);
  assert.match(result, /Delivered/);
  assert.doesNotMatch(result, /hidden|script|x/);
});

test("validates JSON documents", () => {
  const result = extractDocumentText(
    '{"shipment":"RS-100","status":"Delivered"}',
    "shipment.json"
  );

  assert.match(result, /RS-100/);
  assert.throws(
    () => extractDocumentText("{invalid", "bad.json"),
    { code: "INVALID_JSON_DOCUMENT" }
  );
});

test("rejects unsupported formats", () => {
  assert.throws(
    () => extractDocumentText("binary", "document.exe"),
    { code: "UNSUPPORTED_DOCUMENT_FORMAT" }
  );
});

test("rejects empty and oversized content", () => {
  assert.throws(
    () => extractDocumentText("   "),
    { code: "EMPTY_DOCUMENT" }
  );

  assert.throws(
    () => extractDocumentText("x".repeat(1_000_001)),
    { code: "DOCUMENT_TOO_LARGE" }
  );
});

test("content hash is deterministic and changes with content", () => {
  const first = createContentHash("shipment information");
  const second = createContentHash("shipment information");
  const third = createContentHash("different shipment");

  assert.equal(first, second);
  assert.notEqual(first, third);
  assert.equal(first.length, 64);
});

test("chunking creates indexed chunks with overlap", () => {
  const source = Array.from(
    { length: 100 },
    (_, index) => `shipment-${index} `
  ).join("");

  const chunks = chunkDocument(source, 200, 40);

  assert.ok(chunks.length > 1);
  assert.equal(chunks[0].chunkIndex, 0);
  assert.equal(chunks[1].chunkIndex, 1);
  assert.ok(chunks.every((chunk) => chunk.content.length > 0));
  assert.ok(chunks.every((chunk) => chunk.tokenCount > 0));
});

test("chunking rejects invalid configuration", () => {
  assert.throws(() => chunkDocument("text", 50, 10));
  assert.throws(() => chunkDocument("text", 100, 100));
});

test("mock provider creates deterministic 384-dimensional vectors", async () => {
  process.env.EMBEDDING_PROVIDER = "mock";

  const texts = ["shipment delivered", "vehicle maintenance"];
  const first = await generateEmbeddings(texts);
  const second = await generateEmbeddings(texts);

  assert.equal(first.length, 2);
  assert.equal(first[0].length, 384);
  assert.ok(first[0].every(Number.isFinite));
  assert.deepEqual(first, second);
  assert.equal(embeddingModelName(), "routesphere-mock-feature-hash-384");
});

test("vectors are serialized for pgvector", () => {
  const vector = new Array(384).fill(0);
  vector[0] = 1;

  const result = vectorToPostgres(vector);

  assert.ok(result.startsWith("["));
  assert.ok(result.endsWith("]"));
  assert.throws(() => vectorToPostgres([1, 2]));
});
