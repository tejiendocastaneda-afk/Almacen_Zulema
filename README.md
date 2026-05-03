# ✨ Almacén Zulema — Sistema de gestión

## ▶️ CÓMO ARRANCAR

### Windows
```
Doble clic en: iniciar.bat
```

### Mac / Linux
```bash
bash iniciar.sh
```

### Manual
```bash
cd backend
npm install
node server.js
```

Luego abre: **http://localhost:3000**

---

## 🔑 CREDENCIALES

| Campo | Valor |
|---|---|
| Email | admin@zulema.com |
| Clave | admin1234 |

---

## 📸 CÓMO SUBIR FOTOS A LOS PRODUCTOS

1. Ve al módulo **Inventario**
2. Haz clic en **"+ Nuevo producto"** o en **"✏️ Editar"**
3. En la sección de foto, haz clic en el área punteada
4. Selecciona la foto desde tu computador (JPG, PNG, WEBP — máx. 5MB)
5. La foto se guarda automáticamente con el producto

> 💡 **Tip:** Usa fotos cuadradas (1:1) para que se vean mejor en el catálogo del POS

---

## 📁 DÓNDE QUEDAN LAS FOTOS

Las fotos se guardan en la carpeta:
```
frontend/uploads/
```
No borres esta carpeta o perderás las fotos de los productos.

---

## 🛒 MÓDULO POS

- Las fotos aparecen en las tarjetas de producto al vender
- Si un producto no tiene foto, muestra un ícono de ropa
- El código de referencia aparece en la esquina de cada tarjeta
- La descripción del producto ayuda a diferenciar referencias similares

---

## 💳 MÉTODOS DE PAGO

| Método | Recargo |
|---|---|
| Efectivo | Sin recargo |
| Daviplata | Sin recargo |
| Nequi | Sin recargo |
| Bold | Sin recargo |
| Tarjeta | +5% |
| Sistecrédito | +5% |
| Addi | +10% |

---

## 📦 APARTADOS

- Abono mínimo: **$ 20.000**
- Plazo: **30 días**
- Al vencer: aparece alerta automática al entrar al sistema
- Al cancelar: el stock se devuelve automáticamente

---

## 👥 ROLES

| Módulo | Admin | Propietario | Empleado |
|---|:---:|:---:|:---:|
| POS / Ventas | ✅ | ✅ | ✅ |
| Inventario (ver) | ✅ | ✅ | ✅ |
| Inventario (crear/editar) | ✅ | ✅ | ❌ |
| Clientes | ✅ | ✅ | ✅ |
| Apartados | ✅ | ✅ | ✅ |
| Proveedores | ✅ | ✅ | ❌ |
| Contabilidad | ✅ | ✅ | ❌ |
| Usuarios | ✅ | ❌ | ❌ |

---

## 🔧 REQUISITOS

- Node.js 18 o superior → https://nodejs.org
- Navegador moderno (Chrome recomendado)
- Sin internet requerido después de la instalación

---

## 💾 BASE DE DATOS

La base de datos se guarda automáticamente en:
```
data/zulema.db
```
Haz copias periódicas de esta carpeta para no perder tus datos.
