import { fileURLToPath } from "node:url";
import { applicationDefault, cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { createApp } from "./app.js";
import { createStore } from "./store.js";
import { createFirebaseRoomStore } from "./firebase-room-store.js";
import { createLlmClient } from "./llm/llm-client.js";

const port = Number(process.env.PORT) || 3000;

const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64
  ? JSON.parse(Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64, "base64").toString("utf8"))
  : null;
const hasFirebaseConfig = Boolean(
  serviceAccount || process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIREBASE_PROJECT_ID,
);
const dataFile = process.env.DATA_FILE || fileURLToPath(new URL("../data/state.json", import.meta.url));
let store;
let rooms;
if (hasFirebaseConfig) {
  const firebaseApp = initializeApp({
    credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
    ...(process.env.FIREBASE_PROJECT_ID || serviceAccount?.project_id
      ? { projectId: process.env.FIREBASE_PROJECT_ID || serviceAccount.project_id }
      : {}),
  });
  rooms = createFirebaseRoomStore({ db: getFirestore(firebaseApp) });
} else {
  store = await createStore(dataFile);
}
// 환경변수 설정으로 메뉴 추천 객체를 만들어 앱에 전달
const llm = createLlmClient();
const app = createApp({ store, rooms, llm });

app.listen(port, () => {
  console.log(`모아씀 서버: http://localhost:${port}`);
  console.log(hasFirebaseConfig ? "데이터베이스: Firebase Firestore" : `데이터 파일: ${dataFile}`);
  if (!hasFirebaseConfig) console.warn("Firebase 미설정: 방 공유 기능은 사용할 수 없습니다.");
});
