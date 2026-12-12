import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApp } from "../server/app.js";
import { createFirebaseRoomStore } from "../server/firebase-room-store.js";

const rows = new Map();
let transactionQueue = Promise.resolve();
const db = {
  collection(name) {
    assert.equal(name, "rooms");
    return {
      doc(id) {
        return {
          id,
          async get() {
            const row = rows.get(id);
            return {
              exists: Boolean(row),
              data: () => structuredClone(row),
              get: (field) => structuredClone(row?.[field]),
            };
          },
        };
      },
    };
  },
  runTransaction(work) {
    const run = transactionQueue.then(() => work({
      get: (reference) => reference.get(),
      create(reference, data) {
        if (rows.has(reference.id)) throw new Error("Document already exists");
        rows.set(reference.id, structuredClone(data));
      },
      update(reference, data) {
        rows.set(reference.id, { ...rows.get(reference.id), ...structuredClone(data) });
      },
    }));
    transactionQueue = run.catch(() => {});
    return run;
  },
};
const rooms = createFirebaseRoomStore({ db });

let server;
let base;

before(() => {
  server = createApp({ rooms }).listen(0);
  base = `http://localhost:${server.address().port}/api`;
});

after(() => server.close());

async function call(method, path, { code, body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(code ? { "X-Room-Code": code } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    body: response.status === 204 ? null : await response.json(),
  };
}

test("방마다 데이터가 분리되고 동시 변경도 모두 저장된다", async () => {
  const firstRoom = await call("POST", "/rooms");
  const secondRoom = await call("POST", "/rooms");
  assert.equal(firstRoom.status, 201);
  assert.equal(secondRoom.status, 201);
  assert.notEqual(firstRoom.body.code, secondRoom.body.code);

  const createExpense = (title) => call("POST", "/expenses", {
    code: firstRoom.body.code,
    body: { title, amount: 100, payer: "나", participants: ["나"] },
  });
  const responses = await Promise.all([createExpense("첫 번째"), createExpense("두 번째")]);
  assert.deepEqual(responses.map((response) => response.status), [201, 201]);

  const firstState = await call("GET", "/state", { code: firstRoom.body.code });
  const secondState = await call("GET", "/state", { code: secondRoom.body.code });
  assert.deepEqual(firstState.body.expenses.map((expense) => expense.title), ["첫 번째", "두 번째"]);
  assert.deepEqual(secondState.body.expenses, []);
});

test("Firebase 모드의 데이터 API는 유효한 방 코드를 요구한다", async () => {
  assert.equal((await call("GET", "/state")).status, 400);
  assert.equal((await call("GET", "/state", { code: "ABC123" })).status, 404);
});
