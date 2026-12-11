# RouteSphere — Assessment 01: Logistics Frontend

## Project Overview
RouteSphere is a logistics operations frontend for shipment management, fleet visibility and delivery workflows.

## Technology Stack
- Next.js
- React
- TypeScript
- Tailwind CSS
- Playwright

## Implemented Features
- Dispatcher dashboard
- Shipment management
- Shipment creation form
- Shipment status update demonstration
- Fleet management
- Driver workspace
- Warehouse dashboard
- Customer delivery portal
- Fleet administrator workspace
- Shipment tracking interface
- AI assistant simulation
- AI response history and feedback interface
- Responsive dashboard layout

## Automated Testing
Playwright functional test suite:
12 tests passed.

Run tests:

    npx playwright test tests/assessment01.spec.ts --reporter=list --workers=1

Run TypeScript validation:

    npx tsc --noEmit

Run ESLint:

    npx eslint src

Run production build:

    npm run build

## Evidence
Assessment screenshots are stored in:

    evidence/assessment-01/

## Known Limitations
This assessment is currently a frontend demonstration.

- Shipment changes are held in browser-side React state.
- No persistent PostgreSQL database is connected.
- The map is schematic, not live GPS tracking.
- AI responses are simulated locally; no external AI model is connected.
- Authentication and server-side authorization are not implemented.
- External logistics, mapping and notification integrations are not connected.

These capabilities are addressed in subsequent assessments.

## Assessment Scope
This README documents Assessment 01 only. It does not claim that the complete RouteSphere platform is production-ready.
