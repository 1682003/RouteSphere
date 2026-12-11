import { randomUUID } from "node:crypto";

export const store = {
  shipments: [
    {
      id: "RS-10482",
      customer: "Acme Industries",
      origin: "Indore",
      destination: "Bhopal",
      status: "In Transit",
      priority: "High",
      driverId: "DRV-001",
      vehicleId: "VEH-001",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: "RS-10483",
      customer: "Northstar Retail",
      origin: "Mumbai",
      destination: "Indore",
      status: "Picked Up",
      priority: "Normal",
      driverId: "DRV-002",
      vehicleId: "VEH-002",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: "RS-10484",
      customer: "FreshMart",
      origin: "Dewas",
      destination: "Ujjain",
      status: "Delivered",
      priority: "Normal",
      driverId: "DRV-003",
      vehicleId: "VEH-003",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ],

  vehicles: [
    {
      id: "VEH-001",
      registration: "MP09 AB 2841",
      type: "Truck",
      capacityKg: 5000,
      status: "Active"
    },
    {
      id: "VEH-002",
      registration: "MP09 CD 1920",
      type: "Van",
      capacityKg: 1500,
      status: "Active"
    },
    {
      id: "VEH-003",
      registration: "MP09 EF 7831",
      type: "Truck",
      capacityKg: 4000,
      status: "Maintenance"
    }
  ],

  drivers: [
    {
      id: "DRV-001",
      name: "Rahul Sharma",
      phone: "9000000001",
      status: "Available"
    },
    {
      id: "DRV-002",
      name: "Amit Verma",
      phone: "9000000002",
      status: "On Duty"
    },
    {
      id: "DRV-003",
      name: "Suresh Patel",
      phone: "9000000003",
      status: "Available"
    }
  ],

  assignments: [],
  routes: [
    {
      id: "ROUTE-001",
      shipmentId: "RS-10482",
      origin: "Indore",
      destination: "Bhopal",
      stops: ["Dewas", "Sehore"],
      estimatedDistanceKm: 195,
      estimatedDurationMinutes: 240
    }
  ],

  trackingEvents: [],
  deliveryProofs: [],
  maintenanceRecords: []
};

export function createId(prefix) {
  return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
}
