import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCUZ7RlgqWLzllu3rTl_fHO7svBSH1vnoI",
  authDomain: "wcchatt.firebaseapp.com",
  projectId: "wcchatt",
  storageBucket: "wcchatt.firebasestorage.app",
  messagingSenderId: "738399039756",
  appId: "1:738399039756:web:6f3c58d8c66b7918485929",
  measurementId: "G-JBG2JQ9HKF"
};

// Initialize Firebase
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

export { auth, db, storage };
