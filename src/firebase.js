// Firebase Configuration
export const firebaseConfig = {
  apiKey: "AIzaSyBJkL_SxFNUFQHkVDQeA4pq2Lkgfh7U7As",
  authDomain: "distributer-tracker.firebaseapp.com",
  projectId: "distributer-tracker",
  storageBucket: "distributer-tracker.firebasestorage.app",
  messagingSenderId: "388975582411",
  appId: "1:388975582411:web:8cb7236bd01e251be98f4e",
  measurementId: "G-JS90QSRK4K"
};

// Initialize Firebase (done in main.jsx)
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
