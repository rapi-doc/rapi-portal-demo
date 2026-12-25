/*
 * What each operation does, by API and operationId. A handler gets
 * `{ data, params, query, body, store, key, form }`: the caller's copy of the data, and the request, already
 * checked against the spec. It returns a value (sent with the operation's success status), a Response, or
 * throws a Problem.
 */
import fs from "node:fs";
import { dayOf } from "./store.js";

export class Problem extends Error {
  constructor(status, title, detail) {
    super(title);
    this.status = status;
    this.detail = detail;
  }
}

const XRAY = fs.readFileSync(new URL("./samples/x-ray.png", import.meta.url));
const YEAR = 365 * 24 * 60 * 60_000;

const list = (map) => [...map.values()];
const get = (map, id, what) => {
  const found = map.get(id);
  if (!found) throw new Problem(404, `There is no ${what} ${id}`);
  return found;
};

/** Keeps a new entry, unless this copy is full. */
function keep({ store }, map, id, value) {
  if (!map.has(id) && map.size >= store.limits.entries) {
    throw new Problem(429, "This demo keeps no more of these", "Call Reset my data to start again.");
  }
  map.set(id, value);
  return value;
}

const publicBooking = ({ slot, ...booking }) => booking;
const publicUser = ({ password, ...user }) => user;

/** The type and size of an uploaded image, which is then forgotten. */
function checkImage(bytes) {
  const starts = (...head) => head.every((byte, i) => bytes[i] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  throw new Problem(400, "That is not a PNG or JPEG image");
}

async function filesOf(form, name) {
  const files = form.getAll(name).filter((value) => typeof value !== "string");
  if (!files.length) throw new Problem(400, `Send an image as "${name}"`);
  return Promise.all(files.map(async (file) => new Uint8Array(await file.arrayBuffer())));
}

function release(data, order) {
  if (data.heldBy.get(order.petId)?.orderId !== order.id) return;
  data.heldBy.delete(order.petId);
  const pet = data.pets.get(order.petId);
  if (pet) pet.status = "available";
}

export const handlers = {
  petstore: {
    findPetsByStatus: ({ data, query }) =>
      list(data.pets).filter((pet) => pet.status === (query.status ?? "available")),
    findPetsByTags: ({ data, query }) =>
      list(data.pets).filter((pet) => pet.tags?.some((tag) => [query.tags].flat().includes(tag.name))),
    getPetById: ({ data, params }) => get(data.pets, params.petId, "pet"),
    addPet: (ctx) => {
      const id = ctx.data.next++;
      return keep(ctx, ctx.data.pets, id, { status: "available", ...ctx.body, id });
    },
    updatePet: ({ data, body }) => {
      const pet = get(data.pets, body.id, "pet");
      data.heldBy.delete(pet.id);
      data.pets.set(pet.id, { ...pet, ...body });
      return data.pets.get(pet.id);
    },
    updatePetWithForm: ({ data, params, query }) => {
      const pet = get(data.pets, params.petId, "pet");
      if (query.name) pet.name = query.name;
      if (query.status) {
        pet.status = query.status;
        data.heldBy.delete(pet.id);
      }
    },
    deletePet: ({ data, params }) => {
      get(data.pets, params.petId, "pet");
      data.pets.delete(params.petId);
      data.heldBy.delete(params.petId);
    },
    uploadFile: ({ data, params, bytes }) => {
      get(data.pets, params.petId, "pet");
      const type = checkImage(bytes);
      return { code: 200, type, message: `${bytes.length} bytes checked. This demo stores no files.` };
    },
    getInventory: ({ data }) => {
      const counts = { available: 0, pending: 0, sold: 0 };
      for (const pet of data.pets.values()) counts[pet.status]++;
      return counts;
    },
    placeOrder: ({ data, body, store }) => {
      const pet = get(data.pets, body.petId, "pet");
      if (pet.status !== "available") {
        throw new Problem(409, `${pet.name} is ${pet.status}`, "Find another pet that is available.");
      }
      // The shared copy is anyone's to write: it drops its oldest order instead of filling up
      if (data.orders.size >= store.limits.entries) data.orders.delete(data.orders.keys().next().value);
      let id;
      do id = 1000 + Math.floor(Math.random() * 1e6);
      while (data.orders.has(id));
      const order = {
        id,
        petId: pet.id,
        quantity: body.quantity ?? 1,
        shipDate: body.shipDate ?? new Date(store.now() + 3 * 24 * 60 * 60_000).toISOString(),
        status: "placed",
        complete: false,
      };
      data.orders.set(id, order);
      pet.status = "pending";
      data.heldBy.set(pet.id, { orderId: id, until: store.now() + store.limits.sharedOrder });
      return order;
    },
    getOrderById: ({ data, params }) => get(data.orders, params.orderId, "order"),
    deleteOrder: ({ data, params }) => {
      release(data, get(data.orders, params.orderId, "order"));
      data.orders.delete(params.orderId);
    },
    createUser: (ctx) => {
      const user = { ...ctx.body, id: ctx.data.next++ };
      return publicUser(keep(ctx, ctx.data.users, user.username, user));
    },
    createUsersWithListInput: (ctx) => {
      if (!ctx.body.length) throw new Problem(400, "Send at least one user");
      return ctx.body.map((body) => handlers.petstore.createUser({ ...ctx, body })).at(-1);
    },
    loginUser: ({ store }) =>
      Response.json("logged in user session: demo", {
        headers: {
          "X-Rate-Limit": "5000",
          "X-Expires-After": new Date(store.now() + 60 * 60_000).toISOString(),
        },
      }),
    logoutUser: () => undefined,
    getUserByName: ({ data, params }) => publicUser(get(data.users, params.username, "user")),
    updateUser: ({ data, params, body }) => {
      const user = get(data.users, params.username, "user");
      data.users.delete(params.username);
      data.users.set(body.username, { ...user, ...body, id: user.id });
    },
    deleteUser: ({ data, params }) => {
      get(data.users, params.username, "user");
      data.users.delete(params.username);
    },
    resetMyData: ({ store, key }) => void store.reset(key),
  },

  "appointments/v2": {
    listVets: ({ data }) => list(data.vets),
    listSlots: ({ data, params, query }) => {
      get(data.vets, params.vetId, "vet");
      return list(data.slots)
        .filter((slot) => slot.vetId === params.vetId && (!query.day || slot.start.startsWith(query.day)))
        .sort((a, b) => a.start.localeCompare(b.start));
    },
    listBookings: ({ data }) => list(data.bookings).map(publicBooking),
    getBooking: ({ data, params }) => publicBooking(get(data.bookings, params.bookingId, "booking")),
    createBooking: (ctx) => {
      const { data, body } = ctx;
      get(data.patients, body.patientId, "patient");
      if (list(data.bookings).some((booking) => booking.slot.id === body.slotId)) {
        throw new Problem(409, "Someone else took the slot", "List the vet's free slots again.");
      }
      const slot = data.slots.get(body.slotId);
      // Dr. Rush: the first time, someone else is a moment faster, so that clients can be seen handling it
      if (slot?.vetId === "vet-3" && !data.rushed) {
        data.rushed = true;
        data.slots.delete(slot.id);
        throw new Problem(409, "Someone else took the slot", "List the vet's free slots again.");
      }
      if (!slot) throw new Problem(404, `There is no free slot ${body.slotId}`);
      const id = `bk-${data.next++}`;
      const booking = {
        id,
        patientId: body.patientId,
        vetId: slot.vetId,
        start: slot.start,
        reason: body.reason ?? "checkup",
        status: "booked",
        slot,
      };
      keep(ctx, data.bookings, id, booking);
      data.slots.delete(slot.id);
      return publicBooking(booking);
    },
    cancelBooking: ({ data, params }) => {
      const booking = get(data.bookings, params.bookingId, "booking");
      data.bookings.delete(booking.id);
      if (booking.status === "booked") data.slots.set(booking.slot.id, booking.slot);
    },
    watchWaitingRoom: ({ data, signal, pause }) => {
      const names = list(data.patients).map((patient) => patient.name);
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          for (let i = 0; i < 5 && !signal?.aborted; i++) {
            if (i) await pause(1000);
            const call = { patient: names[i % names.length], room: (i % 3) + 1 };
            try {
              controller.enqueue(encoder.encode(`event: called\ndata: ${JSON.stringify(call)}\n\n`));
            } catch {
              return; // the reader left
            }
          }
          controller.close();
        },
      });
      return new Response(stream, {
        headers: { "content-type": "text/event-stream", "cache-control": "no-store" },
      });
    },
  },

  "appointments/v1": {
    listVetNames: ({ data }) => list(data.vets).map((vet) => vet.name),
    listDays: ({ data }) => [...new Set(list(data.slots).map((slot) => slot.start.slice(0, 10)))].sort(),
  },

  clinic: {
    listOwners: ({ data }) => list(data.owners),
    listPatients: ({ data, query }) =>
      list(data.patients).filter((patient) => !query.species || patient.species === query.species),
    getPatient: ({ data, params }) => get(data.patients, params.patientId, "patient"),
    addPatient: (ctx) => {
      const id = ctx.data.next++;
      return keep(ctx, ctx.data.patients, id, { ...ctx.body, id });
    },
    listVisits: ({ data, params }) => {
      get(data.patients, params.patientId, "patient");
      return list(data.visits)
        .filter((visit) => visit.patientId === params.patientId)
        .sort((a, b) => b.date.localeCompare(a.date));
    },
    completeVisit: (ctx) => {
      const { data, body, store } = ctx;
      const booking = get(data.bookings, body.bookingId, "booking");
      if (booking.status === "done") throw new Problem(409, "That visit is completed already");
      const id = `vs-${data.next++}`;
      const { patientId, vetId } = booking;
      const visit = { id, patientId, vetId, date: dayOf(store.now()), finding: body.finding };
      keep(ctx, data.visits, id, visit);
      booking.status = "done";
      return visit;
    },
    listVaccinations: ({ data, params }) => {
      get(data.patients, params.patientId, "patient");
      return data.vaccinations.get(params.patientId) ?? [];
    },
    addVaccination: ({ data, params, body, store }) => {
      get(data.patients, params.patientId, "patient");
      const given = data.vaccinations.get(params.patientId) ?? [];
      if (given.length >= store.limits.entries) throw new Problem(429, "This demo keeps no more of these");
      const givenOn = body.givenOn ?? dayOf(store.now());
      const vaccination = { vaccine: body.vaccine, givenOn, dueOn: dayOf(Date.parse(givenOn) + YEAR) };
      data.vaccinations.set(params.patientId, [...given, vaccination]);
      return vaccination;
    },
    getXray: ({ data, params }) => {
      get(data.visits, params.visitId, "visit");
      return new Response(XRAY, { headers: { "content-type": "image/png" } });
    },
    uploadXray: async ({ data, params, form }) => {
      get(data.visits, params.visitId, "visit");
      const [image] = await filesOf(form, "image");
      return { bytes: image.length, type: checkImage(image), stored: false };
    },
  },

  shelters: {
    listListings: ({ data }) => list(data.listings),
    createListing: (ctx) => {
      const id = `li-${ctx.data.next++}`;
      return keep(ctx, ctx.data.listings, id, { vaccinated: false, ...ctx.body, id });
    },
    uploadPhotos: async ({ data, params, form }) => {
      get(data.listings, params.listingId, "listing");
      const photos = await filesOf(form, "photos");
      photos.forEach(checkImage);
      return { photos: photos.length, bytes: photos.reduce((n, p) => n + p.length, 0), stored: false };
    },
    adopt: (ctx) => {
      const { data, params } = ctx;
      const listing = get(data.listings, params.listingId, "listing");
      const id = data.next++;
      keep(ctx, data.patients, id, { id, name: listing.name, species: listing.species, weightKg: null });
      data.listings.delete(listing.id);
      return { listingId: listing.id, patientId: id, vaccinated: listing.vaccinated ?? false };
    },
  },
};
