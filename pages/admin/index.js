import { useEffect, useState } from "react";
import { useRouter } from "next/router";

const emptyProduct = {
  name: "", description: "", price: "", priceUSD: "", category: "Accessories",
  image: "", stock: "0", featured: false,
};


const STAFF_PERMISSIONS = [
  { key: "orders.view", label: "View orders" },
  { key: "orders.update", label: "Update order status (confirm, ship, cancel)" },
  { key: "orders.archive", label: "Archive cancelled orders" },
  { key: "orders.delete", label: "Move cancelled orders to Recently Deleted" },
  { key: "orders.restore", label: "Restore archived/deleted orders" },
  { key: "products.view", label: "View products" },
  { key: "products.create", label: "Add products" },
  { key: "products.edit", label: "Edit products" },
  { key: "products.delete", label: "Delete products" },
];
const emptyStaff = { username: "", displayName: "", password: "", categoryId: "" };
const emptyCategory = { name: "", role: "worker", permissions: ["orders.view"] };

async function readJson(response) {
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(emptyProduct);
  const [editingId, setEditingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [orders, setOrders] = useState([]);
  const [ordersError, setOrdersError] = useState("");
  const [activeSection, setActiveSection] = useState("Overview");
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState("Confirmed");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [staffMembers, setStaffMembers] = useState([]);
  const [staffCategories, setStaffCategories] = useState([]);
  const [categoryForm, setCategoryForm] = useState(emptyCategory);
  const [editingCategoryId, setEditingCategoryId] = useState("");
  const [staffForm, setStaffForm] = useState(emptyStaff);
  const [editingStaffId, setEditingStaffId] = useState("");
  const [staffBusy, setStaffBusy] = useState(false);
  const [staffError, setStaffError] = useState("");
  const [staffMessage, setStaffMessage] = useState("");
  const [ownerSettings, setOwnerSettings] = useState({ username: "", currentPassword: "", newPassword: "" });
  const [ownerSettingsBusy, setOwnerSettingsBusy] = useState(false);
  const [ownerSettingsMessage, setOwnerSettingsMessage] = useState("");
  const [ownerSettingsError, setOwnerSettingsError] = useState("");
  const [storeSettings, setStoreSettings] = useState({ maintenanceMode: false, maintenanceTitle: "We’ll be back soon", maintenanceMessage: "Our store is temporarily unavailable while we make improvements.", reopenNote: "", pauseOrders: false, announcementActive: false, announcement: "" });
  const [storeSettingsBusy, setStoreSettingsBusy] = useState(false);
  const [storeSettingsMessage, setStoreSettingsMessage] = useState("");
  const [storeSettingsError, setStoreSettingsError] = useState("");

  async function loadProducts() {
    setError("");
    const data = await readJson(await fetch("/api/admin/products"));
    setProducts(data.products);
  }

  async function loadStaff() {
    const data = await readJson(await fetch("/api/admin/staff"));
    setStaffMembers(data.staff);
    setStaffCategories(data.categories || []);
  }

  async function saveStaff(event) {
    event.preventDefault();
    setStaffBusy(true);
    setStaffError("");
    setStaffMessage("");
    try {
      const wasEditing = !!editingStaffId;
      const endpoint = editingStaffId ? "/api/admin/staff/" + encodeURIComponent(editingStaffId) : "/api/admin/staff";
      const body = editingStaffId
        ? { displayName: staffForm.displayName, categoryId: staffForm.categoryId, ...(staffForm.password ? { password: staffForm.password } : {}) }
        : staffForm;
      await readJson(await fetch(endpoint, { method: editingStaffId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
      setStaffForm(emptyStaff);
      setEditingStaffId("");
      await loadStaff();
      setStaffMessage(wasEditing ? "Staff account updated." : "Staff account created.");
    } catch (err) { setStaffError(err.message || "Staff account could not be saved."); }
    finally { setStaffBusy(false); }
  }

  async function saveCategory(event) {
    event.preventDefault();
    setStaffBusy(true); setStaffError(""); setStaffMessage("");
    try {
      const endpoint = editingCategoryId ? "/api/admin/staff/categories/" + encodeURIComponent(editingCategoryId) : "/api/admin/staff/categories";
      const wasEditing = !!editingCategoryId;
      await readJson(await fetch(endpoint, { method: wasEditing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(categoryForm) }));
      setCategoryForm(emptyCategory); setEditingCategoryId("");
      await loadStaff(); setStaffMessage(wasEditing ? "Staff category updated." : "Staff category created.");
    } catch (err) { setStaffError(err.message || "Staff category could not be saved."); }
    finally { setStaffBusy(false); }
  }

  function editCategory(category) {
    setEditingCategoryId(category.id);
    setCategoryForm({ name: category.name, role: category.role, permissions: category.permissions || [] });
  }

  async function toggleCategoryActive(category) {
    const active = !category.active;
    if (!window.confirm((active ? "Reactivate" : "Deactivate") + " category " + category.name + "? Deactivation also disables assigned staff accounts.")) return;
    try {
      await readJson(await fetch("/api/admin/staff/categories/" + encodeURIComponent(category.id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active }) }));
      await loadStaff();
    } catch (err) { setStaffError(err.message || "Category status could not be changed."); }
  }

  async function toggleStaffActive(member) {
    const action = member.active ? "deactivate" : "reactivate";
    if (!window.confirm("Are you sure you want to " + action + " " + member.displayName + "?")) return;
    try {
      await readJson(await fetch("/api/admin/staff/" + encodeURIComponent(member.id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active: !member.active }) }));
      await loadStaff();
    } catch (err) { setStaffError(err.message || "Account status could not be changed."); }
  }

  function editStaff(member) {
    setEditingStaffId(member.id);
    setStaffForm({ username: member.username, displayName: member.displayName, password: "", categoryId: member.categoryId || "" });
    setStaffMessage("");
    setStaffError("");
  }

  async function loadStoreSettings() {
    const data = await readJson(await fetch("/api/admin/store-settings"));
    setStoreSettings((current) => ({ ...current, ...data.settings }));
  }

  async function saveStoreSettings(event) {
    event.preventDefault();
    if (storeSettings.maintenanceMode && !window.confirm("Enable maintenance mode? Visitors will no longer be able to use the storefront until you turn it off.")) return;
    if (!storeSettings.maintenanceMode && !window.confirm("Save these store controls?")) return;
    setStoreSettingsBusy(true); setStoreSettingsError(""); setStoreSettingsMessage("");
    try {
      const data = await readJson(await fetch("/api/admin/store-settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(storeSettings) }));
      setStoreSettings((current) => ({ ...current, ...data.settings }));
      setStoreSettingsMessage("Store controls saved.");
    } catch (err) { setStoreSettingsError(err.message || "Store controls could not be saved."); }
    finally { setStoreSettingsBusy(false); }
  }

  async function saveOwnerSettings(event) {
    event.preventDefault();
    setOwnerSettingsBusy(true);
    setOwnerSettingsError("");
    setOwnerSettingsMessage("");
    try {
      const data = await readJson(await fetch("/api/admin/owner-account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ownerSettings),
      }));
      setOwnerSettings((current) => ({ ...current, username: data.username, currentPassword: "", newPassword: "" }));
      setCurrentUser((current) => current ? { ...current, username: data.username } : current);
      setOwnerSettingsMessage("Owner login details updated. Use the new credentials next time you sign in.");
    } catch (err) {
      setOwnerSettingsError(err.message || "Owner settings could not be saved.");
    } finally {
      setOwnerSettingsBusy(false);
    }
  }

  async function loadOrders(section = activeSection) {
    const view = section === "Recently Deleted" ? "trash" : section === "Archived Orders" ? "archived" : "active";
    const data = await readJson(await fetch("/api/admin/orders?view=" + view));
    setOrders(data.orders);
    setSelectedOrderIds([]);
  }

  async function orderAction(id, action) {
    const prompts = {
      trash: "Move this order to Recently Deleted? It will be permanently deleted after 30 days unless restored.",
      archive: "Archive this cancelled order? You can restore it later.",
      restore: "Restore this order?"
    };
    if (prompts[action] && !window.confirm(prompts[action])) return;
    setOrdersError("");
    try {
      await readJson(await fetch("/api/admin/orders/" + encodeURIComponent(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      }));
      await loadOrders(activeSection);
    } catch (err) {
      setOrdersError(err.message || "Order action failed.");
    }
  }

  async function bulkOrderAction(action, status) {
    if (!selectedOrderIds.length || bulkBusy) return;
    const labels = { trash: "move the selected cancelled orders to Recently Deleted", archive: "archive the selected cancelled orders", restore: "restore the selected orders", status: "change the status of the selected orders to " + status };
    const count = selectedOrderIds.length;
    if (!window.confirm("Are you sure you want to " + labels[action] + " (" + count + " orders)?")) return;
    setBulkBusy(true);
    setOrdersError("");
    try {
      const data = await readJson(await fetch("/api/admin/orders/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedOrderIds, action, status }),
      }));
      setSelectedOrderIds([]);
      await loadOrders(activeSection);
      setOrdersError(data.message || (data.updated + " orders updated."));
    } catch (err) {
      setOrdersError(err.message || "Bulk order action failed.");
    } finally {
      setBulkBusy(false);
    }
  }

  function toggleOrderSelection(id, checked) {
    setSelectedOrderIds((current) => checked ? (current.includes(id) ? current : [...current, id]) : current.filter((value) => value !== id));
  }

  function changeSection(section) {
    setActiveSection(section);
    if (section === "Staff") loadStaff().catch((err) => setStaffError(err.message || "Staff accounts could not be loaded."));
    if (section === "Settings" && currentUser?.role === "owner") loadStoreSettings().catch((err) => setStoreSettingsError(err.message || "Store controls could not be loaded."));
    if (["Recently Deleted", "Archived Orders", "All Orders", "Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"].includes(section)) {
      loadOrders(section).catch((err) => setOrdersError(err.message || "Orders could not be loaded."));
    }
  }

  async function updateOrderStatus(id, status) {
    setOrdersError("");
    try {
      await readJson(await fetch("/api/admin/orders/" + encodeURIComponent(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      }));
      await loadOrders();
    } catch (err) {
      setOrdersError(err.message || "Order status could not be updated.");
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/admin/session")
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        if (!data.authenticated) router.replace("/admin/login");
        else {
          setCurrentUser(data.user);
          if (data.user?.role === "owner") setOwnerSettings((current) => ({ ...current, username: data.user.username || "owner" }));
          const permissions = data.user?.permissions || [];
          const isOwner = data.user?.role === "owner";
          const tasks = [];
          if (isOwner || permissions.includes("products.view")) tasks.push(loadProducts());
          if (isOwner || permissions.includes("orders.view")) tasks.push(loadOrders());
          Promise.all(tasks).catch((err) => {
            if (active) setOrdersError(err.message || "Dashboard data could not be loaded.");
          }).finally(() => {
            if (active) setLoading(false);
          });
        }
      })
      .catch(() => {
        if (active) {
          setError("Could not verify your admin session.");
          setLoading(false);
        }
      });
    return () => { active = false; };
  }, [router]);

  function change(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function editProduct(product) {
    setEditingId(product.id);
    setSelectedImage(null);
    setForm({
      name: product.name,
      description: product.description,
      price: String(product.price),
      priceUSD: product.priceUSD === null || product.priceUSD === undefined ? "" : String(product.priceUSD),
      category: product.category,
      image: product.image,
      stock: String(product.stock),
      featured: product.featured,
    });
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId("");
    setForm(emptyProduct);
    setSelectedImage(null);
  }

  async function saveProduct(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      let imageUrl = form.image;
      if (selectedImage) {
        setImageUploading(true);
        const uploadResponse = await fetch("/api/admin/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            file: selectedImage.dataUrl.split(",")[1],
            contentType: selectedImage.file.type,
            fileName: selectedImage.file.name,
          }),
        });
        const uploadData = await readJson(uploadResponse);
        imageUrl = uploadData.url;
        setImageUploading(false);
      }
      const endpoint = editingId
        ? "/api/admin/products/" + encodeURIComponent(editingId)
        : "/api/admin/products";
      const response = await fetch(endpoint, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          image: imageUrl,
          price: Number(form.price),
          priceUSD: form.priceUSD === "" ? "" : Number(form.priceUSD),
          stock: Number(form.stock),
        }),
      });
      await readJson(response);
      await loadProducts();
      setMessage(editingId ? "Product updated." : "Product added.");
      resetForm();
    } catch (err) {
      setImageUploading(false);
      setError(err.message || "Could not save product.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteProduct(product) {
    if (!window.confirm('Delete "' + product.name + '"? This cannot be undone.')) return;
    setError("");
    setMessage("");
    try {
      await readJson(await fetch("/api/admin/products/" + encodeURIComponent(product.id), {
        method: "DELETE",
      }));
      await loadProducts();
      if (editingId === product.id) resetForm();
      setMessage("Product deleted.");
    } catch (err) {
      setError(err.message || "Could not delete product.");
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
  }

  if (loading) return <main className="admin-shell"><p>Loading admin dashboard...</p></main>;

  const isOwner = currentUser?.role === "owner";
  const isAdmin = currentUser?.role === "admin";
  const hasPermission = (permission) => isOwner || !!currentUser?.permissions?.includes(permission);
  const canSeeProducts = hasPermission("products.view");
  const canSeeOrders = hasPermission("orders.view");
  const orderSections = ["All Orders", "Pending", "Confirmed", "Shipped", "Delivered", "Cancelled", "Archived Orders", "Recently Deleted"];
  const visibleOrders = ["All Orders", "Archived Orders", "Recently Deleted"].includes(activeSection)
    ? orders
    : orders.filter((order) => order.status === activeSection);
  const statusCount = (status) => orders.filter((order) => order.status === status).length;

  return (
    <main className="admin-dashboard">
      <header className="admin-topbar">
        <div><p className="admin-eyebrow">PGS SPEEDY STORE</p><h1>Admin Dashboard</h1><small>{currentUser?.displayName} · {currentUser?.role === "owner" ? "Owner" : currentUser?.role === "admin" ? "Admin" : "Worker"}</small></div>
        <div className="admin-top-actions"><a href="/">View store</a><button className="btn-ghost" onClick={logout}>Log out</button></div>
      </header>

      <div className="admin-workspace">
        <nav className="admin-sidebar" aria-label="Admin sections">
          {["Overview", ...(canSeeProducts ? ["Products"] : []), ...(canSeeOrders ? orderSections : []), ...(isOwner ? ["Staff", "Settings"] : [])].map((section) => (
            <button key={section} type="button" className={activeSection === section ? "admin-nav-item active" : "admin-nav-item"} onClick={() => changeSection(section)}>
              <span>{section}</span>
              {section === "All Orders" && <small>{orders.length}</small>}
              {["Confirmed", "Shipped", "Delivered", "Cancelled"].includes(section) && <small>{statusCount(section)}</small>}
            </button>
          ))}
        </nav>

        <div className="admin-content">
          {activeSection === "Overview" && (
            <>
              <section className="admin-panel">
                <p className="admin-eyebrow">STORE SUMMARY</p><h2>Overview</h2>
                <div className="admin-stats-grid">
                  <article className="admin-stat"><span>Products</span><strong>{products.length}</strong></article>
                  <article className="admin-stat"><span>All orders</span><strong>{orders.length}</strong></article>
                  <article className="admin-stat"><span>Awaiting confirmation</span><strong>{statusCount("Pending")}</strong></article>
                  <article className="admin-stat"><span>Shipped</span><strong>{statusCount("Shipped")}</strong></article>
                </div>
              </section>
              <section className="admin-panel">
                <div className="admin-list-heading"><h2>Recent orders</h2><button className="btn-ghost" onClick={() => changeSection("All Orders")}>View all orders</button></div>
                {orders.length === 0 ? <p className="muted">No orders have been received yet.</p> : orders.slice(0, 5).map((order) => (
                  <article className="admin-order-card" key={order.id}>
                    <div><strong>{order.orderNumber}</strong><p>{order.customer.name} · {new Date(order.createdAt).toLocaleString()}</p></div>
                    <div><strong>PKR {Number(order.total).toLocaleString("en-PK")}</strong><small>{order.status}</small></div>
                  </article>
                ))}
              </section>
            </>
          )}

          {activeSection === "Products" && (
            <>
              {(hasPermission("products.create") || hasPermission("products.edit")) && <section className="admin-panel">
                <h2>{editingId ? "Edit product" : hasPermission("products.create") ? "Add a product" : "Select a product to edit"}</h2>
                {(hasPermission("products.create") || editingId) && <form className="admin-product-form" onSubmit={saveProduct}>
                  <label>Product name<input value={form.name} onChange={(e) => change("name", e.target.value)} required maxLength={120} /></label>
                  <label>Category<input value={form.category} onChange={(e) => change("category", e.target.value)} required maxLength={80} /></label>
                  <label>Price (PKR)<input type="number" min="0" step="0.01" value={form.price} onChange={(e) => change("price", e.target.value)} required /></label>
                  <label>Price (USD, optional)<input type="number" min="0" step="0.01" value={form.priceUSD} onChange={(e) => change("priceUSD", e.target.value)} /></label>
                  <label>Stock<input type="number" min="0" step="1" value={form.stock} onChange={(e) => change("stock", e.target.value)} required /></label>
                  <label className="admin-full">Product image
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => {
                      const file = e.target.files && e.target.files[0];
                      if (!file) return;
                      if (file.size > 5 * 1024 * 1024) { setError("Image must be 5 MB or smaller."); e.target.value = ""; return; }
                      if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) { setError("Choose a JPEG, PNG, WebP or GIF image."); e.target.value = ""; return; }
                      const reader = new FileReader();
                      reader.onload = () => { setSelectedImage({ file, dataUrl: String(reader.result) }); setError(""); };
                      reader.onerror = () => setError("Could not read that image.");
                      reader.readAsDataURL(file);
                    }} />
                    <small>{selectedImage ? selectedImage.file.name : form.image ? "Current image will be kept unless you choose another." : "Choose an image from your computer (maximum 5 MB)."}</small>
                  </label>
                  {(selectedImage?.dataUrl || form.image) && <div className="admin-full"><img src={selectedImage?.dataUrl || form.image} alt="Product preview" style={{ width: 140, height: 140, objectFit: "contain", borderRadius: 8 }} /></div>}
                  <label className="admin-full">Description<textarea rows="3" value={form.description} onChange={(e) => change("description", e.target.value)} maxLength={2000} /></label>
                  <label className="admin-check"><input type="checkbox" checked={form.featured} onChange={(e) => change("featured", e.target.checked)} /> Featured product</label>
                  <div className="admin-form-actions">
                    <button className="btn-primary" type="submit" disabled={busy}>{imageUploading ? "Uploading image..." : busy ? "Saving..." : editingId ? "Save changes" : "Add product"}</button>
                    {editingId && <button className="btn-ghost" type="button" onClick={resetForm}>Cancel edit</button>}
                  </div>
                </form>}
                {!hasPermission("products.create") && !editingId && <p className="muted">Choose Edit on a product below to change it.</p>}
                {message && <p className="admin-success" role="status">{message}</p>}
                {error && <p className="admin-error" role="alert">{error}</p>}
              </section>}
              {canSeeProducts && <section className="admin-panel">
                <div className="admin-list-heading"><h2>Products</h2><span>{products.length} listed</span></div>
                {products.length === 0 ? <p className="muted">No products found.</p> : (
                  <div className="admin-product-list">
                    {products.map((product) => (
                      <article className="admin-product-row" key={product.id}>
                        <div className="admin-product-info">
                          {product.image && <img src={product.image} alt="" />}
                          <div><strong>{product.name}</strong><p>{product.category} · PKR {product.price.toLocaleString("en-PK")} · Stock: {product.stock}</p><small>{product.active ? "Active" : "Hidden"}{product.featured ? " · Featured" : ""}</small></div>
                        </div>
                        <div className="admin-row-actions">
                          {hasPermission("products.edit") && <button className="btn-ghost" onClick={() => editProduct(product)}>Edit</button>}
                          {hasPermission("products.delete") && <button className="btn-danger" onClick={() => deleteProduct(product)}>Delete</button>}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>}
            </>
          )}

          {orderSections.includes(activeSection) && (
            <section className="admin-panel">
              <div className="admin-list-heading"><div><p className="admin-eyebrow">ORDER MANAGEMENT</p><h2>{activeSection}</h2></div><span>{visibleOrders.length} orders</span></div>
              {activeSection === "Recently Deleted" && <p className="muted">Orders remain here for 30 days. They are then permanently removed automatically.</p>}
              {activeSection === "Archived Orders" && <p className="muted">Archived orders are hidden from the active order lists and can be restored.</p>}
              {ordersError && <p className="admin-error" role="status">{ordersError}</p>}
              {visibleOrders.length > 0 && <div className="admin-list-heading" style={{ flexWrap: "wrap", gap: 12 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8 }}><input type="checkbox" checked={visibleOrders.length > 0 && visibleOrders.every((order) => selectedOrderIds.includes(order.id))} onChange={(event) => setSelectedOrderIds(event.target.checked ? visibleOrders.map((order) => order.id) : [])} /> Select all ({visibleOrders.length})</label>
                <span>{selectedOrderIds.length} selected</span>
                <div className="admin-row-actions" style={{ flexWrap: "wrap" }}>
                  {!["Recently Deleted", "Archived Orders"].includes(activeSection) && hasPermission("orders.update") && <><select aria-label="Bulk status" value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value)}>{["Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"].map((status) => <option key={status} value={status}>{status}</option>)}</select><button className="btn-primary" disabled={!selectedOrderIds.length || bulkBusy} onClick={() => bulkOrderAction("status", bulkStatus)}>{bulkBusy ? "Working..." : "Update selected status"}</button></>}
                  {activeSection === "Cancelled" && hasPermission("orders.archive") && <button className="btn-ghost" disabled={!selectedOrderIds.length || bulkBusy} onClick={() => bulkOrderAction("archive")}>Archive selected</button>}{activeSection === "Cancelled" && hasPermission("orders.delete") && <button className="btn-danger" disabled={!selectedOrderIds.length || bulkBusy} onClick={() => bulkOrderAction("trash")}>Delete selected</button>}
                  {["Recently Deleted", "Archived Orders"].includes(activeSection) && hasPermission("orders.restore") && <button className="btn-ghost" disabled={!selectedOrderIds.length || bulkBusy} onClick={() => bulkOrderAction("restore")}>Restore selected</button>}
                </div>
              </div>}
              {visibleOrders.length === 0 ? <p className="muted">No {activeSection.toLowerCase()} found.</p> : (
                <div className="admin-product-list">
                  {visibleOrders.map((order) => (
                    <article className="admin-order-card detailed" key={order.id}>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}><input type="checkbox" checked={selectedOrderIds.includes(order.id)} onChange={(event) => toggleOrderSelection(order.id, event.target.checked)} /> Select order</label>
                      <div className="admin-order-main">
                        <div>
                          <strong>{order.orderNumber}</strong>
                          <p>{order.customer.name} · {order.customer.phone}</p>
                          <p>{order.customer.address}</p>
                          <small>{new Date(order.createdAt).toLocaleString()} · {order.paymentMethod} · {order.paymentStatus}</small>
                        </div>
                        <div className="admin-order-status">
                          <strong>PKR {Number(order.total).toLocaleString("en-PK")}</strong>
                          {activeSection !== "Recently Deleted" && activeSection !== "Archived Orders" && hasPermission("orders.update") && <select aria-label={"Status for " + order.orderNumber} value={order.status} onChange={(event) => updateOrderStatus(order.id, event.target.value)}>
                            {["Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"].map((status) => <option key={status} value={status}>{status}</option>)}
                          </select>}
                          {activeSection === "Cancelled" && <div className="admin-row-actions">
                            {hasPermission("orders.archive") && <button className="btn-ghost" onClick={() => orderAction(order.id, "archive")}>Archive</button>}
                            {hasPermission("orders.delete") && <button className="btn-danger" onClick={() => orderAction(order.id, "trash")}>Delete</button>}
                          </div>}
                          {(activeSection === "Recently Deleted" || activeSection === "Archived Orders") && hasPermission("orders.restore") && <button className="btn-ghost" onClick={() => orderAction(order.id, "restore")}>Restore</button>}
                        </div>
                      </div>
                      <ul>{order.items.map((item, index) => <li key={item.productId + "-" + index}>{item.name} × {item.quantity} — PKR {Number(item.lineTotal).toLocaleString("en-PK")}</li>)}</ul>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}


          {activeSection === "Staff" && isOwner && (
            <>
              <section className="admin-panel">
                <p className="admin-eyebrow">TEAM ACCESS</p>
                <h2>{editingStaffId ? "Edit staff account" : "Create staff account"}</h2>
                <p className="muted">Owner has every permission. Admin and Worker accounts receive only the permissions selected in their assigned category. Only the Owner can reset staff passwords.</p>
                <form className="admin-product-form" onSubmit={saveStaff}>
                  {!editingStaffId && <label>Username<input value={staffForm.username} onChange={(event) => setStaffForm((v) => ({ ...v, username: event.target.value }))} required minLength={3} maxLength={30} pattern="[A-Za-z0-9._-]+" autoComplete="off" /></label>}
                  <label>Display name<input value={staffForm.displayName} onChange={(event) => setStaffForm((v) => ({ ...v, displayName: event.target.value }))} required maxLength={80} /></label>
                  <label>{editingStaffId ? "New password (leave blank to keep current)" : "Password (minimum 12 characters)"}<input type="password" value={staffForm.password} onChange={(event) => setStaffForm((v) => ({ ...v, password: event.target.value }))} required={!editingStaffId} minLength={12} maxLength={128} autoComplete="new-password" /></label>
                  <label>Staff category<select value={staffForm.categoryId} onChange={(event) => setStaffForm((v) => ({ ...v, categoryId: event.target.value }))} required><option value="">Choose a category</option>{staffCategories.filter((category) => category.active).map((category) => <option key={category.id} value={category.id}>{category.name} ({category.role === "admin" ? "Admin" : "Worker"})</option>)}</select></label>
                  <p className="muted admin-full">The category controls this account's permissions. Staff cannot grant themselves extra access.</p>
                  <div className="admin-form-actions">
                    <button className="btn-primary" type="submit" disabled={staffBusy}>{staffBusy ? "Saving..." : editingStaffId ? "Save worker" : "Create worker"}</button>
                    {editingStaffId && <button className="btn-ghost" type="button" onClick={() => { setEditingStaffId(""); setStaffForm(emptyStaff); }}>Cancel edit</button>}
                  </div>
                </form>
                {staffMessage && <p className="admin-success" role="status">{staffMessage}</p>}
                {staffError && <p className="admin-error" role="alert">{staffError}</p>}
              </section>
              <section className="admin-panel">
                <p className="admin-eyebrow">ACCESS CONTROL</p>
                <h2>{editingCategoryId ? "Edit staff category" : "Create staff category"}</h2>
                <p className="muted">Categories define exactly what each account can access. Admin is a separate operational role; it never receives Owner-only access.</p>
                <form className="admin-product-form" onSubmit={saveCategory}>
                  <label>Category name<input value={categoryForm.name} onChange={(event) => setCategoryForm((v) => ({ ...v, name: event.target.value }))} required maxLength={60} placeholder="e.g. Order Manager" /></label>
                  <label>Staff type<select value={categoryForm.role} onChange={(event) => setCategoryForm((v) => ({ ...v, role: event.target.value }))}><option value="worker">Worker</option><option value="admin">Admin</option></select></label>
                  <div className="admin-full"><strong>Permissions for this category</strong>
                    <div className="admin-permission-grid">{STAFF_PERMISSIONS.map((permission) => <label key={permission.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0" }}>
                      <input type="checkbox" checked={categoryForm.permissions.includes(permission.key)} onChange={(event) => setCategoryForm((v) => ({ ...v, permissions: event.target.checked ? [...v.permissions, permission.key] : v.permissions.filter((p) => p !== permission.key) }))} />
                      {permission.label}
                    </label>)}</div>
                  </div>
                  <div className="admin-form-actions"><button className="btn-primary" type="submit" disabled={staffBusy}>{staffBusy ? "Saving..." : editingCategoryId ? "Save category" : "Create category"}</button>{editingCategoryId && <button className="btn-ghost" type="button" onClick={() => { setEditingCategoryId(""); setCategoryForm(emptyCategory); }}>Cancel edit</button>}</div>
                </form>
                <div className="admin-list-heading"><h2>Staff categories</h2><span>{staffCategories.length} categories</span></div>
                {staffCategories.length === 0 ? <p className="muted">Create a category before creating staff accounts.</p> : staffCategories.map((category) => <article className="admin-product-row" key={category.id}>
                  <div><strong>{category.name}</strong><p>{category.role === "admin" ? "Admin" : "Worker"} · {category.active ? "Active" : "Inactive"}</p><small>{category.permissions.length} permissions</small></div>
                  <div className="admin-row-actions"><button className="btn-ghost" onClick={() => editCategory(category)}>Edit</button><button className="btn-ghost" onClick={() => toggleCategoryActive(category)}>{category.active ? "Deactivate" : "Reactivate"}</button></div>
                </article>)}
              </section>
              <section className="admin-panel">
                <div className="admin-list-heading"><h2>Staff accounts</h2><button className="btn-ghost" onClick={() => loadStaff()}>Refresh</button></div>
                {staffMembers.length === 0 ? <p className="muted">No worker accounts yet.</p> : staffMembers.map((member) => (
                  <article className="admin-product-row" key={member.id}>
                    <div><strong>{member.displayName}</strong><p>@{member.username} · {member.active ? "Active" : "Deactivated"}</p><small>{staffCategories.find((category) => category.id === member.categoryId)?.name || "Unassigned"} · {member.role === "admin" ? "Admin" : "Worker"}</small></div>
                    <div className="admin-row-actions">
                      <button className="btn-ghost" onClick={() => editStaff(member)}>Edit</button>
                      <button className="btn-ghost" onClick={() => toggleStaffActive(member)}>{member.active ? "Deactivate" : "Reactivate"}</button>
                    </div>
                  </article>
                ))}
              </section>
            </>
          )}

          {activeSection === "Settings" && isOwner && (
            <>
              <section className="admin-panel">
                <p className="admin-eyebrow">OWNER CONTROL CENTRE</p><h2>Store availability</h2>
                <p className="muted">These controls affect the public store. Only the Owner can change them. Maintenance mode blocks the storefront for visitors; the admin dashboard remains available.</p>
                <form className="admin-product-form" onSubmit={saveStoreSettings}>
                  <div className="admin-full admin-control-card"><label className="admin-toggle-row"><input type="checkbox" checked={!!storeSettings.maintenanceMode} onChange={(event) => setStoreSettings((v) => ({ ...v, maintenanceMode: event.target.checked }))} /><span><strong>Maintenance mode</strong><small>Take the public storefront temporarily offline.</small></span><em className={storeSettings.maintenanceMode ? "admin-state-on" : "admin-state-off"}>{storeSettings.maintenanceMode ? "ON" : "OFF"}</em></label></div>
                  <label>Maintenance page title<input value={storeSettings.maintenanceTitle} onChange={(event) => setStoreSettings((v) => ({ ...v, maintenanceTitle: event.target.value }))} maxLength={90} /></label>
                  <label>Estimated return message<input value={storeSettings.reopenNote} onChange={(event) => setStoreSettings((v) => ({ ...v, reopenNote: event.target.value }))} maxLength={120} placeholder="e.g. We expect to be back shortly" /></label>
                  <label className="admin-full">Message for visitors<textarea rows={3} value={storeSettings.maintenanceMessage} onChange={(event) => setStoreSettings((v) => ({ ...v, maintenanceMessage: event.target.value }))} maxLength={500} /></label>
                  <div className="admin-full admin-control-card"><label className="admin-toggle-row"><input type="checkbox" checked={!!storeSettings.pauseOrders} onChange={(event) => setStoreSettings((v) => ({ ...v, pauseOrders: event.target.checked }))} /><span><strong>Pause new orders</strong><small>Keep browsing available but reject new checkout submissions.</small></span><em className={storeSettings.pauseOrders ? "admin-state-on" : "admin-state-off"}>{storeSettings.pauseOrders ? "PAUSED" : "OPEN"}</em></label></div>
                  <div className="admin-full admin-control-card"><label className="admin-toggle-row"><input type="checkbox" checked={!!storeSettings.announcementActive} onChange={(event) => setStoreSettings((v) => ({ ...v, announcementActive: event.target.checked }))} /><span><strong>Store announcement bar</strong><small>Show a notice at the top of the public website.</small></span><em className={storeSettings.announcementActive ? "admin-state-on" : "admin-state-off"}>{storeSettings.announcementActive ? "VISIBLE" : "HIDDEN"}</em></label><label className="admin-announcement-input">Announcement text<input value={storeSettings.announcement} onChange={(event) => setStoreSettings((v) => ({ ...v, announcement: event.target.value }))} maxLength={180} placeholder="e.g. Orders placed today ship tomorrow" /></label></div>
                  <div className="admin-form-actions"><button className="btn-primary" type="submit" disabled={storeSettingsBusy}>{storeSettingsBusy ? "Saving..." : "Save store controls"}</button></div>
                </form>
                {storeSettingsMessage && <p className="admin-success" role="status">{storeSettingsMessage}</p>}
                {storeSettingsError && <p className="admin-error" role="alert">{storeSettingsError}</p>}
              </section>
              <section className="admin-panel">
                <p className="admin-eyebrow">OWNER ACCESS</p><h2>Owner Login Settings</h2>
                <p className="muted">Only the Owner can access this page. Confirm your current password before changing your username or password. New passwords must be at least 12 characters.</p>
                <form className="admin-product-form" onSubmit={saveOwnerSettings}>
                  <label>Owner username<input value={ownerSettings.username} onChange={(event) => setOwnerSettings((v) => ({ ...v, username: event.target.value }))} required minLength={3} maxLength={30} pattern="[A-Za-z0-9._-]+" autoComplete="username" /></label>
                  <label>Current password<input type="password" value={ownerSettings.currentPassword} onChange={(event) => setOwnerSettings((v) => ({ ...v, currentPassword: event.target.value }))} required autoComplete="current-password" /></label>
                  <label>New password (leave blank to keep current)<input type="password" value={ownerSettings.newPassword} onChange={(event) => setOwnerSettings((v) => ({ ...v, newPassword: event.target.value }))} minLength={12} maxLength={128} autoComplete="new-password" /></label>
                  <div className="admin-form-actions"><button className="btn-primary" type="submit" disabled={ownerSettingsBusy}>{ownerSettingsBusy ? "Saving..." : "Save owner login"}</button></div>
                </form>
                {ownerSettingsMessage && <p className="admin-success" role="status">{ownerSettingsMessage}</p>}
                {ownerSettingsError && <p className="admin-error" role="alert">{ownerSettingsError}</p>}
              </section>
              <section className="admin-panel">
                <p className="admin-eyebrow">STORE CONFIGURATION</p><h2>Payment Settings</h2>
                <p>Cash on Delivery is the only active checkout method.</p>
                <p className="muted">Easypaisa and JazzCash are not connected. Do not accept or record online payments until their payment integrations are implemented and verified.</p>
              </section>
            </>
          )}
        </div>
      </div>
    </main>
  );
}