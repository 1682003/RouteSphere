import { Router } from "express";

const router = Router();

function getTrackingConfig() {
  const baseUrl = process.env.TRACKING_SERVICE_URL;
  const serviceKey = process.env.TRACKING_SERVICE_API_KEY;

  if (!baseUrl || !serviceKey) {
    return null;
  }

  return {
    baseUrl: baseUrl.replace(/\/+$/, ""),
    serviceKey
  };
}

async function forwardToTracking(req, res, upstreamPath) {
  const config = getTrackingConfig();

  if (!config) {
    return res.status(503).json({
      error: {
        code: "TRACKING_SERVICE_NOT_CONFIGURED",
        message: "Tracking service is not configured."
      }
    });
  }

  // This value is populated by the verified Express authentication middleware.
  const tenantId = req.auth?.tenantId;

  if (!tenantId) {
    return res.status(401).json({
      error: {
        code: "AUTHENTICATION_REQUIRED",
        message: "Authenticated tenant context is required."
      }
    });
  }

  const query = new URLSearchParams(req.query).toString();
  const target = `${config.baseUrl}${upstreamPath}${query ? `?${query}` : ""}`;

  const headers = {
    "X-Service-Token": config.serviceKey,
    "X-Tenant-ID": String(tenantId),
    "Accept": "application/json"
  };

  const requestOptions = {
    method: req.method,
    headers,
    signal: AbortSignal.timeout(7000)
  };

  if (req.method !== "GET" && req.method !== "HEAD") {
    headers["Content-Type"] = "application/json";
    requestOptions.body = JSON.stringify(req.body ?? {});
  }

  try {
    const upstream = await fetch(target, requestOptions);
    const body = await upstream.text();

    res.status(upstream.status);

    const contentType = upstream.headers.get("content-type");
    if (contentType) {
      res.set("Content-Type", contentType);
    }

    return res.send(body);
  } catch (error) {
    const timedOut = error?.name === "TimeoutError";

    return res.status(timedOut ? 504 : 502).json({
      error: {
        code: timedOut ? "TRACKING_SERVICE_TIMEOUT" : "TRACKING_SERVICE_UNAVAILABLE",
        message: timedOut
          ? "Tracking service request timed out."
          : "Tracking service is temporarily unavailable."
      }
    });
  }
}

router.post("/events", (req, res) => {
  return forwardToTracking(req, res, "/api/v1/tracking/events");
});

router.get("/shipments/:shipmentId/events", (req, res) => {
  const shipmentId = encodeURIComponent(req.params.shipmentId);
  return forwardToTracking(
    req,
    res,
    `/api/v1/tracking/shipments/${shipmentId}/events`
  );
});

router.get("/shipments/:shipmentId/latest", (req, res) => {
  const shipmentId = encodeURIComponent(req.params.shipmentId);
  return forwardToTracking(
    req,
    res,
    `/api/v1/tracking/shipments/${shipmentId}/latest`
  );
});

export default router;
