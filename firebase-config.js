export const firebaseConfig = {
  apiKey: "REPLACE_WITH_FIREBASE_API_KEY",
  authDomain: "REPLACE_WITH_PROJECT_ID.firebaseapp.com",
  databaseURL: "https://REPLACE_WITH_PROJECT_ID-default-rtdb.firebaseio.com",
  projectId: "REPLACE_WITH_PROJECT_ID",
  storageBucket: "REPLACE_WITH_PROJECT_ID.appspot.com",
  appId: "REPLACE_WITH_FIREBASE_APP_ID"
};

export const adminUid = "REPLACE_WITH_ADMIN_UID";

export const storeWhatsAppNumber = "+62 895-3660-05623";

export const firebaseConfigured =
  Object.values(firebaseConfig).every(value =>
    typeof value === "string" && value.length > 0 && !value.includes("REPLACE_WITH")
  ) &&
  firebaseConfig.databaseURL.startsWith("https://") &&
  adminUid.length > 0 && !adminUid.includes("REPLACE_WITH");
