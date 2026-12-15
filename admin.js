import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import {
  getBytes,
  ref as storageRef
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js";
import { auth, db, storage } from "./firebase.js";
import { uploadProductImage } from "./cloudinary.js";

const authStatus = document.querySelector("#auth-status");
const loginForm = document.querySelector("#admin-login-form");
const loginButton = document.querySelector("#admin-login-button");
const googleButton = document.querySelector("#admin-google-button");
const signOutButton = document.querySelector("#sign-out-button");
const setupNotice = document.querySelector("#setup-notice");
const adminUid = document.querySelector("#admin-uid");
const adminTabs = document.querySelector("#admin-tabs");
const productsPanel = document.querySelector("#products-panel");
const productsTabCount = document.querySelector("#products-tab-count");
const tabButtons = [...document.querySelectorAll("[data-admin-tab]")];
const productForm = document.querySelector("#product-form");
const publishButton = document.querySelector("#publish-button");
const cancelEditButton = document.querySelector("#cancel-edit-button");
const productFormTitle = document.querySelector("#product-form-title");
const productFormEyebrow = document.querySelector("#product-form-eyebrow");
const formStatus = document.querySelector("#form-status");
const productsStatus = document.querySelector("#admin-products-status");
const productsGrid = document.querySelector("#admin-products-grid");
const refreshProductsButton = document.querySelector("#refresh-products-button");
const ordersSection = document.querySelector("#admin-orders");
const usersSection = document.querySelector("#admin-users");
const ordersStatus = document.querySelector("#admin-orders-status");
const ordersList = document.querySelector("#admin-orders-list");
const refreshOrdersButton = document.querySelector("#refresh-orders-button");
const ordersTabCount = document.querySelector("#orders-tab-count");
const usersTabCount = document.querySelector("#users-tab-count");
const usersCount = document.querySelector("#users-count");
const usersStatus = document.querySelector("#users-status");
const usersTableBody = document.querySelector("#users-table-body");
const refreshUsersButton = document.querySelector("#refresh-users-button");
const currency = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });
const orderStatuses = ["pending", "reviewed", "fulfilled", "cancelled"];
let currentAdmin = null;
let authCheck = 0;
let editingProductId = null;
let editingProductData = null;

document.querySelector("#current-year").textContent = new Date().getFullYear();

function setFormStatus(message, isError) {
  formStatus.textContent = message;
  formStatus.classList.toggle("status-error", Boolean(isError));
}

function setProductsStatus(message, isError) {
  productsStatus.textContent = message;
  productsStatus.classList.toggle("status-error", Boolean(isError));
}

function setOrdersStatus(message, isError) {
  ordersStatus.textContent = message;
  ordersStatus.classList.toggle("status-error", Boolean(isError));
}

function setUsersStatus(message, isError) {
  usersStatus.textContent = message;
  usersStatus.classList.toggle("status-error", Boolean(isError));
}

function activateAdminTab(name) {
  tabButtons.forEach((button) => {
    const active = button.dataset.adminTab === name;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  productsPanel.classList.toggle("hidden", name !== "products");
  ordersSection.classList.toggle("hidden", name !== "orders");
  usersSection.classList.toggle("hidden", name !== "users");
}

async function signInWithGoogle() {
  googleButton.disabled = true;
  authStatus.textContent = "Opening Google sign in…";
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (error) {
    console.error("Administrator Google sign in failed:", error);
    authStatus.textContent = error.message || "Sign in failed. Please try again.";
  } finally {
    googleButton.disabled = false;
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(loginForm);
  loginButton.disabled = true;
  authStatus.textContent = "Signing in…";
  try {
    await signInWithEmailAndPassword(
      auth,
      String(formData.get("email")).trim(),
      String(formData.get("password"))
    );
  } catch (error) {
    console.error("Administrator sign in failed:", error);
    authStatus.textContent = error.message || "Sign in failed. Check your credentials and try again.";
  } finally {
    loginButton.disabled = false;
  }
});

googleButton.addEventListener("click", signInWithGoogle);

signOutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Administrator sign out failed:", error);
    authStatus.textContent = error.message || "Sign out failed. Please try again.";
  }
});

async function loadOrders() {
  if (!currentAdmin) return;
  refreshOrdersButton.disabled = true;
  ordersList.replaceChildren();
  setOrdersStatus("Loading order requests…", false);
  try {
    const snapshot = await getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc")));
    ordersTabCount.textContent = String(snapshot.size);
    if (!snapshot.docs.length) {
      setOrdersStatus("There are no order requests yet.", false);
      return;
    }

    ordersStatus.textContent = `${snapshot.docs.length} order request${snapshot.docs.length === 1 ? "" : "s"}`;
    snapshot.docs.forEach((snapshotItem) => renderOrder(snapshotItem.id, snapshotItem.data()));
  } catch (error) {
    console.error("Could not load order requests:", error);
    setOrdersStatus("Order requests could not be loaded. Check Firestore rules and try again.", true);
  } finally {
    refreshOrdersButton.disabled = false;
  }
}

async function loadUsers() {
  if (!currentAdmin) return;
  refreshUsersButton.disabled = true;
  usersTableBody.replaceChildren();
  setUsersStatus("Loading user accounts…", false);
  try {
    const customersRef = collection(db, "customers");
    const [countSnapshot, usersSnapshot] = await Promise.all([
      getCountFromServer(customersRef),
      getDocs(query(customersRef, orderBy("createdAt", "desc"), limit(100)))
    ]);
    const total = countSnapshot.data().count;
    usersCount.textContent = String(total);
    usersTabCount.textContent = String(total);

    usersSnapshot.docs.forEach((customerDoc, index) => {
      const customer = customerDoc.data();
      const row = document.createElement("tr");
      const numberCell = document.createElement("td");
      numberCell.textContent = String(index + 1);
      const nameCell = document.createElement("td");
      nameCell.textContent = customer.displayName || "—";
      const emailCell = document.createElement("td");
      emailCell.textContent = customer.email || "—";
      const joinedCell = document.createElement("td");
      const createdAt = customer.createdAt?.toDate?.();
      joinedCell.textContent = createdAt ? createdAt.toLocaleDateString() : "—";
      row.append(numberCell, nameCell, emailCell, joinedCell);
      usersTableBody.append(row);
    });

    if (total === 0) {
      setUsersStatus("No storefront users yet. Customer profiles are added when users sign in to the storefront.", false);
    } else if (total > usersSnapshot.size) {
      setUsersStatus(`Showing the newest ${usersSnapshot.size} of ${total} storefront users.`, false);
    } else {
      setUsersStatus(`${total} storefront user${total === 1 ? "" : "s"}.`, false);
    }
  } catch (error) {
    console.error("Could not load user accounts:", error);
    setUsersStatus("User accounts could not be loaded. Check Firestore rules and try again.", true);
  } finally {
    refreshUsersButton.disabled = false;
  }
}

function resetProductForm() {
  productForm.reset();
  editingProductId = null;
  editingProductData = null;
  productFormTitle.textContent = "Product details";
  productFormEyebrow.textContent = "NEW CATALOG ITEM";
  publishButton.innerHTML = 'Publish product <span aria-hidden="true">→</span>';
  cancelEditButton.classList.add("hidden");
  setFormStatus("", false);
}

function beginEditingProduct(product) {
  editingProductId = product.id;
  editingProductData = product;
  productForm.elements.namedItem("name").value = product.name || "";
  productForm.elements.namedItem("category").value = product.category || "";
  productForm.elements.namedItem("price").value = String(product.price ?? "");
  productForm.elements.namedItem("stock").value = String(product.stock ?? "");
  productForm.elements.namedItem("description").value = product.description || "";
  productForm.elements.namedItem("requiresPrescription").checked = product.requiresPrescription === true;
  productForm.elements.namedItem("image").value = "";
  productFormTitle.textContent = "Edit product";
  productFormEyebrow.textContent = "EDIT CATALOG ITEM";
  publishButton.textContent = "Save changes";
  cancelEditButton.classList.remove("hidden");
  setFormStatus("Leave the image empty to keep the current product image.", false);
  productForm.scrollIntoView({ block: "start" });
}

function renderProduct(id, product) {
  const card = document.createElement("article");
  card.className = "admin-product-card";

  const imageFrame = document.createElement("div");
  imageFrame.className = "admin-product-image";
  if (product.imageUrl) {
    const image = document.createElement("img");
    image.src = product.imageUrl;
    image.alt = product.name || "Product image";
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
  details.className = "admin-product-details";
  const category = document.createElement("span");
  category.className = "product-category";
  category.textContent = product.category || "Uncategorized";
  const name = document.createElement("h3");
  name.textContent = product.name || "Unnamed product";
  const description = document.createElement("p");
  description.textContent = product.description || "";
  const summary = document.createElement("div");
  summary.className = "admin-product-summary";
  const price = document.createElement("strong");
  price.textContent = currency.format(Number.isFinite(product.price) ? product.price : 0);
  const stock = document.createElement("span");
  stock.textContent = `Stock: ${Number.isInteger(product.stock) ? product.stock : 0}`;
  summary.append(price, stock);

  if (product.requiresPrescription) {
    const prescription = document.createElement("span");
    prescription.className = "prescription-label";
    prescription.textContent = "Prescription required";
    details.append(category, name, description, prescription, summary);
  } else {
    details.append(category, name, description, summary);
  }

  const actions = document.createElement("div");
  actions.className = "admin-product-actions";
  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "button button-outline";
  editButton.textContent = "Edit";
  editButton.addEventListener("click", () => beginEditingProduct({ id, ...product }));
  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "button button-danger";
  deleteButton.textContent = "Delete";
  deleteButton.addEventListener("click", async () => {
    if (!window.confirm(`Delete "${product.name || "this product"}" from the catalog?`)) return;
    deleteButton.disabled = true;
    try {
      await deleteDoc(doc(db, "products", id));
      if (editingProductId === id) resetProductForm();
      await loadProducts();
      setProductsStatus("Product deleted from the catalog.", false);
    } catch (error) {
      console.error("Could not delete product:", error);
      setProductsStatus(error.message || "Product could not be deleted.", true);
    } finally {
      deleteButton.disabled = false;
    }
  });
  actions.append(editButton, deleteButton);
  card.append(imageFrame, details, actions);
  productsGrid.append(card);
}

async function loadProducts() {
  if (!currentAdmin) return;
  refreshProductsButton.disabled = true;
  productsGrid.replaceChildren();
  setProductsStatus("Loading products…", false);
  try {
    const snapshot = await getDocs(query(collection(db, "products"), orderBy("createdAt", "desc")));
    productsTabCount.textContent = String(snapshot.size);
    if (!snapshot.docs.length) {
      setProductsStatus("No products have been published yet.", false);
      return;
    }
    snapshot.docs.forEach((productDoc) => renderProduct(productDoc.id, productDoc.data()));
    setProductsStatus(`${snapshot.size} published product${snapshot.size === 1 ? "" : "s"}.`, false);
  } catch (error) {
    console.error("Could not load products for admin:", error);
    setProductsStatus("Products could not be loaded. Check Firestore rules and try again.", true);
  } finally {
    refreshProductsButton.disabled = false;
  }
}

function renderOrder(id, order) {
  const card = document.createElement("article");
  card.className = "admin-order-card";
  const heading = document.createElement("div");
  heading.className = "admin-order-heading";
  const customer = document.createElement("div");
  const email = document.createElement("strong");
  email.textContent = order.userEmail || "Customer";
  const contact = document.createElement("span");
  contact.textContent = `${order.phone || "No phone"} · ${order.deliveryAddress || "No address"}`;
  customer.append(email, contact);
  const state = document.createElement("span");
  state.className = `order-state order-state-${order.status || "pending"}`;
  state.textContent = order.status || "pending";
  heading.append(customer, state);

  const itemList = document.createElement("ul");
  itemList.className = "admin-order-items";
  (Array.isArray(order.items) ? order.items : []).forEach((item) => {
    const listItem = document.createElement("li");
    const name = typeof item.name === "string" ? item.name : "Unknown product";
    const quantity = Number.isInteger(item.quantity) ? item.quantity : 0;
    const unitPrice = Number.isFinite(item.unitPrice) ? item.unitPrice : 0;
    const prescriptionNote = item.requiresPrescription === true ? " · prescription review required" : "";
    listItem.textContent = `${name} × ${quantity} — ${currency.format(unitPrice)} each${prescriptionNote}`;
    itemList.append(listItem);
  });

  const footer = document.createElement("div");
  footer.className = "admin-order-footer";
  const total = document.createElement("strong");
  total.textContent = `Request subtotal: ${currency.format(order.total || 0)}`;
  const date = document.createElement("span");
  const createdAt = order.createdAt?.toDate?.();
  date.textContent = createdAt ? createdAt.toLocaleString() : "Recently submitted";
  footer.append(total, date);

  if (order.requiresPrescriptionReview) {
    const rxNotice = document.createElement("p");
    rxNotice.className = "prescription-review-note";
    rxNotice.textContent = "Prescription review is required before fulfillment.";
    card.append(heading, rxNotice, itemList, footer);
  } else {
    card.append(heading, itemList, footer);
  }

  const supportAttachments = order.supportDocuments && typeof order.supportDocuments === "object"
    ? order.supportDocuments
    : {};
  const supportDefinitions = [
    ["prescription", "Prescription"],
    ["medicalSupport", "Test result or medical recommendation"]
  ];
  const attachmentSection = document.createElement("div");
  attachmentSection.className = "order-support-documents";
  supportDefinitions.forEach(([key, label]) => {
    const attachment = supportAttachments[key];
    if (!attachment || typeof attachment.storagePath !== "string") return;

    const row = document.createElement("div");
    row.className = "order-support-document";
    const description = document.createElement("span");
    const sizeInKb = Number.isInteger(attachment.sizeBytes)
      ? Math.max(1, Math.ceil(attachment.sizeBytes / 1024))
      : 0;
    description.textContent = `${label}${sizeInKb ? ` · ${sizeInKb} KB` : ""}`;
    const status = document.createElement("span");
    status.className = "order-support-document-status";
    status.setAttribute("role", "status");
    const loadButton = document.createElement("button");
    loadButton.type = "button";
    loadButton.className = "button button-outline";
    loadButton.textContent = "Load securely";
    loadButton.addEventListener("click", async () => {
      loadButton.disabled = true;
      loadButton.textContent = "Loading…";
      status.textContent = "";
      try {
        const bytes = await getBytes(storageRef(storage, attachment.storagePath), 10 * 1024 * 1024);
        const blob = new Blob([bytes], { type: attachment.contentType });
        const blobUrl = URL.createObjectURL(blob);
        const extension = attachment.contentType === "application/pdf"
          ? "pdf"
          : attachment.contentType === "image/png" ? "png" : "jpg";
        const downloadLink = document.createElement("a");
        downloadLink.className = "button button-outline";
        downloadLink.href = blobUrl;
        downloadLink.download = `EDI-order-${id}-${key}.${extension}`;
        downloadLink.textContent = `Download ${label.toLowerCase()}`;
        loadButton.replaceWith(downloadLink);
        status.textContent = "Private file ready.";
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5 * 60 * 1000);
      } catch (error) {
        console.error("Could not load a private order attachment:", error);
        loadButton.disabled = false;
        loadButton.textContent = "Retry";
        status.textContent = "Could not load this attachment. Check Storage Rules and try again.";
        status.classList.add("status-error");
      }
    });
    row.append(description, loadButton, status);
    attachmentSection.append(row);
  });
  if (attachmentSection.childElementCount) card.append(attachmentSection);

  const controls = document.createElement("form");
  controls.className = "order-status-form";
  const label = document.createElement("label");
  label.textContent = "Update status";
  const select = document.createElement("select");
  select.setAttribute("aria-label", `Update status for order from ${order.userEmail || "customer"}`);
  orderStatuses.forEach((status) => select.add(new Option(status, status)));
  select.value = orderStatuses.includes(order.status) ? order.status : "pending";
  const updateButton = document.createElement("button");
  updateButton.type = "submit";
  updateButton.className = "button button-outline";
  updateButton.textContent = "Save status";
  label.append(select);
  controls.append(label, updateButton);
  controls.addEventListener("submit", async (event) => {
    event.preventDefault();
    updateButton.disabled = true;
    try {
      await updateDoc(doc(db, "orders", id), {
        status: select.value,
        updatedAt: serverTimestamp()
      });
      state.textContent = select.value;
      state.className = `order-state order-state-${select.value}`;
      setOrdersStatus("Order status updated.", false);
    } catch (error) {
      console.error("Could not update order status:", error);
      setOrdersStatus(error.message || "Order status could not be updated.", true);
    } finally {
      updateButton.disabled = false;
    }
  });
  card.append(controls);
  ordersList.append(card);
}

refreshOrdersButton.addEventListener("click", loadOrders);
refreshUsersButton.addEventListener("click", loadUsers);
refreshProductsButton.addEventListener("click", loadProducts);
cancelEditButton.addEventListener("click", resetProductForm);
tabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activateAdminTab(button.dataset.adminTab);
    if (button.dataset.adminTab === "products") loadProducts();
    if (button.dataset.adminTab === "orders") loadOrders();
    if (button.dataset.adminTab === "users") loadUsers();
  });
});

onAuthStateChanged(auth, async (user) => {
  const check = ++authCheck;
  currentAdmin = null;
  setupNotice.classList.add("hidden");
  adminTabs.classList.add("hidden");
  productsPanel.classList.add("hidden");
  productForm.classList.add("hidden");
  ordersSection.classList.add("hidden");
  usersSection.classList.add("hidden");
  ordersList.replaceChildren();
  usersTableBody.replaceChildren();
  loginForm.classList.toggle("hidden", Boolean(user));
  googleButton.classList.toggle("hidden", Boolean(user));
  signOutButton.classList.toggle("hidden", !user);

  if (!user) {
    authStatus.textContent = "Sign in with your administrator account. New admin accounts are provisioned separately.";
    return;
  }

  authStatus.textContent = `Signed in as ${user.email || user.displayName || "account"}. Verifying administrator access…`;
  try {
    const adminSnapshot = await getDoc(doc(db, "admins", user.uid));
    if (check !== authCheck || auth.currentUser?.uid !== user.uid) return;
    if (adminSnapshot.exists() && adminSnapshot.data().enabled === true) {
      currentAdmin = user;
      authStatus.textContent = `Administrator signed in as ${user.email || user.displayName || "account"}.`;
      adminTabs.classList.remove("hidden");
      productForm.classList.remove("hidden");
      activateAdminTab("products");
      await Promise.all([loadProducts(), loadOrders(), loadUsers()]);
      return;
    }
    authStatus.textContent = `Signed in as ${user.email || user.displayName || "account"}, but this is not an administrator account.`;
    adminUid.textContent = `UID: ${user.uid}`;
    setupNotice.classList.remove("hidden");
  } catch (error) {
    if (check !== authCheck) return;
    console.error("Could not verify administrator access:", error);
    authStatus.textContent = "Could not verify administrator access. Check the Firestore security rules.";
  }
});

productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formStatus.textContent = "";
  formStatus.classList.remove("status-error");
  publishButton.disabled = true;
  publishButton.textContent = "Publishing…";

  try {
    const formData = new FormData(productForm);
    const name = String(formData.get("name")).trim();
    const category = String(formData.get("category")).trim();
    const description = String(formData.get("description")).trim();
    const price = Number(formData.get("price"));
    const stock = Number(formData.get("stock"));
    const imageFile = formData.get("image");
    const requiresPrescription = formData.get("requiresPrescription") === "on";

    if (!name || !category || !description || !Number.isFinite(price) || price < 0 ||
        !Number.isInteger(stock) || stock < 0) {
      throw new Error("Enter a product name, category, description, valid price, and whole-number stock quantity.");
    }
    if (imageFile.size > 5 * 1024 * 1024) {
      throw new Error("The image must be smaller than 5 MB.");
    }
    if (imageFile.size && !["image/jpeg", "image/png", "image/webp"].includes(imageFile.type)) {
      throw new Error("Choose a JPG, PNG, or WebP image.");
    }

    let imageUrl = editingProductData?.imageUrl || "";
    if (imageFile.size) {
      setFormStatus("Uploading image to Cloudinary…", false);
      imageUrl = await uploadProductImage(imageFile);
    }

    const productData = {
      name,
      category,
      description,
      price,
      stock,
      requiresPrescription,
      imageUrl
    };
    if (editingProductId) {
      await updateDoc(doc(db, "products", editingProductId), productData);
    } else {
      await addDoc(collection(db, "products"), {
        ...productData,
        createdAt: serverTimestamp()
      });
    }

    const message = editingProductId
      ? "Product updated in the catalog."
      : "Product published. It is now available in the catalog.";
    resetProductForm();
    setFormStatus(message, false);
    await loadProducts();
  } catch (error) {
    console.error("Product publishing failed:", error);
    setFormStatus(error.message || "The product could not be published. Check your connection and Firebase permissions.", true);
  } finally {
    publishButton.disabled = false;
    if (editingProductId) publishButton.textContent = "Save changes";
    else publishButton.innerHTML = 'Publish product <span aria-hidden="true">→</span>';
  }
});
