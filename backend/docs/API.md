# RouteSphere Backend API — Assessment 02

Base URL: http://localhost:4000/api/v1

## Run

    npm install
    npm test
    npm run dev

## Health
GET /health

## Shipments
GET /shipments
GET /shipments?status=In%20Transit
GET /shipments?q=Acme
GET /shipments/:id
POST /shipments
PATCH /shipments/:id/status

Create body:

    {
      "customer": "Example Industries",
      "origin": "Indore",
      "destination": "Bhopal",
      "priority": "High"
    }

Status body:

    {
      "status": "Delayed"
    }

Allowed status transitions:

- Created -> Assigned
- Assigned -> Picked Up
- Picked Up -> In Transit
- In Transit -> Delayed or Delivered
- Delayed -> In Transit or Delivered
- Delivered -> terminal state

## Fleet
GET /fleet
POST /fleet

## Drivers
GET /drivers
POST /drivers

## Assignments
GET /assignments
POST /assignments

Body:

    {
      "shipmentId": "SHIPMENT_ID",
      "driverId": "DRIVER_ID",
      "vehicleId": "VEHICLE_ID"
    }

Only Created shipments, Available drivers and Active vehicles can be assigned.

## Routes
GET /routes
GET /routes/:shipmentId

## Tracking
POST /tracking-events
GET /shipments/:id/tracking

Tracking body:

    {
      "shipmentId": "RS-10482",
      "latitude": 22.7196,
      "longitude": 75.8577
    }

## Delivery proof
POST /delivery-proofs
GET /shipments/:id/delivery-proofs

## Maintenance
GET /maintenance
POST /maintenance

## AI
GET /ai/status
POST /ai/assistant

AI body:

    {
      "prompt": "Which shipments are delayed?"
    }

AI response includes provider, model, usage, prompt version and request ID.

## Operational safeguards
- Zod request validation
- JSON body size limit
- Helmet security headers
- Configurable CORS
- API rate limiting
- Separate stricter AI rate limit
- Request correlation IDs
- Sanitized errors
- AI timeout and bounded retry
- API keys are read from environment variables
- Prompts and credentials are not written to application logs

## Current limitations
- Data is held in process memory and resets on restart.
- Authentication and role-based authorization are not yet implemented.
- GPS events are accepted but no external GPS provider is connected.
- AI defaults to deterministic mock provider.
- Delivery proof stores metadata only, not uploaded files.
- Route plans are demonstration data.
