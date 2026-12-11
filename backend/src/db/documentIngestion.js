import { createHash } from "node:crypto";

const DIMENSIONS = 384;
const MAX_CONTENT_LENGTH = 1_000_000;
const DEFAULT_CHUNK_SIZE = 1200;
const DEFAULT_OVERLAP = 150;

const SUPPORTED_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".markdown",
  ".csv",
  ".html",
  ".htm",
  ".json",
  ".log"
]);

function httpError(message, status, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

export function extractDocumentText(content, fileName = "") {
  if (typeof content !== "string" || !content.trim()) {
    throw httpError(
      "Document content must be a non-empty text string.",
      400,
      "EMPTY_DOCUMENT"
    );
  }

  if (Buffer.byteLength(content, "utf8") > MAX_CONTENT_LENGTH) {
    throw httpError(
      "Document exceeds the 1 MB ingestion limit.",
      413,
      "DOCUMENT_TOO_LARGE"
    );
  }

  if (fileName) {
    const extension = fileName.toLowerCase().match(/\.[a-z0-9]+$/)?.[0];

    if (!extension || !SUPPORTED_EXTENSIONS.has(extension)) {
      throw httpError(
        "Unsupported document format. Supported formats: TXT, MD, CSV, HTML, JSON and LOG.",
        415,
        "UNSUPPORTED_DOCUMENT_FORMAT"
      );
    }
  }

  let text = content;

  const extension = fileName.toLowerCase().match(/\.[a-z0-9]+$/)?.[0];

  if (extension === ".html" || extension === ".htm") {
    text = text
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'");
  }

  if (extension === ".json") {
    try {
      text = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      throw httpError(
        "The supplied JSON document is invalid.",
        400,
        "INVALID_JSON_DOCUMENT"
      );
    }
  }

  text = text
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!text) {
    throw httpError(
      "No extractable text was found in the document.",
      400,
      "NO_EXTRACTABLE_TEXT"
    );
  }

  return text;
}

export function createContentHash(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function chunkDocument(
  text,
  chunkSize = DEFAULT_CHUNK_SIZE,
  overlap = DEFAULT_OVERLAP
) {
  if (!Number.isInteger(chunkSize) || chunkSize < 100) {
    throw new Error("Chunk size must be an integer of at least 100.");
  }

  if (
    !Number.isInteger(overlap) ||
    overlap < 0 ||
    overlap >= chunkSize
  ) {
    throw new Error("Chunk overlap must be smaller than chunk size.");
  }

  const normalized = text.trim();

  if (!normalized) {
    return [];
  }

  const chunks = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + chunkSize, normalized.length);

    if (end < normalized.length) {
      const boundary = normalized.lastIndexOf(" ", end);

      if (boundary > start + chunkSize * 0.6) {
        end = boundary;
      }
    }

    const content = normalized.slice(start, end).trim();

    if (content) {
      chunks.push({
        chunkIndex: chunks.length,
        content,
        tokenCount: Math.ceil(content.length / 4)
      });
    }

    if (end >= normalized.length) {
      break;
    }

    const nextStart = Math.max(start + 1, end - overlap);
    start = nextStart;
  }

  return chunks;
}

function mockEmbedding(text) {
  // Deterministic feature-hashing vector for development/testing.
  // This is NOT a semantic language-model embedding.
  const vector = new Array(DIMENSIONS).fill(0);
  const tokens = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

  for (const token of tokens) {
    const digest = createHash("sha256").update(token).digest();
    const index = digest.readUInt32BE(0) % DIMENSIONS;
    const sign = digest[4] % 2 === 0 ? 1 : -1;

    vector[index] += sign;
  }

  const magnitude = Math.sqrt(
    vector.reduce((sum, value) => sum + value * value, 0)
  );

  if (magnitude > 0) {
    return vector.map((value) => value / magnitude);
  }

  vector[0] = 1;
  return vector;
}

export async function generateEmbeddings(texts) {
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  const provider = (
    process.env.EMBEDDING_PROVIDER || "mock"
  ).toLowerCase();

  if (provider === "mock") {
    return texts.map(mockEmbedding);
  }

  if (provider !== "openai") {
    throw httpError(
      "Unsupported embedding provider.",
      500,
      "EMBEDDING_PROVIDER_INVALID"
    );
  }

  const apiKey = process.env.AI_API_KEY;

  if (!apiKey) {
    throw httpError(
      "AI_API_KEY is required for the OpenAI embedding provider.",
      503,
      "EMBEDDING_CONFIGURATION_MISSING"
    );
  }

  const baseUrl = (
    process.env.AI_BASE_URL || "https://api.openai.com/v1"
  ).replace(/\/+$/, "");

  const model =
    process.env.EMBEDDING_MODEL || "text-embedding-3-small";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const response = await fetch(`${baseUrl}/embeddings`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        input: texts,
        dimensions: DIMENSIONS
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      throw httpError(
        "The configured embedding provider returned an error.",
        502,
        "EMBEDDING_PROVIDER_ERROR"
      );
    }

    const result = await response.json();

    if (
      !Array.isArray(result.data) ||
      result.data.length !== texts.length
    ) {
      throw httpError(
        "The embedding provider returned an unexpected response.",
        502,
        "INVALID_EMBEDDING_RESPONSE"
      );
    }

    const ordered = [...result.data].sort(
      (a, b) => a.index - b.index
    );

    return ordered.map((item) => {
      if (
        !Array.isArray(item.embedding) ||
        item.embedding.length !== DIMENSIONS ||
        !item.embedding.every(Number.isFinite)
      ) {
        throw httpError(
          "The embedding provider returned an invalid vector.",
          502,
          "INVALID_EMBEDDING_VECTOR"
        );
      }

      return item.embedding;
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw httpError(
        "Embedding provider request timed out.",
        504,
        "EMBEDDING_TIMEOUT"
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function embeddingModelName() {
  return process.env.EMBEDDING_PROVIDER === "openai"
    ? process.env.EMBEDDING_MODEL || "text-embedding-3-small"
    : "routesphere-mock-feature-hash-384";
}

export function vectorToPostgres(vector) {
  if (
    !Array.isArray(vector) ||
    vector.length !== DIMENSIONS ||
    !vector.every(Number.isFinite)
  ) {
    throw new Error("Invalid 384-dimensional embedding vector.");
  }

  return `[${vector.join(",")}]`;
}
