/*
 * The data behind the demo: in memory only, so a restart clears it. Visitors who are not signed in share one
 * copy, where only orders can be written (numbers and dates, no text) and which starts over every hour. Each
 * sign-in has a copy of its own, deleted after an hour without use.
 */

const MINUTE = 60_000;
export const LIMITS = {
  idle: 60 * MINUTE, // a private copy without use
  sharedReset: 60 * MINUTE,
  sharedOrder: 5 * MINUTE, // then the pet can be ordered again
  copies: 200, // private copies; the least recently used one goes first
  entries: 500, // of any one kind in a copy
  bytes: 256 * 1024, // request bodies one copy may keep
};

const DAY = 24 * 60 * MINUTE;
const HOURS = ["0900", "1000", "1100", "1400", "1500"];
export const dayOf = (time) => new Date(time).toISOString().slice(0, 10);

const VETS = [
  { id: "vet-1", name: "Dr. Ana Reyes", species: ["dog", "cat"] },
  { id: "vet-2", name: "Dr. Sam Okafor", species: ["bird", "cat"] },
  { id: "vet-3", name: "Dr. Kim Rush", species: ["dog", "cat", "bird"] },
];

const PETS = [
  ["Biscuit", "dog"], ["Miso", "cat"], ["Kiwi", "bird"], ["Bruno", "dog"], ["Olive", "cat"], ["Sunny", "bird"],
  ["Waffles", "dog"], ["Pixel", "cat"], ["Ziggy", "bird"], ["Maple", "dog"], ["Shadow", "cat"], ["Coco", "bird"],
]; // prettier-ignore
const CATEGORIES = { dog: { id: 1, name: "Dogs" }, cat: { id: 2, name: "Cats" }, bird: { id: 3, name: "Birds" } };

/** Fresh data, with the free slots starting the day after `now`. */
export function createCopy(now) {
  const byId = (rows) => new Map(rows.map((row) => [row.id, row]));
  const slots = new Map();
  for (const vet of VETS) {
    for (let day = 1; day <= 5; day++) {
      for (const hour of HOURS) {
        const id = `${vet.id}-d${day}-${hour}`;
        slots.set(id, { id, vetId: vet.id, start: `${dayOf(now + day * DAY)}T${hour.slice(0, 2)}:00:00Z` });
      }
    }
  }
  const taken = slots.get("vet-1-d1-0900");
  slots.delete(taken.id);
  return {
    createdAt: now,
    lastUsed: now,
    bytes: 0,
    next: 101, // IDs given to new entries
    rushed: false, // whether Dr. Rush's slot was taken from under the caller once
    vets: byId(VETS),
    slots,
    pets: byId(
      PETS.map(([name, species], i) => ({
        id: i + 1,
        name,
        category: CATEGORIES[species],
        photoUrls: [`https://petstore.rapidocui.com/pets/${species}.svg`],
        tags: [{ id: 1, name: i % 2 ? "calm" : "playful" }],
        status: i < 9 ? "available" : i < 11 ? "pending" : "sold",
      })),
    ),
    orders: new Map(),
    heldBy: new Map(), // pet ID → the order that made it pending, and until when
    users: new Map([
      ["priya", { id: 1, username: "priya", firstName: "Priya", lastName: "Shah", email: "priya@example.com", userStatus: 1 }],
    ]),
    owners: byId([
      { id: "ow-1", name: "Priya Shah" },
      { id: "ow-2", name: "Tomas Lind" },
    ]),
    patients: byId([
      { id: 1, name: "Nori", species: "cat", ownerId: "ow-1", weightKg: 4.1, indoor: true },
      { id: 2, name: "Hazel", species: "dog", ownerId: "ow-1", weightKg: 18.5, breed: "Beagle" },
      { id: 3, name: "Mango", species: "bird", ownerId: "ow-2", weightKg: 0.1, canFly: true },
      { id: 4, name: "Otto", species: "dog", ownerId: "ow-2", weightKg: 31, breed: "Boxer" },
    ]),
    bookings: byId([
      { id: "bk-1", patientId: 1, vetId: "vet-1", start: taken.start, reason: "checkup", status: "booked", slot: taken },
    ]),
    visits: byId([
      { id: "vs-1", patientId: 1, vetId: "vet-1", date: dayOf(now - 200 * DAY), finding: "In good health" },
      { id: "vs-2", patientId: 2, vetId: "vet-3", date: dayOf(now - 30 * DAY), finding: "Ate a sock. The sock is out." },
    ]),
    vaccinations: new Map([
      [1, [{ vaccine: "rabies", givenOn: dayOf(now - 200 * DAY), dueOn: dayOf(now + 165 * DAY) }]],
    ]),
    listings: byId([
      { id: "li-1", name: "Pepper", species: "cat", vaccinated: false },
      { id: "li-2", name: "Scout", species: "dog", vaccinated: true },
      { id: "li-3", name: "Pip", species: "bird", vaccinated: false },
    ]),
  };
}

export function createStore({ now = Date.now, limits = LIMITS } = {}) {
  let shared = createCopy(now());
  const copies = new Map(); // least recently used first

  return {
    /** The copy a request works on: a sign-in's own, or the shared one for `key` null. */
    copyFor(key) {
      const time = now();
      if (!key) {
        if (time - shared.createdAt >= limits.sharedReset) shared = createCopy(time);
        for (const [petId, held] of shared.heldBy) {
          if (time < held.until) continue;
          shared.heldBy.delete(petId);
          shared.pets.get(petId).status = "available";
        }
        return shared;
      }
      for (const [id, copy] of copies) {
        if (time - copy.lastUsed < limits.idle) break; // the rest were used later
        copies.delete(id);
      }
      const copy = copies.get(key) ?? createCopy(time);
      copy.lastUsed = time;
      copies.delete(key);
      copies.set(key, copy);
      if (copies.size > limits.copies) copies.delete(copies.keys().next().value);
      return copy;
    },
    reset: (key) => copies.delete(key),
    isShared: (copy) => copy === shared,
    get size() {
      return copies.size;
    },
    now,
    limits,
  };
}
