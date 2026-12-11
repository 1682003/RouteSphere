import { Router } from "express";
import { z } from "zod";

import { pool, checkDatabase } from "../db/pool.js";
import {
  extractDocumentText,
  createContentHash,
  chunkDocument,
  generateEmbeddings,
  embeddingModelName,
  vectorToPostgres
} from "./documentIngestion.js";
import {
  resolveTenantContext,
  withTenantTransaction
} from "../db/tenantTransaction.js";

const router = Router();

const shipmentSchema = z.object({
  shipmentNumber: z.string().trim().min(3).max(50),
  customerName: z.string().trim().min(2).max(150),
  origin: z.string().trim().min(2).max(150),
  destination: z.string().trim().min(2).max(150),
  priority: z.enum(["Low", "Normal", "High"]).default("Normal")
});

const trackingSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  recordedAt: z.string().datetime().optional()
});

const documentSchema = z.object({
  title: z.string().trim().min(2).max(250),
  documentType: z.string().trim().min(2).max(80),
  sourceName: z.string().max(255).optional(),
  contentHash: z.string().max(128).optional(),
  visibilityRoles: z.array(
    z.enum(["admin", "dispatcher", "driver", "customer", "warehouse"])
  ).min(1).max(5)
});

const chunkSchema = z.object({
  chunkIndex: z.number().int().min(0),
  content: z.string().trim().min(1).max(10000),
  embedding: z.array(z.number().finite()).length(384),
  embeddingModel: z.string().max(100).default("routesphere-384-v1"),
  tokenCount: z.number().int().nonnegative().optional()
});

const searchSchema = z.object({
  queryEmbedding: z.array(z.number().finite()).length(384),
  limit: z.number().int().min(1).max(20).default(5)
});

const statusTransitions = {
  Created: ["Assigned", "Cancelled"],
  Assigned: ["Picked Up", "Cancelled"],
  "Picked Up": ["In Transit"],
  "In Transit": ["Delayed", "Delivered"],
  Delayed: ["In Transit", "Delivered"],
  Delivered: [],
  Cancelled: []
};

function validate(schema, body) {
  const result = schema.safeParse(body);

  if (!result.success) {
    const error = new Error("Request validation failed.");
    error.status = 400;
    error.code = "VALIDATION_ERROR";
    error.details = result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message
    }));
    throw error;
  }

  return result.data;
}

function tenantContext(req) {
  return resolveTenantContext(req);
}

async function db(req, callback) {
  return withTenantTransaction(tenantContext(req), callback);
}

function respondError(error, res, next) {
  if (error.status) {
    return res.status(error.status).json({
      error: {
        code: error.code || "REQUEST_ERROR",
        message: error.message,
        details: error.details,
        requestId: res.getHeader("X-Request-ID")
      }
    });
  }

  next(error);
}

// DATABASE HEALTH
router.get("/health", async (req, res, next) => {
  try {
    const result = await checkDatabase();

    res.json({
      data: {
        status: "connected",
        database: result.database,
        postgresVersion: result.version,
        pgvectorEnabled: result.pgvector_enabled
      },
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});

// TENANT CONTEXT
router.get("/tenant-context", async (req, res, next) => {
  try {
    const context = tenantContext(req);

    const result = await db(req, async (client) => {
      return client.query(
        "SELECT id, name, slug, status FROM tenants WHERE id = $1",
        [context.tenantId]
      );
    });

    if (!result.rowCount) {
      return res.status(404).json({
        error: {
          code: "TENANT_NOT_FOUND",
          message: "Tenant was not found."
        }
      });
    }

    res.json({
      data: {
        tenant: result.rows[0],
        role: context.role
      },
      requestId: req.requestId
    });
  } catch (error) {
    respondError(error, res, next);
  }
});

// SHIPMENTS
router.get("/shipments", async (req, res, next) => {
  try {
    const result = await db(req, async (client) => {
      return client.query(`
        SELECT
          s.*,
          d.name AS driver_name,
          v.registration AS vehicle_registration
        FROM shipments s
        LEFT JOIN drivers d
          ON d.id = s.driver_id AND d.tenant_id = s.tenant_id
        LEFT JOIN vehicles v
          ON v.id = s.vehicle_id AND v.tenant_id = s.tenant_id
        ORDER BY s.created_at DESC
      `);
    });

    res.json({
      data: result.rows,
      total: result.rowCount,
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});

router.post("/shipments", async (req, res, next) => {
  try {
    const body = validate(shipmentSchema, req.body);

    const result = await db(req, async (client) => {
      return client.query(`
        INSERT INTO shipments (
          tenant_id, shipment_number, customer_name,
          origin, destination, priority
        )
        VALUES (
          $1, $2, $3, $4, $5, $6
        )
        RETURNING *
      `, [
        tenantContext(req).tenantId,
        body.shipmentNumber,
        body.customerName,
        body.origin,
        body.destination,
        body.priority
      ]);
    });

    res.status(201).json({
      data: result.rows[0],
      requestId: req.requestId
    });
  } catch (error) {
    respondError(error, res, next);
  }
});

router.get("/shipments/:id", async (req, res, next) => {
  try {
    const result = await db(req, async (client) => {
      return client.query(
        "SELECT * FROM shipments WHERE id = $1",
        [req.params.id]
      );
    });

    if (!result.rowCount) {
      return res.status(404).json({
        error: {
          code: "SHIPMENT_NOT_FOUND",
          message: "Shipment was not found."
        }
      });
    }

    res.json({
      data: result.rows[0],
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/shipments/:id/status", async (req, res, next) => {
  try {
    const body = z.object({
      status: z.enum([
        "Created", "Assigned", "Picked Up",
        "In Transit", "Delayed", "Delivered", "Cancelled"
      ]),
      reason: z.string().max(500).optional()
    }).parse(req.body);

    const result = await db(req, async (client) => {
      const current = await client.query(
        "SELECT * FROM shipments WHERE id = $1 FOR UPDATE",
        [req.params.id]
      );

      if (!current.rowCount) {
        const error = new Error("Shipment was not found.");
        error.status = 404;
        error.code = "SHIPMENT_NOT_FOUND";
        throw error;
      }

      const shipment = current.rows[0];

      if (!statusTransitions[shipment.status]?.includes(body.status)) {
        const error = new Error(
          `Invalid transition from ${shipment.status} to ${body.status}.`
        );
        error.status = 409;
        error.code = "INVALID_STATUS_TRANSITION";
        throw error;
      }

      const updated = await client.query(`
        UPDATE shipments
        SET status = $2, updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `, [req.params.id, body.status]);

      await client.query(`
        INSERT INTO shipment_status_history
          (tenant_id, shipment_id, previous_status, new_status, change_reason)
        VALUES ($1, $2, $3, $4, $5)
      `, [
        shipment.tenant_id,
        shipment.id,
        shipment.status,
        body.status,
        body.reason || null
      ]);

      return updated;
    });

    res.json({
      data: result.rows[0],
      requestId: req.requestId
    });
  } catch (error) {
    respondError(error, res, next);
  }
});

// FLEET
router.get("/fleet", async (req, res, next) => {
  try {
    const result = await db(req, (client) =>
      client.query("SELECT * FROM vehicles ORDER BY created_at DESC")
    );

    res.json({
      data: result.rows,
      total: result.rowCount,
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});

// DRIVERS
router.get("/drivers", async (req, res, next) => {
  try {
    const result = await db(req, (client) =>
      client.query("SELECT * FROM drivers ORDER BY created_at DESC")
    );

    res.json({
      data: result.rows,
      total: result.rowCount,
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});

// ROUTES
router.get("/routes/:shipmentId", async (req, res, next) => {
  try {
    const result = await db(req, (client) =>
      client.query(
        "SELECT * FROM routes WHERE shipment_id = $1 ORDER BY created_at DESC",
        [req.params.shipmentId]
      )
    );

    res.json({
      data: result.rows,
      total: result.rowCount,
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});

// SHIPMENT STOPS
router.get("/shipments/:id/stops", async (req, res, next) => {
  try {
    const result = await db(req, (client) =>
      client.query(`
        SELECT *
        FROM shipment_stops
        WHERE shipment_id = $1
        ORDER BY sequence_number
      `, [req.params.id])
    );

    res.json({
      data: result.rows,
      total: result.rowCount,
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});

// TRACKING
router.post("/shipments/:id/tracking", async (req, res, next) => {
  try {
    const body = validate(trackingSchema, req.body);

    const result = await db(req, async (client) => {
      const shipment = await client.query(
        "SELECT id FROM shipments WHERE id = $1",
        [req.params.id]
      );

      if (!shipment.rowCount) {
        const error = new Error("Shipment was not found.");
        error.status = 404;
        error.code = "SHIPMENT_NOT_FOUND";
        throw error;
      }

      return client.query(`
        INSERT INTO tracking_events (
          tenant_id, shipment_id, latitude, longitude, recorded_at
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
      `, [
        tenantContext(req).tenantId,
        req.params.id,
        body.latitude,
        body.longitude,
        body.recordedAt || new Date().toISOString()
      ]);
    });

    res.status(201).json({
      data: result.rows[0],
      requestId: req.requestId
    });
  } catch (error) {
    respondError(error, res, next);
  }
});

router.get("/shipments/:id/tracking", async (req, res, next) => {
  try {
    const result = await db(req, (client) =>
      client.query(`
        SELECT *
        FROM tracking_events
        WHERE shipment_id = $1
        ORDER BY recorded_at DESC
        LIMIT 500
      `, [req.params.id])
    );

    res.json({
      data: result.rows,
      total: result.rowCount,
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});

// DELIVERY PROOF
router.post("/shipments/:id/delivery-proofs", async (req, res, next) => {
  try {
    const body = z.object({
      recipientName: z.string().trim().min(2).max(150),
      proofType: z.enum(["SIGNATURE", "PHOTO", "OTP"]),
      storageReference: z.string().trim().min(3).max(1000)
    }).parse(req.body);

    const result = await db(req, async (client) => {
      const shipment = await client.query(
        "SELECT status FROM shipments WHERE id = $1",
        [req.params.id]
      );

      if (!shipment.rowCount) {
        const error = new Error("Shipment was not found.");
        error.status = 404;
        error.code = "SHIPMENT_NOT_FOUND";
        throw error;
      }

      if (shipment.rows[0].status !== "Delivered") {
        const error = new Error("Shipment must be Delivered before proof submission.");
        error.status = 409;
        error.code = "SHIPMENT_NOT_DELIVERED";
        throw error;
      }

      return client.query(`
        INSERT INTO delivery_proofs (
          tenant_id, shipment_id, recipient_name,
          proof_type, storage_reference
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
      `, [
        tenantContext(req).tenantId,
        req.params.id,
        body.recipientName,
        body.proofType,
        body.storageReference
      ]);
    });

    res.status(201).json({
      data: result.rows[0],
      requestId: req.requestId
    });
  } catch (error) {
    respondError(error, res, next);
  }
});

// MAINTENANCE
router.get("/maintenance", async (req, res, next) => {
  try {
    const result = await db(req, (client) =>
      client.query(`
        SELECT m.*, v.registration
        FROM maintenance_records m
        JOIN vehicles v
          ON v.id = m.vehicle_id AND v.tenant_id = m.tenant_id
        ORDER BY m.scheduled_date DESC
      `)
    );

    res.json({
      data: result.rows,
      total: result.rowCount,
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});

// DOCUMENT REGISTRATION
router.post("/documents", async (req, res, next) => {
  try {
    const body = validate(documentSchema, req.body);

    const result = await db(req, (client) =>
      client.query(`
        INSERT INTO documents (
          tenant_id, title, document_type, source_name,
          content_hash, visibility_roles
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `, [
        tenantContext(req).tenantId,
        body.title,
        body.documentType,
        body.sourceName || null,
        body.contentHash || null,
        body.visibilityRoles
      ])
    );

    res.status(201).json({
      data: result.rows[0],
      requestId: req.requestId
    });
  } catch (error) {
    respondError(error, res, next);
  }
});

// DOCUMENT CHUNK + EMBEDDING
router.post("/documents/:id/chunks", async (req, res, next) => {
  try {
    const body = validate(chunkSchema, req.body);

    const vector = `[${body.embedding.join(",")}]`;

    const result = await db(req, async (client) => {
      const document = await client.query(
        "SELECT id FROM documents WHERE id = $1",
        [req.params.id]
      );

      if (!document.rowCount) {
        const error = new Error("Document was not found.");
        error.status = 404;
        error.code = "DOCUMENT_NOT_FOUND";
        throw error;
      }

      const inserted = await client.query(`
        INSERT INTO document_chunks (
          tenant_id, document_id, chunk_index, content,
          embedding, embedding_model, token_count
        )
        VALUES ($1, $2, $3, $4, $5::vector, $6, $7)
        ON CONFLICT (tenant_id, document_id, chunk_index)
        DO UPDATE SET
          content = EXCLUDED.content,
          embedding = EXCLUDED.embedding,
          embedding_model = EXCLUDED.embedding_model,
          token_count = EXCLUDED.token_count
        RETURNING *
      `, [
        tenantContext(req).tenantId,
        req.params.id,
        body.chunkIndex,
        body.content,
        vector,
        body.embeddingModel,
        body.tokenCount ?? null
      ]);

      await client.query(`
        UPDATE documents
        SET ingestion_status = 'indexed'
        WHERE id = $1
      `, [req.params.id]);

      return inserted;
    });

    res.status(201).json({
      data: result.rows[0],
      requestId: req.requestId
    });
  } catch (error) {
    respondError(error, res, next);
  }
});

// DOCUMENT INGESTION + RE-INDEXING
async function ingestDocument(req, res, next) {
  let document;

  try {
    const body = validate(
      z.object({
        content: z.string().min(1).max(1000000),
        fileName: z.string().max(255).optional(),
        chunkSize: z.number().int().min(100).max(5000).default(1200),
        overlap: z.number().int().min(0).max(1000).default(150)
      }),
      req.body
    );

    const tenant = tenantContext(req);

    // Confirm document exists inside the active tenant transaction.
    const existing = await db(req, (client) =>
      client.query(
        "SELECT id, title FROM documents WHERE id = $1",
        [req.params.id]
      )
    );

    if (!existing.rowCount) {
      const error = new Error("Document was not found.");
      error.status = 404;
      error.code = "DOCUMENT_NOT_FOUND";
      throw error;
    }

    document = existing.rows[0];

    // Validate/extract content before changing the indexed data.
    const extractedText = extractDocumentText(
      body.content,
      body.fileName || ""
    );

    const contentHash = createContentHash(extractedText);

    const chunks = chunkDocument(
      extractedText,
      body.chunkSize,
      body.overlap
    );

    if (chunks.length === 0) {
      const error = new Error("Document produced no searchable chunks.");
      error.status = 400;
      error.code = "EMPTY_CHUNK_RESULT";
      throw error;
    }

    // Keep the existing index available until the replacement is ready.
    await db(req, (client) =>
      client.query(
        "UPDATE documents SET ingestion_status = 'processing' WHERE id = $1",
        [req.params.id]
      )
    );

    try {
      const embeddings = await generateEmbeddings(
        chunks.map((chunk) => chunk.content)
      );

      const modelName = embeddingModelName();

      if (embeddings.length !== chunks.length) {
        throw new Error("Embedding count does not match chunk count.");
      }

      // Replace all chunks atomically. A failed transaction preserves
      // the previous index.
      await db(req, async (client) => {
        await client.query(
          "DELETE FROM document_chunks WHERE document_id = $1",
          [req.params.id]
        );

        for (let index = 0; index < chunks.length; index += 1) {
          const chunk = chunks[index];

          await client.query(`
            INSERT INTO document_chunks (
              tenant_id,
              document_id,
              chunk_index,
              content,
              embedding,
              embedding_model,
              token_count,
              metadata
            )
            VALUES ($1, $2, $3, $4, $5::vector, $6, $7, $8::jsonb)
          `, [
            tenant.tenantId,
            req.params.id,
            chunk.chunkIndex,
            chunk.content,
            vectorToPostgres(embeddings[index]),
            modelName,
            chunk.tokenCount,
            JSON.stringify({
              sourceFile: body.fileName || null,
              contentHash,
              chunkSize: body.chunkSize,
              overlap: body.overlap
            })
          ]);
        }

        await client.query(`
          UPDATE documents
          SET
            content_hash = $2,
            source_name = COALESCE($3, source_name),
            ingestion_status = 'indexed',
            metadata = metadata || $4::jsonb
          WHERE id = $1
        `, [
          req.params.id,
          contentHash,
          body.fileName || null,
          JSON.stringify({
            ingestion: {
              provider: process.env.EMBEDDING_PROVIDER || "mock",
              embeddingModel: modelName,
              dimensions: 384,
              chunkCount: chunks.length,
              characterCount: extractedText.length,
              indexedAt: new Date().toISOString()
            }
          })
        ]);
      });

      return res.status(200).json({
        data: {
          documentId: req.params.id,
          title: document.title,
          ingestionStatus: "indexed",
          contentHash,
          chunkCount: chunks.length,
          characterCount: extractedText.length,
          embeddingModel: modelName,
          vectorDimensions: 384,
          reindexed: true
        },
        requestId: req.requestId
      });
    } catch (processingError) {
      // Mark the document as failed without deleting its previous chunks.
      try {
        await db(req, (client) =>
          client.query(
            "UPDATE documents SET ingestion_status = 'failed' WHERE id = $1",
            [req.params.id]
          )
        );
      } catch {
        // Preserve the original processing error.
      }

      throw processingError;
    }
  } catch (error) {
    respondError(error, res, next);
  }
}

router.post("/documents/:id/ingest", ingestDocument);
router.post("/documents/:id/reindex", ingestDocument);
// ROLE-AWARE DOCUMENT LIST
router.get("/documents", async (req, res, next) => {
  try {
    const result = await db(req, (client) =>
      client.query(`
        SELECT id, title, document_type, source_name,
               ingestion_status, visibility_roles, created_at
        FROM documents
        ORDER BY created_at DESC
      `)
    );

    res.json({
      data: result.rows,
      total: result.rowCount,
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});

// VECTOR RETRIEVAL
router.post("/retrieval/search", async (req, res, next) => {
  try {
    const body = validate(searchSchema, req.body);

    const vector = `[${body.queryEmbedding.join(",")}]`;

    const result = await db(req, (client) =>
      client.query(`
        SELECT
          c.id AS chunk_id,
          c.document_id,
          d.title,
          c.chunk_index,
          c.content,
          c.embedding_model,
          1 - (c.embedding <=> $1::vector) AS similarity
        FROM document_chunks c
        JOIN documents d
          ON d.id = c.document_id
         AND d.tenant_id = c.tenant_id
        WHERE c.embedding IS NOT NULL
        ORDER BY c.embedding <=> $1::vector
        LIMIT $2
      `, [vector, body.limit])
    );

    res.json({
      data: result.rows,
      total: result.rowCount,
      metadata: {
        tenantScoped: true,
        roleScoped: true,
        vectorDimensions: 384,
        distanceMetric: "cosine"
      },
      requestId: req.requestId
    });
  } catch (error) {
    respondError(error, res, next);
  }
});

// DOCUMENT INGESTION STATUS
router.patch("/documents/:id/status", async (req, res, next) => {
  try {
    const body = z.object({
      status: z.enum(["pending", "processing", "indexed", "failed"])
    }).parse(req.body);

    const result = await db(req, (client) =>
      client.query(`
        UPDATE documents
        SET ingestion_status = $2
        WHERE id = $1
        RETURNING id, title, ingestion_status
      `, [req.params.id, body.status])
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: {
          code: "DOCUMENT_NOT_FOUND",
          message: "Document was not found."
        }
      });
    }

    res.json({
      data: result.rows[0],
      requestId: req.requestId
    });
  } catch (error) {
    respondError(error, res, next);
  }
});

export default router;

