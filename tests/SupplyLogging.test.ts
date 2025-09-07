import { describe, it, expect, beforeEach } from "vitest";

type Event = {
  eventType: string;
  itemHash: Buffer;
  timestamp: number;
  geoLat: number;
  geoLong: number;
  actor: string;
  details: string;
  emergencyId: number | null;
};

const ERR_INVALID_EVENT_TYPE = 100;
const ERR_INVALID_ITEM_HASH = 101;
const ERR_INVALID_GEO_COORDS = 102;
const ERR_INVALID_DETAILS = 103;
const ERR_UNAUTHORIZED_ACTOR = 104;
const ERR_INVALID_TRANSITION = 106;
const ERR_MAX_EVENTS_REACHED = 108;
const ERR_CONTRACT_NOT_INITIALIZED = 114;
const ERR_EMERGENCY_NOT_ACTIVE = 118;
const ERR_UNAUTHORIZED_ACTOR_OWNER = 104; // Reuse for owner checks
const ERR_INVALID_CONFIG = 115;

class SupplyLoggingMock {
  state: {
    owner: string;
    nextEventId: number;
    maxEventsPerItem: number;
    oracle: string;
    initialized: boolean;
    events: Map<number, Event>;
    itemEvents: Map<string, number[]>;
    itemStatus: Map<string, string>;
    registeredActors: Map<string, boolean>;
    emergencyActive: Map<number, boolean>;
  };

  currentSender: string = "ST1ACTOR";
  blockHeight: number = 0;

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      owner: "ST1OWNER",
      nextEventId: 0,
      maxEventsPerItem: 50,
      oracle: "ST1OWNER",
      initialized: false,
      events: new Map(),
      itemEvents: new Map(),
      itemStatus: new Map(),
      registeredActors: new Map(),
      emergencyActive: new Map(),
    };
    this.currentSender = "ST1ACTOR";
    this.blockHeight = 0;
  }

  setSender(sender: string) {
    this.currentSender = sender;
  }

  getCurrentTimestamp(): number {
    return this.blockHeight;
  }

  initializeContract(oracle: string): { ok: boolean; value: any } {
    if (this.currentSender !== this.state.owner) {
      return { ok: false, value: ERR_UNAUTHORIZED_ACTOR_OWNER };
    }
    if (this.state.initialized) {
      return { ok: false, value: ERR_CONTRACT_NOT_INITIALIZED };
    }
    this.state.oracle = oracle;
    this.state.initialized = true;
    return { ok: true, value: true };
  }

  registerActor(actor: string): { ok: boolean; value: any } {
    if (this.currentSender !== this.state.owner) {
      return { ok: false, value: ERR_UNAUTHORIZED_ACTOR };
    }
    this.state.registeredActors.set(actor, true);
    return { ok: true, value: true };
  }

  activateEmergency(emergencyId: number): { ok: boolean; value: any } {
    if (this.currentSender !== this.state.owner) {
      return { ok: false, value: ERR_UNAUTHORIZED_ACTOR };
    }
    this.state.emergencyActive.set(emergencyId, true);
    return { ok: true, value: true };
  }

  logEvent(
    eventType: string,
    itemHash: Buffer,
    geoLat: number,
    geoLong: number,
    details: string,
    emergencyId: number | null
  ): { ok: boolean; value: any } {
    const id = this.state.nextEventId;
    const actor = this.currentSender;
    const timestamp = this.getCurrentTimestamp();
    const currentStatus = this.state.itemStatus.get(itemHash.toString('hex')) || '';

    if (!this.state.initialized) {
      return { ok: false, value: ERR_CONTRACT_NOT_INITIALIZED };
    }
    if (!this.isValidEventType(eventType)) {
      return { ok: false, value: ERR_INVALID_EVENT_TYPE };
    }
    if (itemHash.length === 0) {
      return { ok: false, value: ERR_INVALID_ITEM_HASH };
    }
    if (!this.validateGeo(geoLat, geoLong)) {
      return { ok: false, value: ERR_INVALID_GEO_COORDS };
    }
    if (details.length > 256) {
      return { ok: false, value: ERR_INVALID_DETAILS };
    }
    if (!this.state.registeredActors.get(actor)) {
      return { ok: false, value: ERR_UNAUTHORIZED_ACTOR };
    }
    if (!this.isValidTransition(currentStatus, eventType)) {
      return { ok: false, value: ERR_INVALID_TRANSITION };
    }
    if (emergencyId !== null && !this.state.emergencyActive.get(emergencyId)) {
      return { ok: false, value: ERR_EMERGENCY_NOT_ACTIVE };
    }

    this.state.events.set(id, {
      eventType,
      itemHash,
      timestamp,
      geoLat,
      geoLong,
      actor,
      details,
      emergencyId,
    });

    const itemKey = itemHash.toString('hex');
    let currentList = this.state.itemEvents.get(itemKey) || [];
    if (currentList.length >= this.state.maxEventsPerItem) {
      return { ok: false, value: ERR_MAX_EVENTS_REACHED };
    }
    currentList.push(id);
    this.state.itemEvents.set(itemKey, currentList);
    this.state.itemStatus.set(itemKey, eventType);
    this.state.nextEventId += 1;
    return { ok: true, value: id };
  }

  private isValidEventType(eventType: string): boolean {
    return ['create', 'ship', 'receive', 'inspect', 'distribute'].includes(eventType);
  }

  private isValidTransition(current: string, next: string): boolean {
    if (current === '') return next === 'create';
    if (current === 'create') return ['ship', 'inspect'].includes(next);
    if (current === 'ship') return ['receive', 'inspect'].includes(next);
    if (current === 'receive') return ['distribute', 'inspect'].includes(next);
    if (current === 'inspect') return this.isValidTransition(current, next);
    if (current === 'distribute') return false;
    return false;
  }

  private validateGeo(lat: number, long: number): boolean {
    return lat >= -90000000 && lat <= 90000000 && long >= -180000000 && long <= 180000000;
  }

  getEvent(eventId: number): { ok: boolean; value: Event | undefined } {
    return { ok: true, value: this.state.events.get(eventId) };
  }

  getEventsForItem(itemHash: Buffer): { ok: boolean; value: number[] } {
    return { ok: true, value: this.state.itemEvents.get(itemHash.toString('hex')) || [] };
  }

  getItemStatus(itemHash: Buffer): { ok: boolean; value: string } {
    return { ok: true, value: this.state.itemStatus.get(itemHash.toString('hex')) || '' };
  }

  updateMaxEventsPerItem(newMax: number): { ok: boolean; value: any } {
    if (this.currentSender !== this.state.owner) {
      return { ok: false, value: ERR_UNAUTHORIZED_ACTOR };
    }
    if (newMax <= 0) {
      return { ok: false, value: ERR_INVALID_CONFIG };
    }
    this.state.maxEventsPerItem = newMax;
    return { ok: true, value: true };
  }
}

describe("SupplyLogging", () => {
  let contract: SupplyLoggingMock;

  beforeEach(() => {
    contract = new SupplyLoggingMock();
    contract.setSender("ST1OWNER");
    contract.initializeContract("ST1ORACLE");
    contract.registerActor("ST1ACTOR");
    contract.activateEmergency(1);
    contract.setSender("ST1ACTOR");
  });

  it("should log create event successfully", () => {
    const itemHash = Buffer.from('itemhash123', 'utf8');
    const result = contract.logEvent("create", itemHash, 0, 0, "details", 1);
    expect(result).toEqual({ ok: true, value: 0 });
    expect(contract.getItemStatus(itemHash).value).toBe("create");
  });

  it("should reject invalid event type", () => {
    const itemHash = Buffer.from('itemhash123', 'utf8');
    const result = contract.logEvent("invalid", itemHash, 0, 0, "details", null);
    expect(result).toEqual({ ok: false, value: ERR_INVALID_EVENT_TYPE });
  });

  it("should reject invalid geo coords", () => {
    const itemHash = Buffer.from('itemhash123', 'utf8');
    const result = contract.logEvent("create", itemHash, -100000000, 0, "details", null);
    expect(result).toEqual({ ok: false, value: ERR_INVALID_GEO_COORDS });
  });

  it("should reject unauthorized actor", () => {
    contract.setSender("ST2UNAUTH");
    const itemHash = Buffer.from('itemhash123', 'utf8');
    const result = contract.logEvent("create", itemHash, 0, 0, "details", null);
    expect(result).toEqual({ ok: false, value: ERR_UNAUTHORIZED_ACTOR });
  });

  it("should reject invalid transition", () => {
    const itemHash = Buffer.from('itemhash123', 'utf8');
    contract.logEvent("create", itemHash, 0, 0, "details", null);
    const result = contract.logEvent("receive", itemHash, 0, 0, "details", null);
    expect(result).toEqual({ ok: false, value: ERR_INVALID_TRANSITION });
  });

  it("should allow valid transition create to ship", () => {
    const itemHash = Buffer.from('itemhash123', 'utf8');
    contract.logEvent("create", itemHash, 0, 0, "details", null);
    const result = contract.logEvent("ship", itemHash, 0, 0, "details", null);
    expect(result.ok).toBe(true);
  });

  it("should reject when max events reached", () => {
    contract.setSender("ST1OWNER");
    contract.updateMaxEventsPerItem(1);
    contract.setSender("ST1ACTOR");
    const itemHash = Buffer.from('itemhash123', 'utf8');
    contract.logEvent("create", itemHash, 0, 0, "details", null);
    const result = contract.logEvent("ship", itemHash, 0, 0, "details", null);
    expect(result).toEqual({ ok: false, value: ERR_MAX_EVENTS_REACHED });
  });

  it("should reject log if not initialized", () => {
    contract = new SupplyLoggingMock(); // Reset without init
    const itemHash = Buffer.from('itemhash123', 'utf8');
    const result = contract.logEvent("create", itemHash, 0, 0, "details", null);
    expect(result).toEqual({ ok: false, value: ERR_CONTRACT_NOT_INITIALIZED });
  });

  it("should reject emergency not active", () => {
    const itemHash = Buffer.from('itemhash123', 'utf8');
    const result = contract.logEvent("create", itemHash, 0, 0, "details", 2);
    expect(result).toEqual({ ok: false, value: ERR_EMERGENCY_NOT_ACTIVE });
  });

  it("should get event correctly", () => {
    const itemHash = Buffer.from('itemhash123', 'utf8');
    contract.logEvent("create", itemHash, 10, 20, "test details", null);
    const event = contract.getEvent(0).value;
    expect(event?.eventType).toBe("create");
    expect(event?.geoLat).toBe(10);
    expect(event?.details).toBe("test details");
  });

  it("should get events for item", () => {
    const itemHash = Buffer.from('itemhash123', 'utf8');
    contract.logEvent("create", itemHash, 0, 0, "details", null);
    contract.logEvent("ship", itemHash, 0, 0, "details", null);
    const events = contract.getEventsForItem(itemHash).value;
    expect(events).toEqual([0, 1]);
  });
});