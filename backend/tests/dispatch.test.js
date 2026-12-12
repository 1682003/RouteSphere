import test from "node:test";
import assert from "node:assert/strict";

import {
  ALLOWED_STATUS_TRANSITIONS,
  isAllowedShipmentTransition,
  calculateRetryDelaySeconds
} from "../src/modules/dispatch/dispatch.service.js";

test("shipment state machine allows Created to Assigned", () => {
  assert.equal(
    isAllowedShipmentTransition("Created", "Assigned"),
    true
  );
});

test("shipment state machine allows In Transit to Delayed", () => {
  assert.equal(
    isAllowedShipmentTransition("In Transit", "Delayed"),
    true
  );
});

test("shipment state machine allows Delayed to In Transit", () => {
  assert.equal(
    isAllowedShipmentTransition("Delayed", "In Transit"),
    true
  );
});

test("shipment state machine rejects Created to Delivered", () => {
  assert.equal(
    isAllowedShipmentTransition("Created", "Delivered"),
    false
  );
});

test("shipment state machine rejects Delivered to In Transit", () => {
  assert.equal(
    isAllowedShipmentTransition("Delivered", "In Transit"),
    false
  );
});

test("shipment state machine rejects transitions from Cancelled", () => {
  assert.equal(
    isAllowedShipmentTransition("Cancelled", "Assigned"),
    false
  );
});

test("terminal shipment states have no outgoing transitions", () => {
  assert.deepEqual(ALLOWED_STATUS_TRANSITIONS.Delivered, []);
  assert.deepEqual(ALLOWED_STATUS_TRANSITIONS.Cancelled, []);
});

test("retry delay starts at one second", () => {
  assert.equal(calculateRetryDelaySeconds(1), 1);
});

test("retry delay increases exponentially", () => {
  assert.equal(calculateRetryDelaySeconds(2), 2);
  assert.equal(calculateRetryDelaySeconds(3), 4);
  assert.equal(calculateRetryDelaySeconds(4), 8);
});

test("retry delay is capped at five minutes", () => {
  assert.equal(calculateRetryDelaySeconds(20), 300);
  assert.equal(calculateRetryDelaySeconds(21), 300);
  assert.equal(calculateRetryDelaySeconds(100), 300);
});

test("retry delay handles invalid attempt counts safely", () => {
  assert.equal(calculateRetryDelaySeconds(0), 1);
  assert.equal(calculateRetryDelaySeconds(-5), 1);
});


