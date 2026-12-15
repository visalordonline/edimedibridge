import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import {
  deleteObject,
  ref as storageRef,
  uploadBytes
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js";
import { auth, db, storage } from "./firebase.js";

const productGrid = document.querySelector("#product-grid");
const status = document.querySelector("#catalog-status");
const searchInput = document.querySelector("#search-input");
const categoryFilter = document.querySelector("#category-filter");
const refreshButton = document.querySelector("#refresh-button");
const accountButton = document.querySelector("#account-button");
const accountDialog = document.querySelector("#account-dialog");
const cartDialog = document.querySelector("#cart-dialog");
const cartSuccessDialog = document.querySelector("#cart-success-dialog");
const cartSuccessProduct = document.querySelector("#cart-success-product");
const continueShoppingButton = document.querySelector("#continue-shopping-button");
const goToCartButton = document.querySelector("#go-to-cart-button");
const ordersDialog = document.querySelector("#orders-dialog");
const openOrdersButton = document.querySelector("#open-orders-button");
const ordersSignInButton = document.querySelector("#orders-signin-button");
const refreshMyOrdersButton = document.querySelector("#refresh-my-orders-button");
const accountForm = document.querySelector("#account-form");
const accountStatus = document.querySelector("#account-status");
const accountTitle = document.querySelector("#account-title");
const emailAuthButton = document.querySelector("#email-auth-button");
const authSwitchPrompt = document.querySelector("#auth-switch-prompt");
const authSwitchButton = document.querySelector("#auth-switch-button");
const customerSignoutButton = document.querySelector("#customer-signout-button");
const googleAuthButton = document.querySelector("#google-auth-button");
const cartItems = document.querySelector("#cart-items");
const cartCount = document.querySelector("#cart-count");
const cartTotal = document.querySelector("#cart-total");
const orderForm = document.querySelector("#order-form");
const orderEmailInput = document.querySelector("#order-email");
const supportDocumentConsent = document.querySelector("#support-document-consent");
const orderStatus = document.querySelector("#order-status");
const placeOrderButton = document.querySelector("#place-order-button");
const ordersStatus = document.querySelector("#orders-status");
const customerOrders = document.querySelector("#customer-orders");
const currency = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });
const PRODUCT_CACHE_KEY = "edi-medibridge-catalog-v1";
const PRODUCT_CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
let products = [];
let currentUser = null;
let isSignup = false;
let cart = loadCart();

document.querySelector("#current-year").textContent = new Date().getFullYear();

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("edi-medibridge-cart") || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item) =>
      item && typeof item.productId === "string" &&
      typeof item.name === "string" &&
      Number.isFinite(item.price) &&
      Number.isInteger(item.quantity) && item.quantity > 0
    );
  } catch (error) {
    console.warn("Saved cart could not be read:", error);
    return [];
  }
}

function saveCart() {
  localStorage.setItem("edi-medibridge-cart", JSON.stringify(cart));
}

function setStatus(element, message, isError) {
  element.textContent = message;
  element.classList.toggle("status-error", Boolean(isError));
}

function renderProducts() {
  const search = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;
  const visible = products.filter((product) => {
    const matchesSearch = `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(search);
    return matchesSearch && (category === "all" || product.category === category);
  });

  productGrid.replaceChildren();
  if (!visible.length) {
    status.textContent = products.length
      ? "No products match your search. Try another name or category."
      : "No products are listed yet. Please check back soon.";
    status.classList.remove("hidden");
    return;
  }

  status.classList.add("hidden");
  visible.forEach((product) => {
    const card = document.createElement("article");
    card.className = "product-card";

    const imageFrame = document.createElement("div");
    imageFrame.className = "product-image";
    if (product.imageUrl) {
      const image = document.createElement("img");
      image.src = product.imageUrl;
      image.alt = product.name;
      image.loading = "lazy";
      image.onerror = () => {
        image.remove();
        imageFrame.classList.add("image-placeholder");
      };
      imageFrame.append(image);
    } else {
      imageFrame.classList.add("image-placeholder");
      imageFrame.setAttribute("aria-label", "No product image");
    }

    const details = document.createElement("div");
    details.className = "product-details";
    const categoryTag = document.createElement("span");
    categoryTag.className = "product-category";
    categoryTag.textContent = product.category;
    const name = document.createElement("h3");
    name.textContent = product.name;
    const description = document.createElement("p");
    description.className = "product-description";
    description.textContent = product.description;
    const bottom = document.createElement("div");
    bottom.className = "product-meta";
    const price = document.createElement("strong");
    price.className = "product-price";
    price.textContent = currency.format(product.price);
    const stock = document.createElement("span");
    stock.className = product.stock > 0 ? "stock-label" : "stock-label out-of-stock";
    stock.textContent = product.stock > 0 ? "Available" : "Out of stock";
    bottom.append(price, stock);

    details.append(categoryTag, name, description);
    if (product.requiresPrescription) {
      const prescription = document.createElement("span");
      prescription.className = "prescription-label";
      prescription.textContent = "Prescription required";
      details.append(prescription);
    }

    const addButton = document.createElement("button");
    addButton.className = "button button-outline add-to-cart";
    addButton.type = "button";
    addButton.textContent = "Add to cart";
    addButton.disabled = product.stock < 1;
    addButton.addEventListener("click", () => addToCart(product));
    details.append(bottom, addButton);
    card.append(imageFrame, details);
    productGrid.append(card);
  });
}

function addToCart(product) {
  const existing = cart.find((item) => item.productId === product.id);
  if (existing) {
    if (existing.quantity >= product.stock) {
      setStatus(status, "You have added all currently available stock to your cart.", true);
      status.classList.remove("hidden");
      return;
    }
    existing.quantity += 1;
  } else {
    cart.push({
      productId: product.id,
      name: product.name,
      category: product.category,
      price: product.price,
      stock: product.stock,
      requiresPrescription: product.requiresPrescription,
      imageUrl: product.imageUrl || "",
      quantity: 1
    });
  }
  saveCart();
  renderCart();
  cartSuccessProduct.textContent = product.name;
  cartSuccessDialog.showModal();
}

function renderCart() {
  cartItems.replaceChildren();
  let total = 0;
  let count = 0;
  cart.forEach((item, index) => {
    total += item.price * item.quantity;
    count += item.quantity;

    const row = document.createElement("article");
    row.className = "cart-item";
    const info = document.createElement("div");
    info.className = "cart-item-info";
    const name = document.createElement("strong");
    name.textContent = item.name;
    const price = document.createElement("span");
    price.textContent = currency.format(item.price);
    info.append(name, price);
    if (item.requiresPrescription) {
      const rx = document.createElement("small");
      rx.textContent = "Prescription review required";
      info.append(rx);
    }

    const controls = document.createElement("div");
    controls.className = "quantity-controls";
    const decrease = document.createElement("button");
    decrease.type = "button";
    decrease.className = "quantity-control";
    decrease.textContent = "−";
    decrease.setAttribute("aria-label", `Remove one ${item.name}`);
    decrease.addEventListener("click", () => updateCartQuantity(index, -1));
    const quantity = document.createElement("span");
    quantity.textContent = String(item.quantity);
    const increase = document.createElement("button");
    increase.type = "button";
    increase.className = "quantity-control";
    increase.textContent = "+";
    increase.setAttribute("aria-label", `Add one ${item.name}`);
    increase.disabled = Number.isInteger(item.stock) && item.quantity >= item.stock;
    increase.addEventListener("click", () => updateCartQuantity(index, 1));
    controls.append(decrease, quantity, increase);
    row.append(info, controls);
    cartItems.append(row);
  });

  if (!cart.length) {
    const empty = document.createElement("p");
    empty.className = "empty-cart";
    empty.textContent = "Your cart is empty. Add products from the catalog to get started.";
    cartItems.append(empty);
  }

  cartCount.textContent = String(count);
  cartTotal.textContent = currency.format(total);
  placeOrderButton.disabled = cart.length === 0;
}

function updateCartQuantity(index, change) {
  const item = cart[index];
  if (!item) return;
  item.quantity += change;
  if (item.quantity <= 0) cart.splice(index, 1);
  saveCart();
  renderCart();
}

function renderOrderHistory(orders) {
  customerOrders.replaceChildren();
  if (!orders.length) {
    ordersStatus.textContent = "You haven't placed an order request yet.";
    return;
  }

  orders.forEach((order) => {
    const card = document.createElement("article");
    card.className = "customer-order-card";
    const heading = document.createElement("div");
    heading.className = "customer-order-heading";
    const orderDate = document.createElement("strong");
    const timestamp = order.createdAt?.toDate?.();
    orderDate.textContent = timestamp ? timestamp.toLocaleDateString() : "Recent order";
    const reference = document.createElement("span");
    reference.className = "customer-order-reference";
    reference.textContent = order.id ? `Order #${order.id.slice(-6).toUpperCase()}` : "Order";
    const statusLabels = {
      pending: "Order received",
      reviewed: "Reviewed",
      fulfilled: "Fulfilled",
      cancelled: "Cancelled"
    };
    const orderStatus = ["pending", "reviewed", "fulfilled", "cancelled"].includes(order.status)
      ? order.status
      : "pending";
    const state = document.createElement("span");
    state.className = `order-state order-state-${orderStatus}`;
    state.textContent = statusLabels[orderStatus];
    heading.append(orderDate, reference, state);

    const progress = document.createElement("ol");
    progress.className = `order-progress${orderStatus === "cancelled" ? " is-cancelled" : ""}`;
    progress.setAttribute("aria-label", `Order status: ${statusLabels[orderStatus]}`);
    const steps = orderStatus === "cancelled"
      ? [{ label: "Order received", complete: true }, { label: "Cancelled", current: true }]
      : [
          { label: "Order received" },
          { label: "Reviewed by pharmacy" },
          { label: "Fulfilled" }
        ];
    const activeStep = ["pending", "reviewed", "fulfilled"].indexOf(orderStatus);
    steps.forEach((step, index) => {
      const item = document.createElement("li");
      item.className = "order-progress-step";
      if (step.complete || (orderStatus !== "cancelled" && index < activeStep)) item.classList.add("complete");
      else if (step.current || (orderStatus !== "cancelled" && index === activeStep)) item.classList.add("current");
      else item.classList.add("upcoming");
      const label = document.createElement("span");
      label.textContent = step.label;
      item.append(label);
      progress.append(item);
    });

    const summary = document.createElement("p");
    const items = Array.isArray(order.items) ? order.items : [];
    summary.textContent = items.map((item) => `${item.name} × ${item.quantity}`).join(", ");
    const total = document.createElement("strong");
    total.className = "customer-order-total";
    total.textContent = currency.format(order.total || 0);
    card.append(heading, progress, summary, total);
    customerOrders.append(card);
  });
  ordersStatus.textContent = `${orders.length} order request${orders.length === 1 ? "" : "s"}`;
}

async function loadOrders(user) {
  customerOrders.replaceChildren();
  ordersStatus.classList.remove("status-error");
  ordersStatus.textContent = "Loading your orders…";
  try {
    const snapshot = await getDocs(query(collection(db, "orders"), where("userId", "==", user.uid)));
    const orders = snapshot.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .sort((left, right) => (right.createdAt?.toMillis?.() || 0) - (left.createdAt?.toMillis?.() || 0));
    renderOrderHistory(orders);
  } catch (error) {
    console.error("Could not load customer orders:", error);
    ordersStatus.textContent = "Your orders could not be loaded. Please try again later.";
  }
}

async function saveCustomerProfile(user) {
  const profileRef = doc(db, "customers", user.uid);
  const existingProfile = await getDoc(profileRef);
  const profile = {
    email: user.email || "",
    displayName: (user.displayName || "").slice(0, 120),
    lastSignInAt: serverTimestamp()
  };
  if (existingProfile.exists()) {
    await setDoc(profileRef, profile, { merge: true });
  } else {
    await setDoc(profileRef, { ...profile, createdAt: serverTimestamp() });
  }
}

function readProductCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(PRODUCT_CACHE_KEY) || "null");
    if (!cached || !Array.isArray(cached.products) || !Number.isFinite(cached.savedAt) ||
        Date.now() - cached.savedAt > PRODUCT_CACHE_MAX_AGE) {
      return null;
    }

    const cachedProducts = cached.products.filter((product) =>
      product && typeof product.id === "string" &&
      typeof product.name === "string" &&
      typeof product.category === "string" &&
      typeof product.description === "string" &&
      Number.isFinite(product.price) &&
      Number.isInteger(product.stock)
    );
    return { products: cachedProducts, savedAt: cached.savedAt };
  } catch (error) {
    console.warn("Cached product catalog could not be read:", error);
    return null;
  }
}

function writeProductCache(productList) {
  try {
    localStorage.setItem(PRODUCT_CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      products: productList.map((product) => ({
        id: product.id,
        name: product.name,
        category: product.category,
        description: product.description,
        price: product.price,
        stock: product.stock,
        requiresPrescription: product.requiresPrescription === true,
        imageUrl: typeof product.imageUrl === "string" ? product.imageUrl : ""
      }))
    }));
  } catch (error) {
    console.warn("Product catalog could not be cached:", error);
  }
}

function setProductCatalog(productList) {
  products = productList;
  const categories = [...new Set(products.map((product) => product.category).filter(Boolean))].sort();
  const selectedCategory = categoryFilter.value;
  categoryFilter.replaceChildren(new Option("All categories", "all"));
  categories.forEach((category) => categoryFilter.add(new Option(category, category)));
  if (categories.includes(selectedCategory)) categoryFilter.value = selectedCategory;
  renderProducts();
  window.dispatchEvent(new CustomEvent("edi-catalog-updated", { detail: { products } }));
}

async function loadProducts() {
  refreshButton.disabled = true;
  const cached = readProductCache();
  if (!products.length && cached) setProductCatalog(cached.products);
  status.textContent = products.length ? "Refreshing catalog…" : "Loading products…";
  status.classList.remove("hidden", "status-error");
  try {
    const snapshot = await getDocs(query(collection(db, "products"), orderBy("createdAt", "desc")));
    const freshProducts = snapshot.docs.map((product) => ({ id: product.id, ...product.data() }));
    setProductCatalog(freshProducts);
    writeProductCache(freshProducts);
  } catch (error) {
    console.error("Could not load products:", error);
    const fallbackProducts = products.length ? products : cached?.products;
    if (fallbackProducts) {
      setProductCatalog(fallbackProducts);
      status.textContent = "Could not refresh the catalog. Showing saved products; availability and prices may have changed.";
    } else {
      products = [];
      productGrid.replaceChildren();
      status.textContent = "Products could not be loaded. Check the Firebase connection and Firestore rules, then refresh.";
    }
    status.classList.remove("hidden");
    status.classList.add("status-error");
  } finally {
    refreshButton.disabled = false;
  }
}

function updateAccountDialog() {
  const signedIn = Boolean(currentUser);
  orderEmailInput.value = currentUser && currentUser.email ? currentUser.email : "";
  accountTitle.textContent = signedIn ? "Your account" : isSignup ? "Create your account" : "Sign in";
  accountStatus.textContent = signedIn
    ? `Signed in as ${currentUser.email || currentUser.displayName || "customer"}.`
    : isSignup ? "Create an account with your email and password, or continue with Google." : "Sign in or create an account to place an order.";
  accountForm.classList.toggle("hidden", signedIn);
  googleAuthButton.classList.toggle("hidden", signedIn);
  document.querySelector(".auth-switch").classList.toggle("hidden", signedIn);
  customerSignoutButton.classList.toggle("hidden", !signedIn);
  emailAuthButton.textContent = isSignup ? "Create account with email" : "Sign in with email";
  authSwitchPrompt.textContent = isSignup ? "Already have an account?" : "New to EDI MEDIBRIDGE?";
  authSwitchButton.textContent = isSignup ? "Sign in" : "Create an account";
}

function prepareSupportDocument(formData, inputName, key, storageType, label) {
  const file = formData.get(inputName);
  if (!(file instanceof File) || !file.name) return null;
  if (file.size < 1 || file.size > 10 * 1024 * 1024) {
    throw new Error(`${label} must be a non-empty file no larger than 10 MB.`);
  }

  const extension = file.name.split(".").pop().toLowerCase();
  const contentTypes = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png"
  };
  const contentType = contentTypes[extension];
  if (!contentType || (file.type && file.type !== contentType)) {
    throw new Error(`${label} must be a PDF, JPG, or PNG file.`);
  }

  return { file, key, storageType, label, contentType };
}

async function submitOrder(event) {
  event.preventDefault();
  if (!currentUser) {
    setStatus(orderStatus, "Sign in or create an account before submitting your order.", true);
    cartDialog.close();
    accountDialog.showModal();
    return;
  }
  if (!cart.length) return;
  if (!orderForm.reportValidity()) return;

  const formData = new FormData(orderForm);
  const deliveryAddress = String(formData.get("deliveryAddress")).trim();
  const phone = String(formData.get("phone")).trim();
  const email = String(formData.get("email") || "").trim();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const validPhone = /^[0-9+() .-]{7,25}$/.test(phone) && phone.replace(/\D/g, "").length >= 7;
  if (!deliveryAddress || deliveryAddress.length > 500 || !validPhone) {
    setStatus(orderStatus, "Enter a delivery address and a valid phone number.", true);
    return;
  }
  if (!validEmail || email !== currentUser.email) {
    setStatus(orderStatus, "Use the valid email address linked to your signed-in account.", true);
    return;
  }

  let supportDocumentsToUpload;
  try {
    supportDocumentsToUpload = [
      prepareSupportDocument(formData, "prescriptionDocument", "prescription", "prescription", "Prescription"),
      prepareSupportDocument(formData, "medicalSupportDocument", "medicalSupport", "medical-support", "Medical support document")
    ].filter(Boolean);
  } catch (error) {
    setStatus(orderStatus, error.message, true);
    return;
  }
  if (supportDocumentsToUpload.length && !supportDocumentConsent.checked) {
    setStatus(orderStatus, "Confirm that you are authorized to share the supporting documents before uploading them.", true);
    return;
  }

  placeOrderButton.disabled = true;
  placeOrderButton.textContent = "Submitting…";
  setStatus(orderStatus, "Checking product availability…", false);
  try {
    const items = [];
    for (const cartItem of cart) {
      const productSnapshot = await getDoc(doc(db, "products", cartItem.productId));
      if (!productSnapshot.exists()) {
        throw new Error(`${cartItem.name} is no longer listed. Remove it from your cart and try again.`);
      }
      const product = productSnapshot.data();
      if (!Number.isInteger(product.stock) || product.stock < cartItem.quantity) {
        throw new Error(`There is not enough stock for ${cartItem.name}. Update your cart and try again.`);
      }
      if (product.price !== cartItem.price) {
        cartItem.price = product.price;
        cartItem.stock = product.stock;
        saveCart();
        renderCart();
        throw new Error(`The price for ${cartItem.name} has changed. Review your cart and submit again.`);
      }
      items.push({
        productId: cartItem.productId,
        name: product.name,
        quantity: cartItem.quantity,
        unitPrice: product.price,
        requiresPrescription: product.requiresPrescription === true
      });
    }

    const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const orderRef = doc(collection(db, "orders"));
    const uploadedFiles = [];
    const supportDocuments = {};
    try {
      for (const supportDocument of supportDocumentsToUpload) {
        setStatus(orderStatus, `Uploading ${supportDocument.label.toLowerCase()} securely…`, false);
        const destination = storageRef(
          storage,
          `order-support/${currentUser.uid}/${orderRef.id}/${supportDocument.storageType}`
        );
        const upload = await uploadBytes(destination, supportDocument.file, {
          contentType: supportDocument.contentType
        });
        uploadedFiles.push(upload.ref);
        supportDocuments[supportDocument.key] = {
          storagePath: upload.ref.fullPath,
          contentType: supportDocument.contentType,
          sizeBytes: supportDocument.file.size
        };
      }

      setStatus(orderStatus, "Submitting your order request…", false);
      await setDoc(orderRef, {
        userId: currentUser.uid,
        userEmail: email,
        deliveryAddress,
        phone,
        items,
        total,
        status: "pending",
        requiresPrescriptionReview: items.some((item) => item.requiresPrescription),
        supportDocuments,
        createdAt: serverTimestamp()
      });
    } catch (error) {
      await Promise.all(uploadedFiles.map(async (uploadedFile) => {
        try {
          await deleteObject(uploadedFile);
        } catch (cleanupError) {
          console.error("Could not remove an incomplete support-document upload:", cleanupError);
        }
      }));
      throw error;
    }

    cart = [];
    saveCart();
    renderCart();
    orderForm.reset();
    orderEmailInput.value = currentUser.email || "";
    setStatus(orderStatus, "Order request submitted. The pharmacy will contact you to confirm availability and next steps.", false);
    await loadOrders(currentUser);
  } catch (error) {
    console.error("Order submission failed:", error);
    setStatus(orderStatus, error.message || "Your order could not be submitted. Please try again.", true);
  } finally {
    placeOrderButton.disabled = cart.length === 0;
    placeOrderButton.textContent = "Submit order request";
  }
}

searchInput.addEventListener("input", renderProducts);
categoryFilter.addEventListener("change", renderProducts);
refreshButton.addEventListener("click", loadProducts);
document.querySelector("#cart-button").addEventListener("click", () => cartDialog.showModal());
continueShoppingButton.addEventListener("click", () => cartSuccessDialog.close());
goToCartButton.addEventListener("click", () => {
  cartSuccessDialog.close();
  cartDialog.showModal();
});
openOrdersButton.addEventListener("click", async () => {
  ordersDialog.showModal();
  if (currentUser) {
    await loadOrders(currentUser);
  } else {
    customerOrders.replaceChildren();
    setStatus(ordersStatus, "Sign in to see and track your order requests.", false);
  }
});
refreshMyOrdersButton.addEventListener("click", () => {
  if (currentUser) loadOrders(currentUser);
});
ordersSignInButton.addEventListener("click", () => {
  ordersDialog.close();
  updateAccountDialog();
  accountDialog.showModal();
});
accountButton.addEventListener("click", () => {
  updateAccountDialog();
  accountDialog.showModal();
});
document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => document.querySelector(`#${button.dataset.closeDialog}`).close());
});

authSwitchButton.addEventListener("click", () => {
  isSignup = !isSignup;
  accountForm.elements.password.autocomplete = isSignup ? "new-password" : "current-password";
  updateAccountDialog();
});

accountForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(accountForm);
  const email = String(data.get("email")).trim();
  const password = String(data.get("password"));
  emailAuthButton.disabled = true;
  setStatus(accountStatus, isSignup ? "Creating your account…" : "Signing you in…", false);
  try {
    if (isSignup) await createUserWithEmailAndPassword(auth, email, password);
    else await signInWithEmailAndPassword(auth, email, password);
    accountDialog.close();
    updateAccountDialog();
  } catch (error) {
    console.error("Customer authentication failed:", error);
    setStatus(accountStatus, error.message || "Authentication failed. Please try again.", true);
  } finally {
    emailAuthButton.disabled = false;
  }
});

googleAuthButton.addEventListener("click", async () => {
  googleAuthButton.disabled = true;
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    accountDialog.close();
    updateAccountDialog();
  } catch (error) {
    console.error("Google sign in failed:", error);
    setStatus(accountStatus, error.message || "Google sign in failed. Please try again.", true);
  } finally {
    googleAuthButton.disabled = false;
  }
});

customerSignoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);
    updateAccountDialog();
  } catch (error) {
    console.error("Customer sign out failed:", error);
    setStatus(accountStatus, error.message || "Sign out failed. Please try again.", true);
  }
});

orderForm.addEventListener("submit", submitOrder);

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  accountButton.textContent = user ? "My account" : "Sign in";
  ordersSignInButton.classList.toggle("hidden", Boolean(user));
  refreshMyOrdersButton.classList.toggle("hidden", !user);
  updateAccountDialog();
  customerOrders.replaceChildren();
  if (user) {
    let profileSaved = true;
    try {
      await saveCustomerProfile(user);
    } catch (error) {
      profileSaved = false;
      console.error("Could not save customer profile:", error);
    }
    await loadOrders(user);
    if (!profileSaved) {
      ordersStatus.textContent = "Your account could not be added to the customer list. Check the Firestore rules.";
      ordersStatus.classList.add("status-error");
    }
  } else {
    ordersStatus.textContent = "Sign in to see your order requests.";
  }
});

renderCart();
loadProducts();
