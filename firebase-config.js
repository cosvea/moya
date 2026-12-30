// Firebase 콘솔 → 프로젝트 설정 → 일반 → 내 앱(웹)의 firebaseConfig 값을 넣는 곳이에요.
// 이 값은 공개돼도 괜찮아요. 데이터는 firestore.rules 가 지켜요.
export const firebaseConfig = {
  apiKey: "AIzaSyA-RjxjoeXqON4kX8ECpRxga7-SqxvsXYA",
  authDomain: "moya-9ce6d.firebaseapp.com",
  projectId: "moya-9ce6d",
  storageBucket: "moya-9ce6d.firebasestorage.app",
  messagingSenderId: "353465303232",
  appId: "1:353465303232:web:33dac1c8e995425f522d25"
};
// 웹 푸시 공개 키 (클라우드 메시징 → 웹 푸시 인증서)
export const vapidKey = "BK2mt5N5YSmvKSt9Gdr3Jm2bbhXfh0AgmatLYH7u9aHolHp0EV5r_CeNnmTT31R3TPLbMapnyiTf5HVM9Qc1XYE";
