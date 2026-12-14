import { DAY_MS } from "./rules.js";
import { createDefaultState } from "./store.js";

// 12월 15일 기준으로 구매일과 소비기한을 맞춤
const DEMO_DATE = "2026-12-15";
const DEMO_TIMESTAMP = `${DEMO_DATE}T12:00:00+09:00`;

function expirationDateAfter(days) {
  const start = Date.parse(`${DEMO_DATE}T00:00:00Z`);
  return new Date(start + days * DAY_MS).toISOString().slice(0, 10);
}

export function createDemoState() {
  const state = createDefaultState();
  const members = ["도윤", "준석", "지훈"];
  const timestamp = new Date(DEMO_TIMESTAMP).toISOString();
  const expenses = [
    { id: "demo-utilities", title: "전기, 수도 요금", amount: 39000, category: "공과금", payer: "도윤" },
    { id: "demo-groceries", title: "주말 마트 장보기", amount: 51000, category: "장보기", payer: "준석" },
    { id: "demo-rent", title: "월세", amount: 420000, category: "월세", payer: "지훈" },
  ].map((expense) => ({
    ...expense,
    participants: [...members],
    groceryItems: [],
    createdAt: timestamp,
  }));

  const fridgeItems = [
    { id: "demo-tomato", name: "토마토", owner: "", storageType: "refrigerated", days: 1 },
    { id: "demo-eggs", name: "달걀", owner: "", storageType: "refrigerated", days: 2 },
    { id: "demo-yogurt", name: "플레인 요거트", owner: "도윤", storageType: "refrigerated", days: 7 },
    { id: "demo-pasta", name: "스파게티 면", owner: "준석", storageType: "room-temperature", days: 30 },
  ].map(({ days, ...item }) => ({
    ...item,
    expirationDate: expirationDateAfter(days),
    purchasedAt: timestamp,
    expenseId: "",
    status: "available",
  }));

  return {
    ...state,
    members,
    categories: [...state.categories, "장보기"],
    expenses,
    fridgeItems,
  };
}
