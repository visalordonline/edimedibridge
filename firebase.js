import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyBWEnSNdfD80bIaFv4kMx4xfohhYI4GlNc",
  authDomain: "fastme-e5af5.firebaseapp.com",
  projectId: "fastme-e5af5",
  storageBucket: "fastme-e5af5.firebasestorage.app",
  messagingSenderId: "386224221282",
  appId: "1:386224221282:web:4eb2097e5ed0f10603353b",
  measurementId: "G-0XF85J0BD2"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
