// src/firebase.js
const admin = require("firebase-admin");
const path = require("path");

// Path to your service account file
const serviceAccountPath = path.join(__dirname, "..", "firebase-service-account.json");

// Initialize app only once
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(require(serviceAccountPath)),
  });
}

const db = admin.firestore();

module.exports = db;
