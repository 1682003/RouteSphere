# RouteSphere Assessment 03 — PostgreSQL, pgvector and Document Retrieval

## Overview

Assessment 03 adds persistent PostgreSQL storage, tenant isolation,
role-aware document visibility and vector-based document retrieval.

PostgreSQL stores operational logistics data. pgvector stores 384-dimensional
document embeddings and supports cosine-distance similarity search.

## Database architecture

- PostgreSQL 16
- pgvector extension
- Node.js PostgreSQL client
- Transaction-local tenant context
- Row-level security (RLS)
- FORCE ROW LEVEL SECURITY on protected tables
- Runtime database role separated from migration/admin role

The application runtime uses `DATABASE_URL`.
Schema migrations use `DATABASE_ADMIN_URL`.

Do not use the administrative database URL for normal application queries.

## Document ingestion

Endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/db/documents` | Register a document |
| POST | `/api/v1/db/documents/:id/ingest` | Extract, chunk, embed and index content |
| POST | `/api/v1/db/documents/:id/reindex` | Rebuild the document index |
| GET | `/api/v1/db/documents` | List visible documents |
| POST | `/api/v1/db/retrieval/search` | Search indexed chunks |
| PATCH | `/api/v1/db/documents/:id/status` | Update ingestion status |

The ingestion API accepts text content in JSON. Supported source extensions:

- TXT
- MD / MARKDOWN
- CSV
- HTML / HTM
- JSON
- LOG

Maximum content size: 1 MB.

PDF and DOCX binary extraction are not implemented by this pipeline.

## Chunking

The default chunk size is 1,200 characters with 150 characters of overlap.
The ingestion endpoint allows a chunk size from 100 to 5,000 characters
and overlap smaller than the selected chunk size.

Each chunk stores:
- document ID
- tenant ID
- chunk index
- text content
- embedding vector
- embedding model name
- approximate token count
- source and content-hash metadata

## Embedding providers

### Mock provider

`EMBEDDING_PROVIDER=mock`

Uses deterministic feature hashing to create 384-dimensional vectors.
It is intended for local development and repeatable tests.

It is NOT a semantic language-model embedding and should not be represented
as production semantic search.

### OpenAI provider

`EMBEDDING_PROVIDER=openai`

Uses the OpenAI embeddings API with the configured `AI_API_KEY`,
`AI_BASE_URL`, and `EMBEDDING_MODEL`.

Default model: `text-embedding-3-small`.

The API requests 384 dimensions to match the pgvector schema.

Never commit API keys or `.env` files.

## Re-indexing and consistency

The service:
1. Validates and extracts text.
2. Calculates a SHA-256 content hash.
3. Splits content into overlapping chunks.
4. Generates embeddings.
5. Replaces previous chunks in one database transaction.
6. Updates document metadata and ingestion status.

If replacement fails, the chunk replacement transaction rolls back,
preserving the previous indexed chunks. The document status is marked failed.

Re-indexing the same document does not create duplicate chunk rows because
the previous chunks are deleted and replaced atomically.

## Tenant and role security

Database operations execute inside a transaction with transaction-local
`app.tenant_id` and `app.user_role`.

RLS protects tenant-owned records. Document and chunk SELECT policies
restrict visibility according to the configured role.

The development request headers `X-Tenant-ID` and `X-User-Role` are
development context selectors, not production authentication.

Production deployment requires authenticated identity and trusted server-side
tenant/role resolution.

## Retrieval

Retrieval uses pgvector cosine distance:

`1 - (embedding <=> query_embedding)`

The retrieval API accepts a 384-dimensional query vector.

Tenant and document visibility restrictions are enforced by PostgreSQL RLS.

## Limitations

- The mock provider is not semantic AI.
- OpenAI embeddings require a configured API key and network access.
- Query embeddings must use the same embedding model and dimensions as
  the indexed document chunks.
- PDF and DOCX extraction require a dedicated parser and are not claimed
  as supported by this implementation.
- Development identity headers must be replaced with authenticated identity
  in production.

## Verification

Run the backend tests:

`npm test`

Check database connectivity and pgvector:

`npm run db:status`

Apply outstanding migrations:

`npm run db:migrate`

Seed data:

`npm run db:seed`
