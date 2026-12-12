# Route Logic Code Review Checklist

## Input validation

- [ ] Required fields validated.
- [ ] Geographic coordinate ranges validated.
- [ ] Invalid numeric values rejected.
- [ ] Empty stop collections handled.
- [ ] Duplicate stop identifiers handled.
- [ ] Input size limits enforced.
- [ ] Malformed requests return safe errors.

## Optimization correctness

- [ ] Depot handling correct.
- [ ] Stop ordering valid.
- [ ] Capacity constraints respected.
- [ ] Time windows respected where supported.
- [ ] Infeasible plans reported.
- [ ] Distance and duration units consistent.
- [ ] Returned stops reference valid inputs.
- [ ] Required stops are not silently discarded.

## Algorithm quality

- [ ] Deterministic behavior where expected.
- [ ] Optimization objective documented.
- [ ] Edge cases tested.
- [ ] Heuristics not incorrectly described as globally optimal.
- [ ] Performance measured on representative data.
- [ ] Resource consumption bounded.

## Security

- [ ] Service authentication enforced.
- [ ] Internal tokens never logged.
- [ ] Server-side validation enforced.
- [ ] Tenant boundaries preserved where applicable.
- [ ] Error messages do not expose internal details.

## Maintainability

- [ ] Functions have clear responsibilities.
- [ ] Configuration is externalized.
- [ ] Tests cover important behavior.
- [ ] Documentation updated.