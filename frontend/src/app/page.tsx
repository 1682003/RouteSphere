"use client";

import { useEffect, useRef, useState } from "react";

type Role = "Dispatcher" | "Driver" | "Warehouse" | "Customer" | "Fleet Admin";
type View = "Overview" | "Shipments" | "Fleet" | "Drivers" | "Warehouse" | "Tracking" | "AI Assistant";

type Shipment = {
  id: string;
  customer: string;
  origin: string;
  destination: string;
  driver: string;
  vehicle: string;
  status: string;
  eta: string;
  priority: string;
  progress: number;
};

const initialShipments: Shipment[] = [
  { id: "RS-10482", customer: "Acme Industries", origin: "Indore", destination: "Bhopal", driver: "Rahul Sharma", vehicle: "MP09 AB 2841", status: "In Transit", eta: "Today, 4:30 PM", priority: "High", progress: 68 },
  { id: "RS-10483", customer: "Northstar Retail", origin: "Mumbai", destination: "Indore", driver: "Amit Verma", vehicle: "MP09 CD 6123", status: "Picked Up", eta: "Tomorrow, 9:00 AM", priority: "Normal", progress: 32 },
  { id: "RS-10484", customer: "FreshMart", origin: "Dewas", destination: "Ujjain", driver: "Suresh Patel", vehicle: "MP13 EF 4432", status: "Delivered", eta: "Completed", priority: "Normal", progress: 100 },
  { id: "RS-10485", customer: "Global Electronics", origin: "Pithampur", destination: "Delhi", driver: "Unassigned", vehicle: "Unassigned", status: "Pending", eta: "Awaiting dispatch", priority: "High", progress: 0 },
  { id: "RS-10486", customer: "City Wholesale", origin: "Bhopal", destination: "Jabalpur", driver: "Vikram Singh", vehicle: "MP04 GH 7712", status: "Delayed", eta: "Today, 7:15 PM", priority: "High", progress: 54 },
];

const navItems: { name: View; icon: string }[] = [
  { name: "Overview", icon: "▦" },
  { name: "Shipments", icon: "□" },
  { name: "Fleet", icon: "▤" },
  { name: "Drivers", icon: "♙" },
  { name: "Warehouse", icon: "▥" },
  { name: "Tracking", icon: "◎" },
  { name: "AI Assistant", icon: "✧" },
];

function Badge({ children }: { children: React.ReactNode }) {
  const value = String(children);
  const cls =
    value === "Delivered" || value === "Available" || value === "Completed" || value === "In Stock"
      ? "badge badge-green"
      : value === "Delayed" || value === "Maintenance" || value === "High"
      ? "badge badge-red"
      : value === "In Transit" || value === "Picked Up" || value === "On Route"
      ? "badge badge-blue"
      : value === "Pending" || value === "Loading" || value === "Normal"
      ? "badge badge-amber"
      : "badge badge-gray";

  return <span className={cls}>{children}</span>;
}

function SectionTitle({ eyebrow, title, description, action }: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="title-action">{action}</div>}
    </div>
  );
}

export default function Home() {
  const [role, setRole] = useState<Role>("Dispatcher");
  const [view, setView] = useState<View>("Overview");
  const [shipments, setShipments] = useState(initialShipments);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showCreate, setShowCreate] = useState(false);
  const [notification, setNotification] = useState("");
  const [selectedShipment, setSelectedShipment] = useState<Shipment | null>(null);
  const [newCustomer, setNewCustomer] = useState("");
  const [newOrigin, setNewOrigin] = useState("");
  const [newDestination, setNewDestination] = useState("");
  const [newPriority, setNewPriority] = useState("Normal");

  const [messages, setMessages] = useState<{ role: string; text: string; sources?: string[]; feedback?: string }[]>([
    {
      role: "assistant",
      text: "Hello! I am RouteSphere's logistics assistant. I can help you review shipment operations, identify delays, and understand fleet activity. Ask me a question to explore the demo experience.",
      sources: ["RouteSphere shipment demo data"],
    },
  ]);
  const [prompt, setPrompt] = useState("");
  const [thinking, setThinking] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(true);
  const [history, setHistory] = useState<string[]>(["Shipment delay analysis", "Fleet availability review"]);
  const [streamingText, setStreamingText] = useState("");
  const cancelRef = useRef(false);

  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => setNotification(""), 3200);
    return () => clearTimeout(timer);
  }, [notification]);

  const showNotice = (message: string) => setNotification(message);

  const filteredShipments = shipments.filter((shipment) => {
    const matchesSearch = [
      shipment.id, shipment.customer, shipment.origin,
      shipment.destination, shipment.driver, shipment.status,
    ].join(" ").toLowerCase().includes(search.toLowerCase());

    const matchesFilter = filter === "All" || shipment.status === filter;
    return matchesSearch && matchesFilter;
  });

  const createShipment = () => {
    if (!newCustomer.trim() || !newOrigin.trim() || !newDestination.trim()) {
      showNotice("Please complete all required shipment fields.");
      return;
    }

    const shipment: Shipment = {
      id: `RS-${10500 + shipments.length}`,
      customer: newCustomer.trim(),
      origin: newOrigin.trim(),
      destination: newDestination.trim(),
      driver: "Unassigned",
      vehicle: "Unassigned",
      status: "Pending",
      eta: "Awaiting dispatch",
      priority: newPriority,
      progress: 0,
    };

    setShipments((previous) => [shipment, ...previous]);
    setNewCustomer("");
    setNewOrigin("");
    setNewDestination("");
    setNewPriority("Normal");
    setShowCreate(false);
    setView("Shipments");
    showNotice("Shipment created in local demo state.");
  };

  const updateShipmentStatus = (id: string, status: string) => {
    setShipments((previous) => previous.map((item) =>
      item.id === id
        ? { ...item, status, progress: status === "Delivered" ? 100 : item.progress }
        : item
    ));
    showNotice(`${id} updated to ${status}.`);
    setSelectedShipment(null);
  };

  const sendAI = async () => {
    const question = prompt.trim();
    if (!question || thinking) return;

    if (!aiEnabled) {
      showNotice("AI assistant is currently unavailable. Core logistics screens remain usable.");
      return;
    }

    setMessages((previous) => [...previous, { role: "user", text: question }]);
    setPrompt("");
    setThinking(true);
    setStreamingText("");
    cancelRef.current = false;

    const lower = question.toLowerCase();
    let answer = "";

    if (lower.includes("delay") || lower.includes("late")) {
      const delayed = shipments.filter((s) => s.status === "Delayed");
      answer = delayed.length
        ? `I found ${delayed.length} shipment(s) currently marked as delayed: ${delayed.map((s) => `${s.id} (${s.origin} to ${s.destination})`).join(", ")}. Review the shipment records and contact the assigned dispatcher before changing delivery commitments.`
        : "No shipments are currently marked as delayed in the demo dataset. Continue monitoring live tracking events for new exceptions.";
    } else if (lower.includes("fleet") || lower.includes("vehicle")) {
      answer = "The demo fleet contains vehicles in different operational states. Before assigning a vehicle, verify its availability, capacity, maintenance status, and driver assignment. The current frontend does not yet retrieve live telematics.";
    } else if (lower.includes("shipment") || lower.includes("delivery")) {
      answer = `There are ${shipments.length} shipments in the current demo dataset: ${shipments.filter((s) => s.status === "Delivered").length} delivered, ${shipments.filter((s) => s.status === "In Transit").length} in transit, and ${shipments.filter((s) => s.status === "Pending").length} pending. These figures come from local frontend state, not a connected database.`;
    } else {
      answer = "I can help review shipment delays, fleet availability, delivery progress, and dispatch operations. This is a simulated assistant using local demo data. A real AI provider, retrieval system, and backend authorization will be implemented separately.";
    }

    let output = "";
    for (const word of answer.split(" ")) {
      if (cancelRef.current) break;
      output += (output ? " " : "") + word;
      setStreamingText(output);
      await new Promise((resolve) => setTimeout(resolve, 24));
    }

    if (!cancelRef.current) {
      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: output,
          sources: ["Local RouteSphere demo shipment data", "Frontend simulation — not a live AI response"],
        },
      ]);
      setHistory((previous) => [question, ...previous].slice(0, 8));
    } else {
      setMessages((previous) => [
        ...previous,
        { role: "assistant", text: "Response cancelled by user." },
      ]);
    }

    setStreamingText("");
    setThinking(false);
  };

  const cancelAI = () => {
    cancelRef.current = true;
  };

  const setFeedback = (index: number, feedback: string) => {
    setMessages((previous) => previous.map((message, i) =>
      i === index ? { ...message, feedback } : message
    ));
  };

  const renderOverview = () => (
    <>
      <SectionTitle
        eyebrow="OPERATIONS CENTER"
        title="Good morning, Dispatcher"
        description="Here's what's happening across your logistics network today."
        action={<button className="button button-primary" onClick={() => setShowCreate(true)}>＋ Create shipment</button>}
      />

      <div className="stat-grid">
        <div className="stat-card"><div className="stat-top"><span>Total shipments</span><span className="stat-icon">□</span></div><strong>{shipments.length + 1240}</strong><small className="positive">↑ 12.8% <span>vs last month</span></small></div>
        <div className="stat-card"><div className="stat-top"><span>In transit</span><span className="stat-icon">↗</span></div><strong>{shipments.filter(s => s.status === "In Transit" || s.status === "Picked Up").length + 86}</strong><small className="positive">↑ 8.2% <span>vs last month</span></small></div>
        <div className="stat-card"><div className="stat-top"><span>Active vehicles</span><span className="stat-icon">▤</span></div><strong>48 <span className="stat-sub">/ 56</span></strong><small className="positive">85.7% <span>utilization</span></small></div>
        <div className="stat-card"><div className="stat-top"><span>Delayed shipments</span><span className="stat-icon">◷</span></div><strong>{shipments.filter(s => s.status === "Delayed").length + 3}</strong><small className="negative">Requires attention</small></div>
      </div>

      <div className="dashboard-grid">
        <div className="panel map-panel">
          <div className="panel-heading">
            <div><h3>Live fleet overview</h3><p>Illustrative operational map · Demo locations</p></div>
            <button className="button button-light button-small" onClick={() => setView("Tracking")}>Open tracking ↗</button>
          </div>
          <div className="map-canvas">
            <div className="map-grid-lines"></div>
            <div className="map-river"></div>
            <div className="map-road road-one"></div>
            <div className="map-road road-two"></div>
            <div className="map-road road-three"></div>
            <div className="map-city city-one">INDORE</div>
            <div className="map-city city-two">DEWAS</div>
            <div className="map-city city-three">BHOPAL</div>
            <div className="map-city city-four">UJJAIN</div>
            <div className="map-pin pin-one">▣</div>
            <div className="map-pin pin-two">▣</div>
            <div className="map-pin pin-three">▣</div>
            <div className="map-pin pin-four">▣</div>
            <div className="map-legend"><span><i className="dot dot-green"></i> On route</span><span><i className="dot dot-orange"></i> Attention</span><span><i className="dot dot-blue"></i> Hub</span></div>
            <div className="map-demo-label">SCHEMATIC MAP — NOT LIVE GPS</div>
          </div>
        </div>

        <div className="panel activity-panel">
          <div className="panel-heading"><div><h3>Operational activity</h3><p>Latest system events</p></div><span className="live-label"><i></i> DEMO</span></div>
          <div className="activity-list">
            <div className="activity-item"><span className="activity-icon green">✓</span><div><strong>Delivery completed</strong><p>RS-10484 · FreshMart</p><small>12 minutes ago</small></div></div>
            <div className="activity-item"><span className="activity-icon blue">↗</span><div><strong>Shipment picked up</strong><p>RS-10483 · Northstar Retail</p><small>28 minutes ago</small></div></div>
            <div className="activity-item"><span className="activity-icon amber">!</span><div><strong>Delivery delay detected</strong><p>RS-10486 · City Wholesale</p><small>45 minutes ago</small></div></div>
            <div className="activity-item"><span className="activity-icon purple">＋</span><div><strong>Vehicle added to fleet</strong><p>MP09 AB 2841</p><small>1 hour ago</small></div></div>
          </div>
        </div>
      </div>

      <div className="panel table-panel">
        <div className="panel-heading"><div><h3>Recent shipments</h3><p>Monitor your latest shipment activity</p></div><button className="text-button" onClick={() => setView("Shipments")}>View all shipments →</button></div>
        <ShipmentTable shipments={shipments.slice(0, 5)} onSelect={setSelectedShipment} />
      </div>
    </>
  );

  const renderShipments = () => (
    <>
      <SectionTitle eyebrow="LOGISTICS MANAGEMENT" title="Shipments" description="Create, assign, and monitor shipments across your network." action={<button className="button button-primary" onClick={() => setShowCreate(true)}>＋ New shipment</button>} />
      <div className="stat-grid compact-stats">
        <div className="stat-card"><span>Total records</span><strong>{shipments.length}</strong></div>
        <div className="stat-card"><span>In transit</span><strong>{shipments.filter(s => s.status === "In Transit").length}</strong></div>
        <div className="stat-card"><span>Delivered</span><strong>{shipments.filter(s => s.status === "Delivered").length}</strong></div>
        <div className="stat-card"><span>Pending</span><strong>{shipments.filter(s => s.status === "Pending").length}</strong></div>
      </div>
      <div className="panel table-panel">
        <div className="table-toolbar">
          <input className="search-input table-search" placeholder="Search shipment, customer, location..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="select-input" value={filter} onChange={(e) => setFilter(e.target.value)}>
            {["All", "Pending", "In Transit", "Picked Up", "Delivered", "Delayed"].map(v => <option key={v}>{v}</option>)}
          </select>
        </div>
        <ShipmentTable shipments={filteredShipments} onSelect={setSelectedShipment} />
        {filteredShipments.length === 0 && <div className="empty-state">No shipments match your search.</div>}
      </div>
    </>
  );

  const renderFleet = () => (
    <>
      <SectionTitle eyebrow="ASSET MANAGEMENT" title="Fleet management" description="Monitor vehicle availability, utilization, and maintenance status." action={<button className="button button-primary" onClick={() => showNotice("Vehicle registration form will be connected to the backend in Assessment 02.")}>＋ Add vehicle</button>} />
      <div className="stat-grid">
        <div className="stat-card"><span>Total vehicles</span><strong>56</strong><small>Registered fleet</small></div>
        <div className="stat-card"><span>Available</span><strong>8</strong><small className="positive">Ready for assignment</small></div>
        <div className="stat-card"><span>On route</span><strong>42</strong><small>Currently dispatched</small></div>
        <div className="stat-card"><span>Maintenance</span><strong>6</strong><small className="negative">Unavailable vehicles</small></div>
      </div>
      <div className="panel table-panel">
        <div className="panel-heading"><div><h3>Vehicle registry</h3><p>Sample fleet inventory</p></div></div>
        <div className="table-wrap"><table><thead><tr><th>Vehicle</th><th>Type</th><th>Capacity</th><th>Driver</th><th>Status</th><th>Last service</th></tr></thead><tbody>
          <tr><td><strong>MP09 AB 2841</strong><small>VH-001</small></td><td>Heavy truck</td><td>12,000 kg</td><td>Rahul Sharma</td><td><Badge>On Route</Badge></td><td>12 Nov 2026</td></tr>
          <tr><td><strong>MP09 CD 6123</strong><small>VH-002</small></td><td>Medium truck</td><td>6,000 kg</td><td>Amit Verma</td><td><Badge>On Route</Badge></td><td>20 Nov 2026</td></tr>
          <tr><td><strong>MP13 EF 4432</strong><small>VH-003</small></td><td>Light commercial</td><td>2,000 kg</td><td>Suresh Patel</td><td><Badge>Available</Badge></td><td>05 Dec 2026</td></tr>
          <tr><td><strong>MP04 GH 7712</strong><small>VH-004</small></td><td>Heavy truck</td><td>10,000 kg</td><td>Vikram Singh</td><td><Badge>Maintenance</Badge></td><td>Overdue</td></tr>
        </tbody></table></div>
      </div>
    </>
  );

  const renderDrivers = () => (
    <>
      <SectionTitle eyebrow="PEOPLE & OPERATIONS" title="Driver management" description="Review driver availability, assignments, and operational performance." action={<button className="button button-primary" onClick={() => showNotice("Driver onboarding will be connected to the backend in Assessment 02.")}>＋ Add driver</button>} />
      <div className="stat-grid">
        <div className="stat-card"><span>Total drivers</span><strong>64</strong><small>Registered drivers</small></div>
        <div className="stat-card"><span>Available</span><strong>14</strong><small className="positive">Ready for assignment</small></div>
        <div className="stat-card"><span>On duty</span><strong>42</strong><small>Active shifts</small></div>
        <div className="stat-card"><span>Off duty</span><strong>8</strong><small>Not currently assigned</small></div>
      </div>
      <div className="panel table-panel">
        <div className="panel-heading"><div><h3>Driver directory</h3><p>Sample driver records</p></div></div>
        <div className="table-wrap"><table><thead><tr><th>Driver</th><th>Driver ID</th><th>Contact</th><th>Assigned vehicle</th><th>Availability</th><th>Rating</th></tr></thead><tbody>
          <tr><td><strong>Rahul Sharma</strong></td><td>DR-001</td><td>+91 98XXXXXX21</td><td>MP09 AB 2841</td><td><Badge>On Route</Badge></td><td>4.8 / 5</td></tr>
          <tr><td><strong>Amit Verma</strong></td><td>DR-002</td><td>+91 97XXXXXX42</td><td>MP09 CD 6123</td><td><Badge>On Route</Badge></td><td>4.6 / 5</td></tr>
          <tr><td><strong>Suresh Patel</strong></td><td>DR-003</td><td>+91 96XXXXXX13</td><td>MP13 EF 4432</td><td><Badge>Available</Badge></td><td>4.9 / 5</td></tr>
          <tr><td><strong>Vikram Singh</strong></td><td>DR-004</td><td>+91 95XXXXXX64</td><td>MP04 GH 7712</td><td><Badge>Maintenance</Badge></td><td>4.5 / 5</td></tr>
        </tbody></table></div>
      </div>
    </>
  );

  const renderWarehouse = () => (
    <>
      <SectionTitle eyebrow="WAREHOUSE OPERATIONS" title="Warehouse dashboard" description="Manage inbound goods, outbound orders, and inventory movement." action={<button className="button button-primary" onClick={() => showNotice("Inventory receiving will be connected to the backend in Assessment 02.")}>＋ Receive stock</button>} />
      <div className="stat-grid">
        <div className="stat-card"><span>Inventory SKUs</span><strong>1,284</strong><small>Across all categories</small></div>
        <div className="stat-card"><span>Inbound today</span><strong>38</strong><small className="positive">Goods received</small></div>
        <div className="stat-card"><span>Outbound today</span><strong>52</strong><small>Orders dispatched</small></div>
        <div className="stat-card"><span>Low stock alerts</span><strong>7</strong><small className="negative">Review inventory</small></div>
      </div>
      <div className="dashboard-grid">
        <div className="panel table-panel">
          <div className="panel-heading"><div><h3>Warehouse inventory</h3><p>Sample stock overview</p></div></div>
          <div className="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Available</th><th>Location</th><th>Status</th></tr></thead><tbody>
            <tr><td><strong>Electronic components</strong></td><td>SKU-1001</td><td>420 units</td><td>A-01</td><td><Badge>In Stock</Badge></td></tr>
            <tr><td><strong>Packaging material</strong></td><td>SKU-1002</td><td>86 units</td><td>B-04</td><td><Badge>In Stock</Badge></td></tr>
            <tr><td><strong>Industrial bearings</strong></td><td>SKU-1003</td><td>12 units</td><td>C-02</td><td><Badge>High</Badge></td></tr>
            <tr><td><strong>Safety equipment</strong></td><td>SKU-1004</td><td>0 units</td><td>D-01</td><td><Badge>Delayed</Badge></td></tr>
          </tbody></table></div>
        </div>
        <div className="panel">
          <div className="panel-heading"><div><h3>Warehouse tasks</h3><p>Today&apos;s work queue</p></div></div>
          <div className="task-list">
            <div className="task-item"><span className="task-check">✓</span><div><strong>Receive inbound order</strong><small>PO-2841 · Dock 02</small></div><Badge>Completed</Badge></div>
            <div className="task-item"><span className="task-check pending">2</span><div><strong>Pick shipment RS-10485</strong><small>Priority: High</small></div><Badge>Pending</Badge></div>
            <div className="task-item"><span className="task-check pending">3</span><div><strong>Prepare outbound dispatch</strong><small>Dock 04 · 3 packages</small></div><Badge>Loading</Badge></div>
          </div>
        </div>
      </div>
    </>
  );

  const renderTracking = () => (
    <>
      <SectionTitle eyebrow="SHIPMENT VISIBILITY" title="Shipment tracking" description="Review shipment progress and estimated delivery information." />
      <div className="panel tracking-search">
        <div><h3>Track a shipment</h3><p>Search by your RouteSphere shipment reference.</p></div>
        <div className="tracking-search-row"><input className="search-input" placeholder="e.g. RS-10482" value={search} onChange={(e) => setSearch(e.target.value)} /><button className="button button-primary" onClick={() => setSearch(search.trim())}>Track shipment</button></div>
      </div>
      <div className="tracking-cards">
        {filteredShipments.map((s) => (
          <div className="panel tracking-card" key={s.id}>
            <div className="tracking-card-head"><div><span className="eyebrow">{s.id}</span><h3>{s.customer}</h3></div><Badge>{s.status}</Badge></div>
            <div className="route-line"><div><span className="route-dot"></span><small>ORIGIN</small><strong>{s.origin}</strong></div><div className="route-dash"></div><div><span className="route-dot destination"></span><small>DESTINATION</small><strong>{s.destination}</strong></div></div>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${s.progress}%` }}></div></div>
            <div className="progress-label"><span>{s.progress}% complete</span><span>ETA: {s.eta}</span></div>
            <button className="text-button" onClick={() => setSelectedShipment(s)}>View shipment details →</button>
          </div>
        ))}
      </div>
      {filteredShipments.length === 0 && <div className="empty-state">No matching shipment found.</div>}
    </>
  );

  const renderDriverView = () => (
    <>
      <SectionTitle eyebrow="DRIVER WORKSPACE" title="My delivery tasks" description="Your assigned deliveries and daily route information." />
      <div className="driver-welcome panel"><div><span className="eyebrow">SIGNED IN AS DRIVER</span><h2>Good morning, Rahul!</h2><p>Here are your assigned deliveries for today.</p></div><div className="driver-avatar">RS</div></div>
      <div className="stat-grid">
        <div className="stat-card"><span>Assigned tasks</span><strong>4</strong></div>
        <div className="stat-card"><span>Completed</span><strong>2</strong></div>
        <div className="stat-card"><span>Remaining</span><strong>2</strong></div>
        <div className="stat-card"><span>Distance today</span><strong>128 <span className="stat-sub">km</span></strong></div>
      </div>
      <div className="panel table-panel">
        <div className="panel-heading"><div><h3>Today&apos;s assignments</h3><p>Sample driver task list</p></div></div>
        <div className="driver-task-list">
          <div className="driver-task"><div className="driver-task-number">01</div><div className="driver-task-info"><strong>RS-10482 · Acme Industries</strong><p>Indore → Bhopal · MP09 AB 2841</p><small>Delivery window: 4:00 PM – 5:00 PM</small></div><div><Badge>In Transit</Badge><button className="button button-light button-small" onClick={() => showNotice("Navigation integration is not connected yet.")}>Navigate ↗</button></div></div>
          <div className="driver-task"><div className="driver-task-number">02</div><div className="driver-task-info"><strong>RS-10489 · Central Supplies</strong><p>Bhopal → Sehore · MP09 AB 2841</p><small>Delivery window: 6:00 PM – 7:00 PM</small></div><div><Badge>Pending</Badge><button className="button button-light button-small" onClick={() => showNotice("Task details opened in demo mode.")}>View task</button></div></div>
        </div>
      </div>
      <div className="panel driver-action-panel"><div><h3>Quick driver actions</h3><p>These actions currently demonstrate the frontend workflow.</p></div><div className="action-row"><button className="button button-primary" onClick={() => showNotice("GPS permission and live location upload will be implemented with the tracking service.")}>◎ Share location</button><button className="button button-light" onClick={() => showNotice("Proof of delivery upload will be connected to backend storage.")}>＋ Upload delivery proof</button><button className="button button-light" onClick={() => showNotice("Incident reporting form will be connected to the backend.")}>Report an issue</button></div></div>
    </>
  );

  const renderCustomerView = () => (
    <>
      <SectionTitle eyebrow="CUSTOMER PORTAL" title="Your deliveries" description="Track your shipments and review estimated delivery progress." />
      <div className="customer-welcome panel"><div><span className="eyebrow">CUSTOMER ACCOUNT</span><h2>Welcome back!</h2><p>Track your orders and stay updated on your deliveries.</p></div><div className="customer-avatar">AC</div></div>
      <div className="tracking-cards">
        {shipments.slice(0, 3).map((s) => (
          <div className="panel tracking-card" key={s.id}>
            <div className="tracking-card-head"><div><span className="eyebrow">{s.id}</span><h3>{s.customer}</h3></div><Badge>{s.status}</Badge></div>
            <div className="route-line"><div><span className="route-dot"></span><small>FROM</small><strong>{s.origin}</strong></div><div className="route-dash"></div><div><span className="route-dot destination"></span><small>TO</small><strong>{s.destination}</strong></div></div>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${s.progress}%` }}></div></div>
            <div className="progress-label"><span>{s.progress}% complete</span><span>{s.eta}</span></div>
            <button className="text-button" onClick={() => setSelectedShipment(s)}>View details →</button>
          </div>
        ))}
      </div>
    </>
  );

  const renderAI = () => (
    <>
      <SectionTitle eyebrow="INTELLIGENT OPERATIONS" title="AI logistics assistant" description="Explore a simulated assistant experience using local demonstration data." action={<button className={`button ${aiEnabled ? "button-light" : "button-danger"}`} onClick={() => { setAiEnabled(!aiEnabled); showNotice(aiEnabled ? "AI assistant disabled." : "AI assistant enabled."); }}>{aiEnabled ? "Disable assistant" : "Enable assistant"}</button>} />
      <div className="ai-layout">
        <aside className="panel ai-sidebar">
          <button className="button button-primary full-width" onClick={() => { setMessages([{ role: "assistant", text: "New conversation started. What logistics question can I help with?", sources: ["Frontend demo"] }]); setHistory((p) => ["New conversation", ...p]); }}>＋ New conversation</button>
          <div className="eyebrow history-label">RECENT HISTORY</div>
          {history.map((item, i) => <button key={`${item}-${i}`} className="history-item" onClick={() => { setMessages([{ role: "assistant", text: `Conversation topic: ${item}. This is a local demonstration; past conversation content is not persisted.`, sources: ["Frontend demo"] }]); }}>{i === 0 ? "◷" : "▤"} {item}</button>)}
          <div className="ai-notice"><strong>Demo mode</strong><p>Responses are simulated in the browser. No external AI model is connected.</p></div>
        </aside>
        <div className="panel ai-chat">
          <div className="ai-chat-header"><div className="ai-brand-icon">✧</div><div><strong>RouteSphere AI</strong><small>{aiEnabled ? "Demo assistant available" : "Assistant disabled"}</small></div><span className="ai-status"><i></i>{aiEnabled ? "READY" : "OFFLINE"}</span></div>
          <div className="chat-messages">
            {messages.map((message, index) => (
              <div className={`chat-message ${message.role === "user" ? "user-message" : ""}`} key={index}>
                {message.role === "assistant" && <div className="chat-avatar">✧</div>}
                <div className="message-content">
                  <div className="message-author">{message.role === "assistant" ? "RouteSphere AI" : "You"}</div>
                  <p>{message.text}</p>
                  {message.sources && <div className="source-box"><strong>References</strong>{message.sources.map(source => <span key={source}>↳ {source}</span>)}</div>}
                  {message.role === "assistant" && index > 0 && <div className="feedback-row"><span>Was this helpful?</span><button onClick={() => setFeedback(index, "Helpful")} className={message.feedback === "Helpful" ? "feedback-active" : ""}>👍</button><button onClick={() => setFeedback(index, "Not helpful")} className={message.feedback === "Not helpful" ? "feedback-active" : ""}>👎</button></div>}
                </div>
              </div>
            ))}
            {thinking && <div className="chat-message"><div className="chat-avatar">✧</div><div className="message-content"><div className="message-author">RouteSphere AI · generating</div><p>{streamingText}<span className="typing-cursor">▍</span></p></div></div>}
          </div>
          <div className="chat-composer">
            <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendAI(); } }} placeholder={aiEnabled ? "Ask about shipment delays, fleet activity..." : "Assistant is disabled"} disabled={!aiEnabled || thinking} />
            <div className="composer-footer"><span>Demo assistant · Do not use for real dispatch decisions</span>{thinking ? <button className="button button-danger" onClick={cancelAI}>Cancel response</button> : <button className="button button-primary" onClick={() => void sendAI()} disabled={!aiEnabled || !prompt.trim()}>Send ↑</button>}</div>
          </div>
        </div>
      </div>
    </>
  );

  const renderContent = () => {
    if (role === "Driver") return renderDriverView();
    if (role === "Customer") return renderCustomerView();
    if (role === "Warehouse" && view === "Overview") return renderWarehouse();
    if (role === "Fleet Admin" && view === "Overview") return renderFleet();

    switch (view) {
      case "Overview": return renderOverview();
      case "Shipments": return renderShipments();
      case "Fleet": return renderFleet();
      case "Drivers": return renderDrivers();
      case "Warehouse": return renderWarehouse();
      case "Tracking": return renderTracking();
      case "AI Assistant": return renderAI();
      default: return renderOverview();
    }
  };

  const roleViews: Record<Role, View[]> = {
    Dispatcher: ["Overview", "Shipments", "Tracking", "Fleet", "Drivers", "AI Assistant"],
    Driver: ["Overview", "Tracking"],
    Warehouse: ["Overview", "Shipments"],
    Customer: ["Overview", "Tracking"],
    "Fleet Admin": ["Overview", "Fleet", "Drivers", "Tracking", "AI Assistant"],
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-symbol">R</div><div><strong>RouteSphere</strong><small>LOGISTICS PLATFORM</small></div></div>
        <div className="workspace-label">WORKSPACE</div>
        <div className="nav-list">
          {roleViews[role].map((item) => {
            const nav = navItems.find((n) => n.name === item);
            return <button key={item} className={`nav-button ${view === item ? "active" : ""}`} onClick={() => setView(item)}><span className="nav-icon">{nav?.icon}</span>{item}{item === "AI Assistant" && <span className="nav-new">AI</span>}</button>;
          })}
        </div>
        <div className="sidebar-bottom">
          <div className="support-card"><div className="support-icon">?</div><strong>Need help?</strong><p>Visit the support center for guidance.</p><button onClick={() => showNotice("Support center is a demo placeholder.")}>Get support →</button></div>
          <div className="profile-row"><div className="profile-avatar">AD</div><div><strong>{role === "Dispatcher" ? "Alex Morgan" : role}</strong><small>{role}</small></div><button className="more-button" onClick={() => showNotice("Profile settings are not connected yet.")}>···</button></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> <strong>{view}</strong></div>
          <div className="topbar-actions">
            <label className="role-control"><span>VIEW AS</span><select value={role} onChange={(e) => { const nextRole = e.target.value as Role; setRole(nextRole); setView("Overview"); }}><option>Dispatcher</option><option>Driver</option><option>Warehouse</option><option>Customer</option><option>Fleet Admin</option></select></label>
            <button className="icon-button" onClick={() => showNotice("You are all caught up on notifications.")} aria-label="Notifications">♧<i></i></button>
            <div className="topbar-avatar">AD</div>
          </div>
        </header>
        <div className="content-area">{renderContent()}</div>
        <footer className="footer"><span>© 2026 RouteSphere Logistics Platform</span><span>Assessment 01 · Frontend demonstration · Demo data</span></footer>
      </main>

      {showCreate && <div className="modal-backdrop" onClick={() => setShowCreate(false)}><div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-heading"><div><span className="eyebrow">SHIPMENT MANAGEMENT</span><h2>Create shipment</h2><p>Enter the basic shipment information.</p></div><button className="modal-close" onClick={() => setShowCreate(false)}>×</button></div>
        <div className="form-grid">
          <label className="form-field full-span">Customer / recipient<input value={newCustomer} onChange={(e) => setNewCustomer(e.target.value)} placeholder="Enter customer name" /></label>
          <label className="form-field">Origin<input value={newOrigin} onChange={(e) => setNewOrigin(e.target.value)} placeholder="Origin city" /></label>
          <label className="form-field">Destination<input value={newDestination} onChange={(e) => setNewDestination(e.target.value)} placeholder="Destination city" /></label>
          <label className="form-field full-span">Priority<select value={newPriority} onChange={(e) => setNewPriority(e.target.value)}><option>Normal</option><option>High</option></select></label>
        </div>
        <div className="modal-actions"><button className="button button-light" onClick={() => setShowCreate(false)}>Cancel</button><button className="button button-primary" onClick={createShipment}>Create shipment</button></div>
      </div></div>}

      {selectedShipment && <div className="modal-backdrop" onClick={() => setSelectedShipment(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-heading"><div><span className="eyebrow">{selectedShipment.id}</span><h2>Shipment details</h2><p>{selectedShipment.customer}</p></div><button className="modal-close" onClick={() => setSelectedShipment(null)}>×</button></div>
        <div className="detail-grid">
          <div><small>ORIGIN</small><strong>{selectedShipment.origin}</strong></div><div><small>DESTINATION</small><strong>{selectedShipment.destination}</strong></div>
          <div><small>DRIVER</small><strong>{selectedShipment.driver}</strong></div><div><small>VEHICLE</small><strong>{selectedShipment.vehicle}</strong></div>
          <div><small>ESTIMATED ARRIVAL</small><strong>{selectedShipment.eta}</strong></div><div><small>PRIORITY</small><strong>{selectedShipment.priority}</strong></div>
        </div>
        <div className="detail-status"><span>Current status</span><Badge>{selectedShipment.status}</Badge></div>
        <label className="form-field">Update demo status<select value={selectedShipment.status} onChange={(e) => setSelectedShipment({ ...selectedShipment, status: e.target.value })}><option>Pending</option><option>Picked Up</option><option>In Transit</option><option>Delayed</option><option>Delivered</option></select></label>
        <div className="modal-actions"><button className="button button-light" onClick={() => setSelectedShipment(null)}>Close</button><button className="button button-primary" onClick={() => updateShipmentStatus(selectedShipment.id, selectedShipment.status)}>Save status</button></div>
        <p className="form-note">Demo only: changes are held in browser memory and are not persisted to a server.</p>
      </div></div>}

      {notification && <div className="toast"><span>✓</span>{notification}</div>}
    </div>
  );
}

function ShipmentTable({ shipments, onSelect }: { shipments: Shipment[]; onSelect: (shipment: Shipment) => void }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Shipment ID</th><th>Customer</th><th>Route</th><th>Driver</th><th>Status</th><th>ETA</th><th></th></tr></thead>
        <tbody>
          {shipments.map((s) => <tr key={s.id}>
            <td><strong className="shipment-id">{s.id}</strong><small>{s.priority} priority</small></td>
            <td>{s.customer}</td><td><span className="route-text">{s.origin} → {s.destination}</span></td><td>{s.driver}</td><td><Badge>{s.status}</Badge></td><td>{s.eta}</td><td><button className="row-action" onClick={() => onSelect(s)}>•••</button></td>
          </tr>)}
        </tbody>
      </table>
    </div>
  );
}
