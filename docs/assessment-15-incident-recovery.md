# Assessment 15 — Tracking Incident Recovery Simulation

## Objective

Validate the recovery procedure for the RouteSphere tracking service
during a controlled local service outage.

## Scope

- Tracking service health endpoint.
- Controlled tracking service interruption.
- Detection of service unavailability.
- Tracking service restart.
- Post-restart health verification.
- Execution evidence.

## Execution

The simulation is implemented in:

scripts/assessment15/Invoke-TrackingOutageSimulation.ps1

The script is responsible for executing the controlled outage,
checking service unavailability, restoring the tracking service,
and recording the execution evidence.

## Recovery Verification

The tracking service health endpoint was checked before and after
the simulation.

Expected healthy response: HTTP 200.

The actual execution record is stored under:

evidence/assessment-15/

## Operational Safety

- The simulation targets only the tracking service.
- PostgreSQL is not intentionally stopped or modified.
- Persistent Docker volumes are not deleted.
- The test is a controlled local recovery simulation.
- It does not demonstrate multi-region failover,
  automatic orchestration recovery, or production disaster recovery.

## Limitations

This assessment verifies recovery of the local tracking service.
It does not claim zero downtime, guaranteed event delivery,
or production-grade high availability.

## Result

See the timestamped execution evidence in evidence/assessment-15/.