// src/index.js

const express = require("express");
const bodyParser = require("body-parser");
const dotenv = require("dotenv");
const axios = require("axios");
const db = require("./firebase"); // firebase.js should export Firestore db

// Load environment variables from .env file
dotenv.config();

// ---------- WhatsApp send message helper ----------
async function sendWhatsAppMessage(to, text) {
  try {
    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const apiVersion = process.env.WHATSAPP_API_VERSION || "v19.0";

    if (!token || !phoneNumberId) {
      console.warn("⚠️ WhatsApp credentials missing. Skipping send.");
      console.log("To:", to);
      console.log("Text:", text);
      return;
    }

    const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

    const payload = {
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: text },
    };

    const response = await axios.post(url, payload, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });

    console.log("✅ WhatsApp message sent:", response.data);
  } catch (err) {
    console.error(
      "❌ Error sending WhatsApp message:",
      err.response?.data || err.message
    );
  }
}

// ------------------  QUIZ LOGIC  ------------------

async function handleUserMessage(from, text) {
  // from = phone (e.g., "91xxxxxxxxxx")
  // text = user message (string)

  const usersRef = db.collection("users").doc(from);
  const userSnap = await usersRef.get();

  let user = {};
  let reply = "";

  if (!userSnap.exists) {
    // New user
    user = {
      phone: from,
      state: "ASK_SKIN_TYPE",
      created_at: new Date(),
      updated_at: new Date(),
    };
    await usersRef.set(user);

    reply =
      "Hey 💖 I’m your Beauty AI Assistant!\n" +
      "Let’s find the best routine for your skin.\n\n" +
      "Q1️⃣ What is your skin type?\n" +
      "1️⃣ Oily\n2️⃣ Dry\n3️⃣ Combination\n4️⃣ Normal\n5️⃣ Not sure";
    return reply;
  } else {
    user = userSnap.data();
  }

  const state = user.state || "ASK_SKIN_TYPE";
  const trimmed = text.trim();

  if (state === "ASK_SKIN_TYPE") {
    let skinType = "";
    if (trimmed === "1") skinType = "oily";
    else if (trimmed === "2") skinType = "dry";
    else if (trimmed === "3") skinType = "combination";
    else if (trimmed === "4") skinType = "normal";
    else if (trimmed === "5") skinType = "unknown";
    else {
      return (
        "Please choose a valid option for skin type:\n" +
        "1️⃣ Oily\n2️⃣ Dry\n3️⃣ Combination\n4️⃣ Normal\n5️⃣ Not sure"
      );
    }

    await usersRef.update({
      skin_type: skinType,
      state: "ASK_CONCERNS",
      updated_at: new Date(),
    });

    reply =
      "Got it! 📝\n\nQ2️⃣ What are your main skin concerns? You can reply with multiple numbers separated by commas.\n" +
      "1️⃣ Acne / Pimples\n2️⃣ Dark spots / Pigmentation\n3️⃣ Dullness\n4️⃣ Tanning\n5️⃣ Ageing / Fine lines";
    return reply;
  }

  if (state === "ASK_CONCERNS") {
    const parts = trimmed.split(",").map((p) => p.trim());
    const concernMap = {
      "1": "acne",
      "2": "dark_spots",
      "3": "dullness",
      "4": "tanning",
      "5": "ageing",
    };
    const concerns = [];

    for (const p of parts) {
      if (concernMap[p]) concerns.push(concernMap[p]);
    }

    if (concerns.length === 0) {
      return (
        "Please choose at least one valid concern:\n" +
        "1️⃣ Acne / Pimples\n2️⃣ Dark spots / Pigmentation\n3️⃣ Dullness\n4️⃣ Tanning\n5️⃣ Ageing / Fine lines"
      );
    }

    await usersRef.update({
      concerns,
      state: "ASK_AGE",
      updated_at: new Date(),
    });

    reply =
      "Great, thanks! 💡\n\nQ3️⃣ What is your age group?\n" +
      "1️⃣ Below 18\n2️⃣ 18–24\n3️⃣ 25–34\n4️⃣ 35–44\n5️⃣ 45+";
    return reply;
  }

  if (state === "ASK_AGE") {
    let ageGroup = "";
    if (trimmed === "1") ageGroup = "below_18";
    else if (trimmed === "2") ageGroup = "18-24";
    else if (trimmed === "3") ageGroup = "25-34";
    else if (trimmed === "4") ageGroup = "35-44";
    else if (trimmed === "5") ageGroup = "45+";
    else {
      return (
        "Please choose a valid age group:\n" +
        "1️⃣ Below 18\n2️⃣ 18–24\n3️⃣ 25–34\n4️⃣ 35–44\n5️⃣ 45+"
      );
    }

    await usersRef.update({
      age_group: ageGroup,
      state: "ASK_SENSITIVITY",
      updated_at: new Date(),
    });

    reply =
      "Thanks! 🌟\n\nQ4️⃣ Do you have sensitive skin or any known allergies?\n" +
      "1️⃣ Yes\n2️⃣ No\n3️⃣ Not sure";
    return reply;
  }

  if (state === "ASK_SENSITIVITY") {
    let sensitivity = "";
    if (trimmed === "1") sensitivity = "yes";
    else if (trimmed === "2") sensitivity = "no";
    else if (trimmed === "3") sensitivity = "not_sure";
    else {
      return "Please reply with:\n1️⃣ Yes\n2️⃣ No\n3️⃣ Not sure";
    }

    await usersRef.update({
      sensitivity,
      state: "DONE",
      updated_at: new Date(),
    });

    // Fetch final user data to summarize
    const finalSnap = await usersRef.get();
    const finalUser = finalSnap.data();

    reply =
      "Amazing, thank you! 💖 Here’s your profile summary:\n\n" +
      `• Skin type: ${finalUser.skin_type}\n` +
      `• Concerns: ${finalUser.concerns.join(", ")}\n` +
      `• Age group: ${finalUser.age_group}\n` +
      `• Sensitivity: ${finalUser.sensitivity}\n\n` +
      "Next, I’ll generate a personalized morning & night routine for you (with products from this brand). ✨";

    return reply;
  }

  // If state is DONE or unknown
  reply =
    "You already have a saved profile ✅\n" +
    "Reply:\n" +
    "1️⃣ to restart the quiz\n" +
    "2️⃣ to get product recommendations (coming soon)";
  return reply;
}

// ------------------  EXPRESS APP  ------------------

const app = express();
const PORT = process.env.PORT || 3000;

// Parse incoming JSON
app.use(bodyParser.json());

// Simple health check route
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", message: "Server is running ✅" });
});

// (Optional) Debug route to check env token
app.get("/debug/env", (req, res) => {
  res.json({
    WHATSAPP_VERIFY_TOKEN: process.env.WHATSAPP_VERIFY_TOKEN || null,
  });
});

// Webhook route: works for curl (local) and WhatsApp
app.post("/webhook/whatsapp", async (req, res) => {
  try {
    console.log("📩 Incoming webhook:");
    console.log(JSON.stringify(req.body, null, 2));

    // 1) Local test mode: { from: "...", text: "..." }
    if (req.body.from && req.body.text) {
      const from = req.body.from;
      const text = req.body.text;

      const replyText = await handleUserMessage(from, text);
      console.log("💬 Reply (local):", replyText);

      return res.status(200).json({ reply: replyText });
    }

    // 2) WhatsApp Cloud API format
    const entry = req.body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const messages = value?.messages;

    if (!messages || messages.length === 0) {
      return res.sendStatus(200);
    }

    const msg = messages[0];
    const from = msg.from; // user's WhatsApp number
    const text = msg.text?.body || "";

    const replyText = await handleUserMessage(from, text);
    console.log("💬 Reply for WhatsApp:", replyText);

    // Send reply to user on WhatsApp
    await sendWhatsAppMessage(from, replyText);

    return res.sendStatus(200);
  } catch (err) {
    console.error("❌ Error in /webhook/whatsapp:", err);
    return res.sendStatus(500);
  }
});

// Webhook verification (for Meta)
app.get("/webhook/whatsapp", (req, res) => {
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;

  console.log("🔍 Incoming VERIFY request");
  console.log("env token =", verifyToken);
  console.log("query =", req.query);

  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode && token && mode === "subscribe" && token === verifyToken) {
    console.log("✅ Webhook verified with Meta");
    res.status(200).send(challenge);
  } else {
    console.log("❌ Webhook verification failed");
    res.sendStatus(403);
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server is running on http://localhost:${PORT}`);
});
