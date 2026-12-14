import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "../server/app.js";
import { getMembersInRecords } from "../server/rules.js";
import { createStore } from "../server/store.js";

test("기록에 있는 사람: 지출의 결제자·부담자와 완료한 송금의 양쪽", () => {
  const names = getMembersInRecords({
    expenses: [{ payer: "민지", participants: ["민지", "서준"] }],
    completedTransfers: [{ from: "하은", to: "민지" }],
  });
  assert.deepEqual([...names].sort(), ["민지", "서준", "하은"]);
  assert.equal(getMembersInRecords({}).size, 0);
});

test("지출이 있어도 새 사람은 추가하고, 기록 없는 사람은 고치거나 뺄 수 있다", async () => {
  const store = await createStore();
  await store.update((s) => ({
    ...s,
    members: ["민지", "서준"],
    expenses: [{
      id: "e1", title: "마트", amount: 10000, category: "식비",
      payer: "민지", participants: ["민지", "서준"], createdAt: "2026-12-14T00:00:00Z",
    }],
  }));
  const server = createApp({ store, llm: null }).listen(0);
  const put = async (members) => {
    const res = await fetch(`http://localhost:${server.address().port}/api/members`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ members }),
    });
    return { status: res.status, body: await res.json() };
  };
  try {
    // 새 사람 추가
    assert.deepEqual((await put(["민지", "서준", "룸메이트 1"])).body, ["민지", "서준", "룸메이트 1"]);
    // 기록 없는 새 사람은 이름을 바꿀 수 있음
    assert.deepEqual((await put(["민지", "서준", "하은"])).body, ["민지", "서준", "하은"]);
    // 기록 있는 사람을 빼거나 이름을 바꾸면 거절
    const removed = await put(["민지", "하은"]);
    assert.equal(removed.status, 409);
    assert.match(removed.body.error, /서준/);
    assert.equal((await put(["민지A", "서준", "하은"])).status, 409);
    // 기록 없는 사람은 뺄 수 있음
    assert.deepEqual((await put(["민지", "서준"])).body, ["민지", "서준"]);
    // 정산은 새 사람이 들어와도 그대로
    await put(["민지", "서준", "하은"]);
    const settlement = await (await fetch(`http://localhost:${server.address().port}/api/settlement`)).json();
    assert.deepEqual(settlement.balances, { 민지: 5000, 서준: -5000, 하은: 0 });
  } finally {
    server.close();
  }
});
