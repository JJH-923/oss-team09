import { randomInt } from "node:crypto";
import { createDefaultState } from "./store.js";

const ROOM_CODE_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_PATTERN = /^[A-Z0-9]{6}$/;

export function createFirebaseRoomStore({ db }) {
  const rooms = db.collection("rooms");

  return {
    async createRoom(initialState = createDefaultState()) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const code = Array.from({ length: 6 }, () =>
          ROOM_CODE_CHARACTERS[randomInt(ROOM_CODE_CHARACTERS.length)],
        ).join("");
        const reference = rooms.doc(code);
        const created = await db.runTransaction(async (transaction) => {
          const snapshot = await transaction.get(reference);
          if (snapshot.exists) return false;
          transaction.create(reference, {
            state: initialState,
            version: 0,
            createdAt: new Date().toISOString(),
          });
          return true;
        });
        if (created) return { code };
      }
      throw new Error("방 코드를 만들지 못했습니다. 다시 시도해 주세요.");
    },

    async hasRoom(code) {
      if (!ROOM_CODE_PATTERN.test(code)) return false;
      const snapshot = await rooms.doc(code).get();
      return snapshot.exists;
    },

    async loadStore(code) {
      if (!ROOM_CODE_PATTERN.test(code)) return null;
      const reference = rooms.doc(code);
      const initial = await reference.get();
      if (!initial.exists) return null;
      let state = initial.get("state");

      return {
        get: () => structuredClone(state),
        async update(updater) {
          const next = await db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(reference);
            if (!snapshot.exists) throw new Error("Firebase 방 데이터를 찾을 수 없습니다.");
            const data = snapshot.data();
            const updatedState = updater(structuredClone(data.state));
            transaction.update(reference, {
              state: updatedState,
              version: (data.version ?? 0) + 1,
            });
            return updatedState;
          }, { maxAttempts: 10 });
          state = next;
          return structuredClone(state);
        },
      };
    },
  };
}
