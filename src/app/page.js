"use client";

import { useState, useEffect } from "react";

const API_BASE = "http://localhost:8080";

export default function Home() {
  const [activeTab, setActiveTab] = useState("dashboard");
  
  // States for products
  const [products, setProducts] = useState([]);
  const [newProduct, setNewProduct] = useState({ nombre: "", precio: "", stock: "" });
  
  // States for orders
  const [orders, setOrders] = useState([]);
  const [newOrder, setNewOrder] = useState({ usuarioId: "", productoId: "", cantidad: "" });
  
  // States for payments
  const [payments, setPayments] = useState([]);
  const [newPayment, setNewPayment] = useState({ ordenId: "", metodo: "tarjeta", monto: "" });
  const [selectedOrderPayments, setSelectedOrderPayments] = useState([]);
  const [selectedOrderIdForHistory, setSelectedOrderIdForHistory] = useState("");

  // States for envios
  const [envios, setEnvios] = useState([]);

  // States for health check
  const [servicesStatus, setServicesStatus] = useState({
    gateway: "CHECKING",
    productos: "CHECKING",
    ordenes: "CHECKING",
    pagos: "CHECKING",
    broker: "CHECKING",
  });

  // UI States
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState(null);

  const showNotification = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(null);
    }, 5000);
  };

  // Health checks
  const checkServicesHealth = async () => {
    const status = {
      gateway: "OFFLINE",
      productos: "OFFLINE",
      ordenes: "OFFLINE",
      pagos: "OFFLINE",
      broker: "OFFLINE",
    };

    // Check Gateway & Products
    try {
      const res = await fetch(`${API_BASE}/productos`, { method: "GET" });
      if (res.status === 200) {
        status.gateway = "ONLINE";
        status.productos = "ONLINE";
      }
    } catch (e) {}

    // Check Ordenes
    try {
      const res = await fetch(`${API_BASE}/ordenes`, { method: "GET" });
      if (res.status === 200) {
        status.ordenes = "ONLINE";
      }
    } catch (e) {}

    // Check Broker / Envios
    try {
      const res = await fetch(`${API_BASE}/ordenes/envios`, { method: "GET" });
      if (res.status === 200) {
        status.broker = "ONLINE";
      }
    } catch (e) {}

    // Check Pagos
    try {
      // Intenta consultar pagos con ID ficticio
      const res = await fetch(`${API_BASE}/pagos/orden/1`, { method: "GET" });
      if (res.status === 200 || res.status === 404) {
        status.pagos = "ONLINE";
      }
    } catch (e) {}

    setServicesStatus(status);
  };

  // Fetch all data
  const fetchData = async () => {
    setLoading(true);
    try {
      // Products
      const resProd = await fetch(`${API_BASE}/productos`);
      if (resProd.ok) {
        const data = await resProd.json();
        setProducts(data);
      }

      // Orders
      const resOrd = await fetch(`${API_BASE}/ordenes`);
      if (resOrd.ok) {
        const data = await resOrd.json();
        setOrders(data);
      }

      // Envios
      const resEnv = await fetch(`${API_BASE}/ordenes/envios`);
      if (resEnv.ok) {
        const data = await resEnv.json();
        setEnvios(data);
      }
    } catch (e) {
      showNotification("error", "Error al conectar con los microservicios.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkServicesHealth();
    fetchData();
    
    // Interval for health check
    const interval = setInterval(() => {
      checkServicesHealth();
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  // CRUD Product Actions
  const handleCreateProduct = async (e) => {
    e.preventDefault();
    const stockVal = parseInt(newProduct.stock);
    const precioVal = parseFloat(newProduct.precio);

    if (!newProduct.nombre || isNaN(precioVal) || isNaN(stockVal)) {
      showNotification("error", "Por favor completa todos los campos del producto.");
      return;
    }

    // Frontend validation: Stock > 0
    if (stockVal <= 0) {
      showNotification("error", "El campo Stock debe ser mayor a cero.");
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/productos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: newProduct.nombre,
          precio: precioVal,
          stock: stockVal,
        }),
      });

      if (res.ok) {
        showNotification("success", "Producto creado correctamente.");
        setNewProduct({ nombre: "", precio: "", stock: "" });
        fetchData();
      } else {
        const err = await res.text();
        showNotification("error", `Error al crear producto: ${err}`);
      }
    } catch (e) {
      showNotification("error", "Error de red al crear producto.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteProduct = async (id) => {
    if (!confirm("¿Estás seguro de que deseas eliminar este producto?")) return;

    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/productos/${id}`, {
        method: "DELETE",
      });

      if (res.ok) {
        showNotification("success", "Producto eliminado correctamente.");
        fetchData();
      } else {
        // Backend returns error if associated to any orders
        const errData = await res.json().catch(() => null);
        const errMsg = errData?.message || "No se puede eliminar el producto porque está asociado a una orden.";
        showNotification("error", errMsg);
      }
    } catch (e) {
      showNotification("error", "Error de red al intentar eliminar el producto.");
    } finally {
      setLoading(false);
    }
  };

  // CRUD Order Actions
  const handleCreateOrder = async (e) => {
    e.preventDefault();
    const cantidadVal = parseInt(newOrder.cantidad);

    if (!newOrder.usuarioId || !newOrder.productoId || isNaN(cantidadVal)) {
      showNotification("error", "Por favor completa todos los campos de la orden.");
      return;
    }

    // Frontend validation: Cantidad > 0
    if (cantidadVal <= 0) {
      showNotification("error", "La cantidad solicitada debe ser mayor a cero.");
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/ordenes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usuarioId: newOrder.usuarioId,
          productoId: newOrder.productoId,
          cantidad: cantidadVal,
        }),
      });

      if (res.ok) {
        showNotification("success", "Orden creada correctamente y evento de stock enviado a Kafka.");
        setNewOrder({ usuarioId: "", productoId: "", cantidad: "" });
        fetchData();
      } else {
        // Backend stock validation error
        const errData = await res.json().catch(() => null);
        const errMsg = errData?.message || "Error al registrar la orden.";
        showNotification("error", `Rechazado por el servidor: ${errMsg}`);
      }
    } catch (e) {
      showNotification("error", "Error de red al crear la orden.");
    } finally {
      setLoading(false);
    }
  };

  // Payment Actions
  const handleCreatePayment = async (e) => {
    e.preventDefault();
    const montoVal = parseFloat(newPayment.monto);

    if (!newPayment.ordenId || isNaN(montoVal) || montoVal <= 0) {
      showNotification("error", "Por favor ingresa un monto válido mayor a cero.");
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/pagos/procesar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ordenId: newPayment.ordenId,
          metodo: newPayment.metodo,
          monto: montoVal,
        }),
      });

      if (res.ok) {
        showNotification("success", "Pago registrado exitosamente. Evento enviado a Kafka.");
        setNewPayment({ ordenId: "", metodo: "tarjeta", monto: "" });
        fetchData();
        // Clear history if it's the current one
        if (selectedOrderIdForHistory === newPayment.ordenId) {
          fetchPaymentHistory(newPayment.ordenId);
        }
      } else {
        showNotification("error", "No se pudo procesar el pago. Verifica el estado de los servicios.");
      }
    } catch (e) {
      showNotification("error", "Error de red al procesar el pago.");
    } finally {
      setLoading(false);
    }
  };

  const fetchPaymentHistory = async (ordenId) => {
    if (!ordenId) return;
    setSelectedOrderIdForHistory(ordenId);
    try {
      const res = await fetch(`${API_BASE}/pagos/orden/${ordenId}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedOrderPayments(data);
      } else {
        setSelectedOrderPayments([]);
      }
    } catch (e) {
      showNotification("error", "Error al obtener historial de pagos.");
    }
  };

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-slate-950 text-slate-100 font-sans">
      
      {/* Toast Notification */}
      {notification && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-3 p-4 rounded-xl border shadow-2xl transition-all duration-300 transform translate-y-0 ${
          notification.type === "success" 
            ? "bg-emerald-950/90 border-emerald-500 text-emerald-300"
            : "bg-rose-950/90 border-rose-500 text-rose-300"
        }`}>
          <div className={`w-3 h-3 rounded-full ${notification.type === "success" ? "bg-emerald-400" : "bg-rose-400"}`} />
          <p className="text-sm font-medium">{notification.message}</p>
        </div>
      )}

      {/* Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-slate-900 border-b md:border-b-0 md:border-r border-slate-800 flex flex-col p-6 shrink-0">
        <div className="flex items-center gap-3 mb-8">
          <div className="bg-indigo-600 p-2.5 rounded-xl shadow-lg shadow-indigo-500/30">
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path>
            </svg>
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight">Ordinario U2</h1>
            <p className="text-xs text-slate-400 font-mono">Microservicios Ecosistema</p>
          </div>
        </div>

        <nav className="flex flex-col gap-1.5 flex-1">
          {[
            { id: "dashboard", label: "Dashboard", icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" },
            { id: "products", label: "Productos", icon: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" },
            { id: "orders", label: "Órdenes", icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" },
            { id: "payments", label: "Pagos", icon: "M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" },
            { id: "envios", label: "Envíos (Postgres)", icon: "M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10M13 16h6a1 1 0 001-1v-4a1 1 0 00-1-1h-2l-3-3h-2M13 16h-4" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => { setActiveTab(tab.id); fetchData(); }}
              className={`flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 text-left ${
                activeTab === tab.id
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={tab.icon}></path>
              </svg>
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="mt-auto pt-6 border-t border-slate-800 flex items-center justify-between">
          <button 
            onClick={fetchData} 
            disabled={loading}
            className="flex items-center gap-2 text-xs font-mono text-slate-400 hover:text-slate-200 transition-colors"
          >
            <svg className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 7.89M9 11l3-3m0 0l3 3m-3-3v12"></path>
            </svg>
            Actualizar Datos
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-6 md:p-10 flex flex-col max-w-6xl w-full mx-auto">

        {/* --- DASHBOARD TAB --- */}
        {activeTab === "dashboard" && (
          <div className="flex flex-col gap-8 animate-fadeIn">
            <div>
              <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Consola de Control del Ecosistema</h2>
              <p className="text-slate-400 text-sm mt-1">Monitoreo dinámico del estado de los microservicios y bases de datos.</p>
            </div>

            {/* Services Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { name: "API Gateway", port: "8080", status: servicesStatus.gateway, desc: "Punto de entrada de red" },
                { name: "Productos Service", port: "8081", status: servicesStatus.productos, desc: "MongoDB Atlas Cloud" },
                { name: "Órdenes Service", port: "8082", status: servicesStatus.ordenes, desc: "MongoDB Atlas Cloud" },
                { name: "Pagos Service", port: "8083", status: servicesStatus.pagos, desc: "Bus Kafka / MongoDB" },
                { name: "Broker BE (Envios)", port: "8084", status: servicesStatus.broker, desc: "PostgreSQL Local" },
              ].map((svc) => (
                <div key={svc.name} className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between shadow-lg">
                  <div className="flex items-start justify-between mb-4">
                    <span className="text-xs font-mono text-slate-400 px-2 py-0.5 rounded bg-slate-800">Port {svc.port}</span>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold leading-none ${
                      svc.status === "ONLINE" 
                        ? "bg-emerald-500/10 text-emerald-400"
                        : svc.status === "OFFLINE"
                        ? "bg-rose-500/10 text-rose-400"
                        : "bg-amber-500/10 text-amber-400"
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        svc.status === "ONLINE" ? "bg-emerald-400" : svc.status === "OFFLINE" ? "bg-rose-400" : "bg-amber-400 animate-pulse"
                      }`} />
                      {svc.status}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-bold text-sm tracking-tight text-slate-200">{svc.name}</h3>
                    <p className="text-xs text-slate-400 mt-1">{svc.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Architecture Overview */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
              <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                <svg className="w-5 h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
                Flujo del Examen de Unidad 2 e Integraciones de Mensajería
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-slate-300">
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/50">
                  <h4 className="font-bold text-indigo-300 mb-2 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-400" />
                    1. Generación de Orden y Stock
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Al crear una nueva orden en el front, se invoca a <strong>/ordenes</strong>. El backend valida el stock. Si existe stock suficiente, guarda la orden en MongoDB y despacha asíncronamente un mensaje a Kafka (tópico <strong>inventory_update_events</strong>) que el Broker procesa para restar el stock del producto en MongoDB Atlas.
                  </p>
                </div>
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/50">
                  <h4 className="font-bold text-indigo-300 mb-2 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-400" />
                    2. Generación de Pago y Envíos
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Al realizar un pago para una orden, se llama a <strong>/pagos/procesar</strong> en pagos-service. Éste publica un evento en Kafka (tópico <strong>payment_received_events</strong>). El broker escucha este evento y llama a ordenes-service para recalcular el pendiente. Si la orden se liquida por completo (montoPendiente &le; 0), la orden cambia a "PAGADO" y el Broker inserta el registro en la tabla de <strong>envíos</strong> en PostgreSQL.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* --- PRODUCTS TAB --- */}
        {activeTab === "products" && (
          <div className="flex flex-col gap-8 animate-fadeIn">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Catálogo de Productos</h2>
                <p className="text-slate-400 text-sm mt-1">Gestión de inventarios almacenados en MongoDB Atlas.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              {/* Product Form */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl h-fit">
                <h3 className="text-lg font-bold mb-4">Agregar Nuevo Producto</h3>
                <form onSubmit={handleCreateProduct} className="flex flex-col gap-4">
                  <div>
                    <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Nombre del Producto</label>
                    <input
                      type="text"
                      value={newProduct.nombre}
                      onChange={(e) => setNewProduct({ ...newProduct, nombre: e.target.value })}
                      placeholder="Ej. Laptop Gamer X"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Precio ($)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={newProduct.precio}
                        onChange={(e) => setNewProduct({ ...newProduct, precio: e.target.value })}
                        placeholder="Ej. 1499.99"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Stock Inicial</label>
                      <input
                        type="number"
                        value={newProduct.stock}
                        onChange={(e) => setNewProduct({ ...newProduct, stock: e.target.value })}
                        placeholder="Stock (> 0)"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                        required
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-2 w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl py-3 text-sm font-bold shadow-lg shadow-indigo-600/20 active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    {loading ? "Creando..." : "Crear Producto"}
                  </button>
                </form>
              </div>

              {/* Products Table */}
              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
                <div className="p-6 border-b border-slate-800">
                  <h3 className="text-lg font-bold">Inventario Registrado</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-950/50 text-slate-400 font-mono text-xs uppercase">
                        <th className="px-6 py-4">ID / Nombre</th>
                        <th className="px-6 py-4 text-right">Precio</th>
                        <th className="px-6 py-4 text-center">Stock</th>
                        <th className="px-6 py-4 text-center">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {products.length === 0 ? (
                        <tr>
                          <td colSpan="4" className="px-6 py-10 text-center text-slate-500 text-sm">
                            No hay productos registrados en la base de datos de MongoDB.
                          </td>
                        </tr>
                      ) : (
                        products.map((prod) => (
                          <tr key={prod.id} className="hover:bg-slate-800/20 transition-colors">
                            <td className="px-6 py-4">
                              <div className="font-bold text-slate-200">{prod.nombre}</div>
                              <div className="text-xs font-mono text-slate-500 mt-0.5">{prod.id}</div>
                            </td>
                            <td className="px-6 py-4 text-right font-semibold text-slate-200">
                              ${parseFloat(prod.precio).toFixed(2)}
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold font-mono ${
                                prod.stock > 10 
                                  ? "bg-slate-800 text-slate-300 border border-slate-700" 
                                  : prod.stock > 0 
                                  ? "bg-amber-500/10 text-amber-400 border border-amber-500/20" 
                                  : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                              }`}>
                                {prod.stock}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-center">
                              <button
                                onClick={() => handleDeleteProduct(prod.id)}
                                className="p-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-xl transition-all"
                                title="Eliminar Producto"
                              >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                                </svg>
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* --- ORDERS TAB --- */}
        {activeTab === "orders" && (
          <div className="flex flex-col gap-8 animate-fadeIn">
            <div>
              <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Gestión de Órdenes</h2>
              <p className="text-slate-400 text-sm mt-1">Registra y visualiza las órdenes de compra activas.</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              {/* Form Crear Orden */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl h-fit">
                <h3 className="text-lg font-bold mb-4">Crear Nueva Orden</h3>
                <form onSubmit={handleCreateOrder} className="flex flex-col gap-4">
                  <div>
                    <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">ID del Cliente</label>
                    <input
                      type="text"
                      value={newOrder.usuarioId}
                      onChange={(e) => setNewOrder({ ...newOrder, usuarioId: e.target.value })}
                      placeholder="Ej. CLIENTE_123"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Seleccionar Producto</label>
                    <select
                      value={newOrder.productoId}
                      onChange={(e) => setNewOrder({ ...newOrder, productoId: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                      required
                    >
                      <option value="">-- Elige un producto --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre} (${p.precio}) - Stock: {p.stock}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Cantidad</label>
                    <input
                      type="number"
                      value={newOrder.cantidad}
                      onChange={(e) => setNewOrder({ ...newOrder, cantidad: e.target.value })}
                      placeholder="Cantidad (> 0)"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-2 w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl py-3 text-sm font-bold shadow-lg shadow-indigo-600/20 active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    {loading ? "Creando..." : "Crear Orden"}
                  </button>
                </form>
              </div>

              {/* Lista de Ordenes */}
              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
                <div className="p-6 border-b border-slate-800">
                  <h3 className="text-lg font-bold">Órdenes Activas</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-950/50 text-slate-400 font-mono text-xs uppercase">
                        <th className="px-6 py-4">ID de Orden / Cliente</th>
                        <th className="px-6 py-4">Producto / Cantidad</th>
                        <th className="px-6 py-4 text-right">Total / Pendiente</th>
                        <th className="px-6 py-4 text-center">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {orders.length === 0 ? (
                        <tr>
                          <td colSpan="4" className="px-6 py-10 text-center text-slate-500 text-sm">
                            No hay órdenes registradas.
                          </td>
                        </tr>
                      ) : (
                        orders.map((ord) => {
                          const prodName = products.find((p) => p.id === ord.productoId)?.nombre || "Producto Desconocido";
                          return (
                            <tr key={ord.id} className="hover:bg-slate-800/20 transition-colors">
                              <td className="px-6 py-4">
                                <div className="font-mono text-xs text-slate-300 font-bold">{ord.id}</div>
                                <div className="text-xs text-slate-500 mt-0.5">Cliente: {ord.usuarioId}</div>
                              </td>
                              <td className="px-6 py-4">
                                <div className="text-slate-200 font-medium">{prodName}</div>
                                <div className="text-xs font-mono text-slate-500">Cant: {ord.cantidad}</div>
                              </td>
                              <td className="px-6 py-4 text-right font-mono text-xs">
                                <div className="text-slate-200 font-bold">${parseFloat(ord.montoTotal || 0).toFixed(2)}</div>
                                <div className="text-rose-400">Pendiente: ${parseFloat(ord.montoPendiente || 0).toFixed(2)}</div>
                              </td>
                              <td className="px-6 py-4 text-center">
                                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold leading-none border ${
                                  ord.status === "PAGADO"
                                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                    : "bg-amber-500/10 text-amber-400 border-amber-500/20 animate-pulse"
                                }`}>
                                  {ord.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* --- PAYMENTS TAB --- */}
        {activeTab === "payments" && (
          <div className="flex flex-col gap-8 animate-fadeIn">
            <div>
              <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Registro y Consulta de Pagos</h2>
              <p className="text-slate-400 text-sm mt-1">Registra abonos a órdenes de compra y visualiza el historial de transacciones.</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              {/* Form Registrar Pago */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl h-fit">
                <h3 className="text-lg font-bold mb-4">Registrar Nuevo Pago</h3>
                <form onSubmit={handleCreatePayment} className="flex flex-col gap-4">
                  <div>
                    <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Seleccionar Orden Pendiente</label>
                    <select
                      value={newPayment.ordenId}
                      onChange={(e) => {
                        setNewPayment({ ...newPayment, ordenId: e.target.value });
                        fetchPaymentHistory(e.target.value);
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                      required
                    >
                      <option value="">-- Elige una orden --</option>
                      {orders
                        .filter((o) => o.status !== "PAGADO")
                        .map((o) => {
                          const prodName = products.find((p) => p.id === o.productoId)?.nombre || "Producto";
                          return (
                            <option key={o.id} value={o.id}>
                              {prodName} (Cliente: {o.usuarioId}) - Pendiente: ${parseFloat(o.montoPendiente || 0).toFixed(2)}
                            </option>
                          );
                        })}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Método</label>
                      <select
                        value={newPayment.metodo}
                        onChange={(e) => setNewPayment({ ...newPayment, metodo: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                      >
                        <option value="tarjeta">Tarjeta</option>
                        <option value="efectivo">Efectivo</option>
                        <option value="transferencia">Transferencia</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-mono uppercase text-slate-400 mb-1.5">Monto ($)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={newPayment.monto}
                        onChange={(e) => setNewPayment({ ...newPayment, monto: e.target.value })}
                        placeholder="Monto a pagar"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                        required
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-2 w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl py-3 text-sm font-bold shadow-lg shadow-indigo-600/20 active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    {loading ? "Procesando..." : "Registrar Pago"}
                  </button>
                </form>
              </div>

              {/* Historial de Pagos de la orden seleccionada */}
              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl flex flex-col justify-between overflow-hidden">
                <div>
                  <div className="p-6 border-b border-slate-800 flex justify-between items-center">
                    <h3 className="text-lg font-bold">Abonos Realizados</h3>
                    {selectedOrderIdForHistory && (
                      <span className="text-xs font-mono text-slate-400">Orden: {selectedOrderIdForHistory}</span>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 bg-slate-950/50 text-slate-400 font-mono text-xs uppercase">
                          <th className="px-6 py-4">ID de Pago</th>
                          <th className="px-6 py-4">Método</th>
                          <th className="px-6 py-4 text-right">Monto</th>
                          <th className="px-6 py-4 text-center">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/50">
                        {!selectedOrderIdForHistory ? (
                          <tr>
                            <td colSpan="4" className="px-6 py-10 text-center text-slate-500 text-sm">
                              Selecciona una orden en el formulario para consultar sus pagos asociados.
                            </td>
                          </tr>
                        ) : selectedOrderPayments.length === 0 ? (
                          <tr>
                            <td colSpan="4" className="px-6 py-10 text-center text-slate-500 text-sm">
                              Esta orden no registra abonos aún.
                            </td>
                          </tr>
                        ) : (
                          selectedOrderPayments.map((pay) => (
                            <tr key={pay.id} className="hover:bg-slate-800/20 transition-colors">
                              <td className="px-6 py-4 font-mono text-xs text-slate-400">{pay.id}</td>
                              <td className="px-6 py-4 font-medium text-slate-200 capitalize">{pay.metodo}</td>
                              <td className="px-6 py-4 text-right font-bold text-slate-200">
                                ${parseFloat(pay.monto || 0).toFixed(2)}
                              </td>
                              <td className="px-6 py-4 text-center">
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                  {pay.status}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Seleccionador rapido de historial de ordenes pagadas */}
                <div className="p-4 border-t border-slate-800 bg-slate-950/30 flex items-center justify-between text-xs text-slate-400">
                  <span>Consultar órdenes liquidadas:</span>
                  <div className="flex gap-2">
                    {orders
                      .filter((o) => o.status === "PAGADO")
                      .slice(0, 3)
                      .map((o) => (
                        <button
                          key={o.id}
                          onClick={() => fetchPaymentHistory(o.id)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 hover:text-slate-200 transition-colors"
                        >
                          Orden {o.id.substring(o.id.length - 4)}
                        </button>
                      ))}
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* --- ENVIOS TAB --- */}
        {activeTab === "envios" && (
          <div className="flex flex-col gap-8 animate-fadeIn">
            <div>
              <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Envíos Programados (Base de Datos PostgreSQL)</h2>
              <p className="text-slate-400 text-sm mt-1">
                Visualización de la tabla <code>envios</code> en PostgreSQL relacional, sincronizada asíncronamente vía Kafka al liquidar las órdenes.
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
              <div className="p-6 border-b border-slate-800 flex justify-between items-center">
                <h3 className="text-lg font-bold">Bitácora de Envíos Realizados</h3>
                <span className="text-xs font-mono text-slate-400 px-3 py-1 rounded-xl bg-slate-950">PostgreSQL Local</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/50 text-slate-400 font-mono text-xs uppercase">
                      <th className="px-6 py-4">ID de Envío (Postgres)</th>
                      <th className="px-6 py-4">ID de Orden (Mongo)</th>
                      <th className="px-6 py-4">Fecha de Envío</th>
                      <th className="px-6 py-4 text-center">Estatus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {envios.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="px-6 py-10 text-center text-slate-500 text-sm">
                          No se registran envíos en PostgreSQL. Liquida una orden para gatillar este evento de forma asíncrona.
                        </td>
                      </tr>
                    ) : (
                      envios.map((env) => (
                        <tr key={env.id} className="hover:bg-slate-800/20 transition-colors">
                          <td className="px-6 py-4 font-mono font-bold text-slate-300">#{env.id}</td>
                          <td className="px-6 py-4 font-mono text-xs text-slate-400">{env.ordenId}</td>
                          <td className="px-6 py-4 text-slate-300 text-xs">
                            {env.createdAt ? new Date(env.createdAt).toLocaleString() : "Fecha no registrada"}
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                              {env.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

      </main>
    </div>
  );
}
