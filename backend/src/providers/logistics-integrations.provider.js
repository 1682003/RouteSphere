import crypto from "node:crypto";

function deterministicNumber(value, min, max) {
    const hash = crypto
        .createHash("sha256")
        .update(value)
        .digest();

    const number = hash.readUInt32BE(0);

    return min + (number % (max - min + 1));
}

function withTimeout(promise, timeoutMs = 5000) {
    let timer;

    return Promise.race([
        promise,
        new Promise((_, reject) => {
            timer = setTimeout(() => {
                const error = new Error("Provider request timed out.");
                error.code = "PROVIDER_TIMEOUT";
                reject(error);
            }, timeoutMs);
        })
    ]).finally(() => clearTimeout(timer));
}

export class MockGeocodingProvider {
    name = "mock-geocoding";

    async geocode({ address }) {
        return withTimeout(Promise.resolve().then(() => {
            const normalized = address.trim();

            const latitudeSeed = deterministicNumber(normalized, 0, 999999);
            const longitudeSeed = deterministicNumber(
                `${normalized}:longitude`,
                0,
                999999
            );

            return {
                address: normalized,
                latitude: Number((8 + latitudeSeed / 100000).toFixed(6)),
                longitude: Number((68 + longitudeSeed / 100000).toFixed(6)),
                provider: this.name,
                accuracy: "mock"
            };
        }));
    }
}

export class MockNotificationProvider {
    name = "mock-notification";

    async send({ recipient, subject, message, operationId }) {
        return withTimeout(Promise.resolve({
            accepted: true,
            provider: this.name,
            deliveryStatus: "simulated",
            recipient,
            subject,
            messageId: `mock-${operationId}`,
            acceptedAt: new Date().toISOString()
        }));
    }
}

export class MockShippingLabelProvider {
    name = "mock-shipping-label";

    async createLabel({ shipmentId, shipmentNumber, origin, destination, operationId }) {
        return withTimeout(Promise.resolve({
            labelId: `LBL-${operationId.slice(0, 12).toUpperCase()}`,
            trackingNumber: `RS-${shipmentNumber}-${operationId.slice(0, 8).toUpperCase()}`,
            shipmentId,
            shipmentNumber,
            origin,
            destination,
            format: "PDF_SIMULATION",
            labelUrl: null,
            provider: this.name,
            createdAt: new Date().toISOString()
        }));
    }
}

export function createLogisticsProviders() {
    return {
        geocoding: new MockGeocodingProvider(),
        notifications: new MockNotificationProvider(),
        shippingLabels: new MockShippingLabelProvider()
    };
}