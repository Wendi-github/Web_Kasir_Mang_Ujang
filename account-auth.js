import { adminUid, firebaseConfig, firebaseConfigured, storeWhatsAppNumber } from "./firebase-config.js";

const byId = id => document.getElementById(id);
const accountModal = byId("accountModal");
const LOCAL_ADMIN_KEY = "nusa-kasir-local-admin-v1";
const LOCAL_ADMIN_SESSION_KEY = "nusa-kasir-local-admin-session-v1";
let auth = null;
let database = null;
let storage = null;
let authSdk = null;
let databaseSdk = null;
let storageSdk = null;
let currentUser = null;
let rejectionMessage = "";
let workspaceSaveQueue = Promise.resolve();
let localAuthMode = false;
let localAdminAccount = null;
let localAuthSetupMode = false;

function updateSyncStatus(message, failed = false) {
  byId("accountSyncStatus").textContent = message;
  byId("accountSyncStatus").classList.toggle("sync-error", failed);
}

function setAccount(user) {
  const name = user?.displayName || user?.email?.split("@")[0] || "Admin";
  const initial = name.trim().charAt(0).toLocaleUpperCase("id-ID") || "A";
  byId("accountName").textContent = user ? name : "Belum masuk";
  byId("accountStatus").textContent = user
    ? user.localOnly ? "Admin lokal" : "Admin terverifikasi"
    : "Menu publik tersedia";
  byId("accountAvatar").textContent = initial;
  byId("topAccountButton").textContent = initial;
  byId("customerPreviewButton").hidden = !user;
  byId("modalAccountName").textContent = user ? name : "Belum masuk";
  byId("modalAccountEmail").textContent = user?.email || "Login khusus admin toko";
  byId("modalAccountAvatar").textContent = initial;
  byId("storageStatusText").textContent = user
    ? user.localOnly ? "Data tersimpan di browser ini" : "Data tersimpan di Firebase"
    : "Masuk sebagai admin untuk mengelola toko";
  byId("emailPasswordForm").hidden = Boolean(user);
  byId("accountSecuritySettings").hidden = !user;
  byId("signOutButton").hidden = !user;
  byId("resetFirebasePasswordButton").hidden = localAuthMode || Boolean(user);
  byId("resetLocalAccountButton").hidden = !localAuthMode || Boolean(user) || !localAdminAccount;
  byId("accountModalTitle").textContent = user ? "Keamanan akun admin" : "Masuk ke Admin Kasir";
  byId("accountSetupNote").textContent = user?.localOnly
    ? "Login lokal hanya berlaku di browser ini dan bukan perlindungan untuk situs online."
    : user
      ? "Email akun dan kata sandi dilindungi Firebase Authentication. Email baru perlu diverifikasi."
      : localAuthMode
        ? localAuthSetupMode
          ? "Buat akun lokal untuk browser ini. Jangan gunakan akun ini sebagai perlindungan admin online."
          : "Masuk dengan email dan kata sandi admin lokal yang dibuat di browser ini."
        : "Gunakan email dan kata sandi admin yang dibuat di Firebase Console. Pendaftaran publik dinonaktifkan.";
  byId("emailChangePassword").value = "";
  byId("newAdminEmail").value = "";
  byId("passwordChangeCurrent").value = "";
  byId("newAdminPassword").value = "";
  byId("confirmAdminPassword").value = "";
  window.dispatchEvent(new CustomEvent("nusa-account-changed", { detail: { name: user ? name : "Kasir" } }));
}

function friendlyAuthError(error) {
  const messages = {
    "auth/invalid-credential": "Email atau kata sandi admin salah.",
    "auth/user-not-found": "Email atau kata sandi admin salah.",
    "auth/wrong-password": "Email atau kata sandi admin salah.",
    "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi nanti.",
    "auth/network-request-failed": "Tidak dapat terhubung. Periksa koneksi internet.",
    "auth/email-already-in-use": "Email tersebut sudah digunakan.",
    "auth/invalid-email": "Format email tidak valid.",
    "auth/requires-recent-login": "Masuk ulang untuk melakukan perubahan keamanan.",
    "auth/weak-password": "Kata sandi harus terdiri dari minimal 8 karakter.",
    "auth/operation-not-allowed": "Penyedia email/kata sandi belum diaktifkan di Firebase.",
    "auth/unauthorized-domain": "Domain web belum diizinkan pada pengaturan Firebase Authentication."
  };
  return messages[error?.code] || error?.message || "Permintaan gagal. Coba lagi.";
}

function readLocalAdminAccount() {
  const raw = localStorage.getItem(LOCAL_ADMIN_KEY);
  if (!raw) return null;
  let account;
  try {
    account = JSON.parse(raw);
  } catch {
    throw new Error("Data akun lokal rusak. Hapus akun lokal lalu buat ulang.");
  }
  if (!account || account.version !== 1 ||
      typeof account.email !== "string" ||
      typeof account.salt !== "string" ||
      typeof account.passwordHash !== "string" ||
      !Number.isInteger(account.iterations) ||
      account.iterations < 100000 || account.iterations > 500000) {
    throw new Error("Data akun lokal tidak valid. Hapus akun lokal lalu buat ulang.");
  }
  return account;
}

function bytesToBase64(bytes) {
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""));
}

async function hashLocalPassword(password, salt, iterations) {
  if (!crypto.subtle) throw new Error("Browser ini tidak mendukung penyimpanan kata sandi lokal. Gunakan localhost atau HTTPS.");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt,
    iterations,
    hash: "SHA-256"
  }, key, 256);
  return bytesToBase64(new Uint8Array(bits));
}

async function makeLocalAdminAccount(email, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltBase64 = bytesToBase64(salt);
  const iterations = 180000;
  return {
    version: 1,
    email: email.trim().toLocaleLowerCase("id-ID"),
    salt: saltBase64,
    passwordHash: await hashLocalPassword(password, salt, iterations),
    iterations
  };
}

async function verifyLocalPassword(account, password) {
  const salt = Uint8Array.from(atob(account.salt), character => character.charCodeAt(0));
  const hash = await hashLocalPassword(password, salt, account.iterations);
  return hash === account.passwordHash;
}

function updateLocalAuthForm() {
  localAdminAccount = readLocalAdminAccount();
  localAuthSetupMode = !localAdminAccount;
  byId("resetFirebasePasswordButton").hidden = true;
  byId("authPasswordConfirmLabel").hidden = !localAuthSetupMode;
  byId("authPasswordConfirm").disabled = !localAuthSetupMode;
  byId("authPasswordConfirm").required = localAuthSetupMode;
  byId("emailPasswordSubmit").textContent = localAuthSetupMode ? "Buat akun admin lokal" : "Masuk";
  byId("resetLocalAccountButton").hidden = !localAdminAccount;
  byId("authGateSignIn").disabled = false;
  byId("authGateNote").textContent = "Mode lokal tersimpan di browser ini saja; bukan perlindungan untuk admin online.";
  byId("accountSetupNote").textContent = localAuthSetupMode
    ? "Buat akun lokal untuk browser ini. Jangan gunakan akun ini sebagai perlindungan admin online."
    : "Masuk dengan email dan kata sandi admin lokal yang dibuat di browser ini.";
  byId("changeEmailButton").textContent = "Perbarui email lokal";
  byId("changePasswordButton").textContent = "Perbarui kata sandi lokal";
}

function resetLocalAdminAccount() {
  if (!localAuthMode || !localAdminAccount) return;
  const confirmed = window.confirm(
    "Atur ulang akun lokal pada browser ini? Kata sandi lama akan dihapus, tetapi data kasir tetap ada. Mode ini bukan keamanan untuk situs online."
  );
  if (!confirmed) return;
  localStorage.removeItem(LOCAL_ADMIN_KEY);
  sessionStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
  localAdminAccount = null;
  currentUser = null;
  updateLocalAuthForm();
  byId("authPassword").value = "";
  byId("authPasswordConfirm").value = "";
  byId("accountModalTitle").textContent = "Buat ulang akun lokal";
  updateSyncStatus("Akun lokal diatur ulang. Data kasir tetap tersimpan di browser ini.");
}

async function requestFirebasePasswordReset() {
  const emailInput = byId("authEmail");
  if (!emailInput.value.trim() || !emailInput.checkValidity()) {
    emailInput.reportValidity();
    return;
  }
  const button = byId("resetFirebasePasswordButton");
  button.disabled = true;
  button.textContent = "Mengirim tautan reset...";
  try {
    if (!auth || !authSdk) {
      throw new Error("Firebase belum siap. Muat ulang halaman dan coba lagi.");
    }
    await authSdk.sendPasswordResetEmail(auth, emailInput.value.trim());
    const message = "Jika email ini terdaftar sebagai admin, tautan reset akan dikirim. Periksa Inbox dan Spam.";
    byId("accountSetupNote").textContent = message;
    updateSyncStatus(message);
  } catch (error) {
    console.error("Firebase password reset request failed:", error);
    const message = error?.code === "auth/user-not-found"
      ? "Email itu tidak ditemukan pada Authentication > Users di Firebase. Periksa alamat email akun admin."
      : friendlyAuthError(error);
    byId("accountSetupNote").textContent = message;
    updateSyncStatus(message, true);
  } finally {
    button.disabled = false;
    button.textContent = "Lupa kata sandi? Kirim tautan reset";
  }
}

function setBusy(form, busy, idleLabel) {
  const button = form.querySelector('button[type="submit"]');
  button.disabled = busy;
  button.textContent = busy ? "Memproses..." : idleLabel;
}

function productMap(products) {
  return Object.fromEntries(products.map(product => [product.id, product]));
}

function findLegacyWorkspace(email) {
  const rawAccounts = localStorage.getItem("nusa-kasir-local-accounts-v1");
  if (!rawAccounts) {
    const legacy = localStorage.getItem("nusa-kasir-v1");
    if (!legacy) return null;
    try {
      return JSON.parse(legacy);
    } catch {
      throw new Error("Data kasir lokal lama rusak. Data tetap tersimpan dan tidak diubah.");
    }
  }
  let accounts;
  try {
    accounts = JSON.parse(rawAccounts);
  } catch {
    throw new Error("Daftar profil lokal lama rusak. Data tetap tersimpan dan tidak diubah.");
  }
  if (!Array.isArray(accounts)) {
    throw new Error("Daftar profil lokal lama tidak valid. Data tetap tersimpan dan tidak diubah.");
  }
  const localAccount = accounts.find(entry =>
    entry && typeof entry.email === "string" && entry.email.toLocaleLowerCase("id-ID") === email.toLocaleLowerCase("id-ID") &&
    typeof entry.uid === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(entry.uid)
  );
  if (!localAccount) return null;
  const rawWorkspace = localStorage.getItem(`nusa-kasir-local-workspace-v1-${localAccount.uid}`);
  if (!rawWorkspace) return null;
  try {
    return JSON.parse(rawWorkspace);
  } catch {
    throw new Error("Data kasir lokal lama tidak dapat dibaca. Data tetap tersimpan dan tidak diubah.");
  }
}

async function writeWorkspace(state) {
  if (!database || !currentUser || currentUser.uid !== adminUid) {
    throw new Error("Sesi admin tidak aktif; perubahan tidak dapat disimpan.");
  }
  await databaseSdk.update(databaseSdk.ref(database), {
    adminWorkspace: state,
    publicProducts: productMap(state.products)
  });
}

function queueWorkspaceWrite(state) {
  const snapshot = structuredClone(state);
  workspaceSaveQueue = workspaceSaveQueue.catch(() => undefined).then(() => writeWorkspace(snapshot));
  return workspaceSaveQueue;
}

async function openAdminWorkspace(user) {
  const workspaceSnapshot = await databaseSdk.get(databaseSdk.ref(database, "adminWorkspace"));
  const workspace = workspaceSnapshot.exists()
    ? workspaceSnapshot.val()
    : findLegacyWorkspace(user.email || "") || window.NusaKasir.createFreshWorkspace();
  if (!window.NusaKasir.loadWorkspace(workspace, user.uid)) {
    throw new Error("Data workspace Firebase tidak valid. Data lama tidak diubah.");
  }
  currentUser = user;
  await writeWorkspace(window.NusaKasir.getWorkspace());
  setAccount(user);
  accountModal.hidden = true;
  byId("authGate").hidden = true;
  byId("customerStore").hidden = true;
  document.documentElement.classList.add("local-workspace-ready");
  updateSyncStatus("Admin terverifikasi · data tersinkron ke Firebase.");
}

async function rejectAdminSession(message) {
  rejectionMessage = message;
  await authSdk.signOut(auth);
}

function setSignedOutState() {
  currentUser = null;
  window.NusaKasir.setCustomerCatalogManagementEnabled(false);
  document.documentElement.classList.remove("local-workspace-ready");
  byId("authGate").hidden = false;
  byId("customerStore").hidden = true;
  document.body.classList.remove("customer-mode");
  accountModal.hidden = true;
  if (localAuthMode) {
    try {
      updateLocalAuthForm();
    } catch (error) {
      byId("authGateNote").textContent = error.message;
      byId("emailPasswordSubmit").disabled = true;
      updateSyncStatus(error.message, true);
    }
  }
  window.dispatchEvent(new CustomEvent("nusa-account-loading"));
  setAccount(null);
  if (rejectionMessage) byId("authGateNote").textContent = rejectionMessage;
  updateSyncStatus(rejectionMessage || "Masuk dengan akun admin untuk mengelola toko.", Boolean(rejectionMessage));
  rejectionMessage = "";
}

function openLocalWorkspace(account) {
  if (!window.NusaKasir.loadLocalWorkspace()) {
    updateSyncStatus("Data kasir lokal tidak bisa dibuka. Data lama tetap tersimpan.", true);
    return false;
  }
  const user = {
    uid: "local-browser-admin",
    email: account.email,
    displayName: account.email.split("@")[0],
    localOnly: true
  };
  currentUser = user;
  sessionStorage.setItem(LOCAL_ADMIN_SESSION_KEY, "active");
  setAccount(user);
  accountModal.hidden = true;
  byId("authGate").hidden = true;
  byId("customerStore").hidden = true;
  document.body.classList.remove("customer-mode");
  document.documentElement.classList.add("local-workspace-ready");
  updateSyncStatus("Admin lokal masuk. Data hanya tersimpan di browser ini.");
  return true;
}

async function signInLocally() {
  const form = byId("emailPasswordForm");
  const idleLabel = localAuthSetupMode ? "Buat akun admin lokal" : "Masuk";
  setBusy(form, true, idleLabel);
  try {
    const email = byId("authEmail").value.trim().toLocaleLowerCase("id-ID");
    const password = byId("authPassword").value;
    const account = readLocalAdminAccount();
    if (!account) {
      if (password !== byId("authPasswordConfirm").value) {
        throw new Error("Kata sandi dan konfirmasinya tidak sama.");
      }
      const newAccount = await makeLocalAdminAccount(email, password);
      localStorage.setItem(LOCAL_ADMIN_KEY, JSON.stringify(newAccount));
      updateLocalAuthForm();
      byId("authPassword").value = "";
      byId("authPasswordConfirm").value = "";
      if (!openLocalWorkspace(newAccount)) {
        throw new Error("Data kasir lokal tidak bisa dibuka. Data lama tetap tersimpan.");
      }
      return;
    }
    if (email !== account.email || !await verifyLocalPassword(account, password)) {
      throw new Error("Email atau kata sandi admin salah.");
    }
    byId("authPassword").value = "";
    if (!openLocalWorkspace(account)) {
      throw new Error("Data kasir lokal tidak bisa dibuka. Data lama tetap tersimpan.");
    }
  } catch (error) {
    console.error("Local admin sign-in failed:", error);
    byId("accountSetupNote").textContent = error.message;
    updateSyncStatus(error.message, true);
  } finally {
    setBusy(form, false, localAuthSetupMode ? "Buat akun admin lokal" : "Masuk");
  }
}

async function handleAuthState(user) {
  if (!user) {
    setSignedOutState();
    return;
  }
  if (user.uid !== adminUid) {
    await rejectAdminSession("Akun ini tidak terdaftar sebagai admin toko.");
    return;
  }
  if (!user.emailVerified) {
    try {
      await authSdk.sendEmailVerification(user);
      await rejectAdminSession("Verifikasi alamat email admin dari tautan yang dikirim, lalu masuk kembali.");
    } catch (error) {
      console.error("Admin email verification failed:", error);
      await rejectAdminSession(`Email admin belum terverifikasi: ${friendlyAuthError(error)}`);
    }
    return;
  }
  try {
    await openAdminWorkspace(user);
  } catch (error) {
    console.error("Could not open the secured admin workspace:", error);
    await rejectAdminSession(`Workspace admin gagal dibuka: ${friendlyAuthError(error)}`);
  }
}

async function signInAsAdmin(event) {
  event.preventDefault();
  if (localAuthMode) {
    await signInLocally();
    return;
  }
  if (!auth) {
    updateSyncStatus("Firebase belum dikonfigurasi. Ikuti langkah setup pada README.", true);
    return;
  }
  const form = byId("emailPasswordForm");
  setBusy(form, true, "Masuk");
  try {
    await authSdk.signInWithEmailAndPassword(auth, byId("authEmail").value.trim(), byId("authPassword").value);
    byId("authPassword").value = "";
  } catch (error) {
    console.error("Admin sign-in failed:", error);
    const message = friendlyAuthError(error);
    byId("accountSetupNote").textContent = message;
    updateSyncStatus(message, true);
  } finally {
    setBusy(form, false, "Masuk");
  }
}

async function changeAdminEmail(event) {
  event.preventDefault();
  if (!currentUser) return;
  const form = byId("emailChangeForm");
  const idleLabel = currentUser.localOnly ? "Perbarui email lokal" : "Kirim verifikasi email";
  setBusy(form, true, idleLabel);
  try {
    const password = byId("emailChangePassword").value;
    const email = byId("newAdminEmail").value.trim().toLocaleLowerCase("id-ID");
    if (currentUser.localOnly) {
      const account = readLocalAdminAccount();
      if (account.email !== currentUser.email || !await verifyLocalPassword(account, password)) {
        throw new Error("Kata sandi saat ini salah.");
      }
      account.email = email;
      localStorage.setItem(LOCAL_ADMIN_KEY, JSON.stringify(account));
      localAdminAccount = account;
      currentUser.email = email;
      currentUser.displayName = email.split("@")[0];
      form.reset();
      setAccount(currentUser);
      updateSyncStatus(`Email lokal diperbarui menjadi ${email}.`);
      return;
    }
    const credential = authSdk.EmailAuthProvider.credential(currentUser.email, password);
    await authSdk.reauthenticateWithCredential(currentUser, credential);
    await authSdk.verifyBeforeUpdateEmail(currentUser, email);
    form.reset();
    updateSyncStatus(`Tautan verifikasi dikirim ke ${email}. Email admin berubah setelah tautan dibuka.`);
  } catch (error) {
    console.error("Admin email update failed:", error);
    updateSyncStatus(`Email belum dapat diubah: ${currentUser.localOnly ? error.message : friendlyAuthError(error)}`, true);
  } finally {
    setBusy(form, false, idleLabel);
  }
}

async function changeAdminPassword(event) {
  event.preventDefault();
  if (!currentUser) return;
  const form = byId("passwordChangeForm");
  const newPassword = byId("newAdminPassword").value;
  if (newPassword !== byId("confirmAdminPassword").value) {
    updateSyncStatus("Kata sandi baru dan pengulangannya tidak sama.", true);
    byId("confirmAdminPassword").focus();
    return;
  }
  const idleLabel = currentUser.localOnly ? "Perbarui kata sandi lokal" : "Perbarui kata sandi";
  setBusy(form, true, idleLabel);
  try {
    if (currentUser.localOnly) {
      const account = readLocalAdminAccount();
      if (account.email !== currentUser.email ||
          !await verifyLocalPassword(account, byId("passwordChangeCurrent").value)) {
        throw new Error("Kata sandi saat ini salah.");
      }
      const updatedAccount = await makeLocalAdminAccount(account.email, newPassword);
      localStorage.setItem(LOCAL_ADMIN_KEY, JSON.stringify(updatedAccount));
      localAdminAccount = updatedAccount;
      form.reset();
      updateSyncStatus("Kata sandi lokal berhasil diperbarui.");
      return;
    }
    const credential = authSdk.EmailAuthProvider.credential(
      currentUser.email,
      byId("passwordChangeCurrent").value
    );
    await authSdk.reauthenticateWithCredential(currentUser, credential);
    await authSdk.updatePassword(currentUser, newPassword);
    form.reset();
    updateSyncStatus("Kata sandi admin berhasil diperbarui.");
  } catch (error) {
    console.error("Admin password update failed:", error);
    updateSyncStatus(`Kata sandi belum dapat diubah: ${currentUser.localOnly ? error.message : friendlyAuthError(error)}`, true);
  } finally {
    setBusy(form, false, idleLabel);
  }
}

async function uploadProductImage(file, productId) {
  if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size <= 0 || file.size > 4 * 1024 * 1024) {
    throw new Error("Pilih foto JPG, PNG, atau WebP dengan ukuran maksimal 4 MB.");
  }
  if (typeof productId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(productId)) {
    throw new Error("ID produk tidak valid untuk unggah foto.");
  }
  if (currentUser?.localOnly || localAuthMode) {
    return window.NusaKasir.storeLocalProductImage(file, productId);
  }
  if (!currentUser || currentUser.uid !== adminUid || !storage) {
    throw new Error("Masuk sebagai admin sebelum mengunggah foto produk.");
  }
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type];
  const imageRef = storageSdk.ref(storage, `products/${productId}/cover-${Date.now()}.${extension}`);
  await storageSdk.uploadBytes(imageRef, file, {
    contentType: file.type,
    cacheControl: "public,max-age=3600"
  });
  return {
    imageUrl: await storageSdk.getDownloadURL(imageRef),
    imagePath: imageRef.fullPath
  };
}

async function deleteProductImage(imagePath) {
  if (currentUser?.localOnly || localAuthMode) {
    if (imagePath.startsWith("local-")) {
      await window.NusaKasir.deleteLocalProductImage(imagePath);
      return;
    }
    throw new Error("Foto lama tersimpan di Firebase dan tidak dapat dihapus dari mode lokal.");
  }
  if (!currentUser || currentUser.uid !== adminUid || !storage ||
      typeof imagePath !== "string" || !imagePath.startsWith("products/")) {
    throw new Error("Foto produk tidak dapat dihapus tanpa akses admin.");
  }
  try {
    await storageSdk.deleteObject(storageSdk.ref(storage, imagePath));
  } catch (error) {
    if (error.code !== "storage/object-not-found") throw error;
  }
}

function showCustomerMode() {
  window.NusaKasir.setCustomerCatalogManagementEnabled(true);
  document.body.classList.add("customer-mode");
  byId("authGate").hidden = true;
  byId("customerStore").hidden = false;
  accountModal.hidden = true;
  window.scrollTo(0, 0);
  window.NusaKasir.openCustomerStore();
}

async function initializeFirebase() {
  byId("authGateSignIn").addEventListener("click", () => { accountModal.hidden = false; });
  byId("customerModeButton").addEventListener("click", showCustomerMode);
  byId("customerPreviewButton").addEventListener("click", () => {
    if (currentUser) showCustomerMode();
  });
  byId("customerBackToGate").addEventListener("click", () => {
    const adminSignedIn = Boolean(currentUser);
    byId("customerStore").hidden = true;
    document.body.classList.remove("customer-mode");
    window.NusaKasir.setCustomerCatalogManagementEnabled(false);
    byId("authGate").hidden = adminSignedIn;
    document.documentElement.classList.toggle("local-workspace-ready", adminSignedIn);
    window.scrollTo(0, 0);
  });
  byId("accountButton").addEventListener("click", () => { accountModal.hidden = false; });
  byId("topAccountButton").addEventListener("click", () => { accountModal.hidden = false; });
  document.querySelectorAll("[data-close-account]").forEach(button => button.addEventListener("click", () => {
    accountModal.hidden = true;
  }));
  byId("emailPasswordForm").addEventListener("submit", signInAsAdmin);
  byId("resetFirebasePasswordButton").addEventListener("click", requestFirebasePasswordReset);
  byId("resetLocalAccountButton").addEventListener("click", resetLocalAdminAccount);
  byId("emailChangeForm").addEventListener("submit", changeAdminEmail);
  byId("passwordChangeForm").addEventListener("submit", changeAdminPassword);
  byId("signOutButton").addEventListener("click", async () => {
    if (currentUser?.localOnly) {
      sessionStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
      setSignedOutState();
      return;
    }
    if (!auth) return;
    try {
      await workspaceSaveQueue;
      await authSdk.signOut(auth);
    } catch (error) {
      console.error("Admin sign-out could not complete after workspace sync:", error);
      updateSyncStatus(`Keluar dibatalkan karena data belum tersinkron: ${friendlyAuthError(error)}`, true);
    }
  });
  window.NusaKasir.uploadProductImage = uploadProductImage;
  window.NusaKasir.deleteProductImage = deleteProductImage;
  window.NusaKasir.persistAdminWorkspace = () => currentUser?.localOnly || localAuthMode
    ? Promise.resolve()
    : queueWorkspaceWrite(window.NusaKasir.getWorkspace());
  window.NusaKasir.setCustomerWhatsAppNumber(storeWhatsAppNumber);

  if (!firebaseConfigured) {
    localAuthMode = true;
    try {
      window.NusaKasir.setLocalCustomerCatalogEnabled(true);
      updateLocalAuthForm();
      if (sessionStorage.getItem(LOCAL_ADMIN_SESSION_KEY) === "active" && localAdminAccount) {
        openLocalWorkspace(localAdminAccount);
      } else {
        updateSyncStatus("Mode lokal. Akun dan data hanya tersedia di browser ini.");
      }
    } catch (error) {
      byId("authGateNote").textContent = error.message;
      byId("emailPasswordSubmit").disabled = true;
      updateSyncStatus(error.message, true);
    }
    window.NusaKasir.setCustomerModeReady(false);
    return;
  }

  try {
    const [appSdk, loadedAuthSdk, loadedDatabaseSdk, loadedStorageSdk] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js"),
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js")
    ]);
    authSdk = loadedAuthSdk;
    databaseSdk = loadedDatabaseSdk;
    storageSdk = loadedStorageSdk;
    const app = appSdk.initializeApp(firebaseConfig);
    auth = authSdk.getAuth(app);
    await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
    database = databaseSdk.getDatabase(app);
    storage = storageSdk.getStorage(app);
    databaseSdk.onValue(databaseSdk.ref(database, "publicProducts"), snapshot => {
      window.NusaKasir.setPublicProducts(snapshot.val() || {}, true);
      window.NusaKasir.setCustomerModeReady(true);
    }, error => {
      console.error("Public store catalog could not be loaded:", error);
      window.NusaKasir.setCustomerCatalogError("Katalog toko gagal dimuat. Coba lagi nanti.");
    });
    window.addEventListener("nusa-workspace-change", event => {
      const { uid, state } = event.detail || {};
      if (!currentUser || currentUser.uid !== uid || !state) return;
      void queueWorkspaceWrite(state).then(
        () => updateSyncStatus("Admin terverifikasi · data tersinkron ke Firebase."),
        error => {
          console.error("Admin workspace save failed:", error);
          updateSyncStatus(`Perubahan belum tersinkron: ${friendlyAuthError(error)}`, true);
          window.NusaKasir.notify("Perubahan belum tersimpan di Firebase.", true);
        }
      );
    });
    authSdk.onAuthStateChanged(auth, user => { void handleAuthState(user); });
  } catch (error) {
    console.error("Firebase initialization failed:", error);
    byId("authGateNote").textContent = `Firebase gagal disiapkan: ${friendlyAuthError(error)}`;
    byId("authGateSignIn").disabled = true;
    window.NusaKasir.setCustomerModeReady(false);
    updateSyncStatus(`Firebase gagal disiapkan: ${friendlyAuthError(error)}`, true);
  }
}

setSignedOutState();
void initializeFirebase();
