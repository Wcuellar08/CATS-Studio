# CATS Studio

App web (PWA) para el negocio de sublimación y artículos personalizados. Funciona en
Android, iPhone y computadora desde el navegador, y se puede "instalar" en la pantalla de inicio.

## Módulos

| Módulo | Qué hace |
|---|---|
| **Login** | Acceso con usuario y contraseña. Las cuentas las crea el dueño; si alguien olvida su contraseña debe pedírsela al dueño. |
| **Menú de usuario** | Nombre arriba a la derecha → *Ajustes* / *Cerrar sesión*. |
| **Inicio** | Resumen del día, stock bajo, próximas entregas. Espacios reservados para gráficos y recordatorios (siguiente etapa). |
| **Inventario** | Alta de artículos con **imagen obligatoria**, precio del producto (costo) y precio de venta. Al guardar se genera una **etiqueta con QR** para imprimir o compartir (también impresión de varias). |
| **Venta** | Punto de venta: buscar o **escanear el QR con la cámara**, carrito, descuento, forma de pago, cambio. Descuenta existencias y guarda historial. |
| **Cotizaciones** | Conceptos del inventario o libres, descuento, vigencia y notas. Genera **PDF** y lo comparte (WhatsApp, correo…) o lo descarga. |
| **Repostería** | Pedidos con sabor, porciones, diseño, foto de referencia, fecha de entrega, anticipo y saldo, estados y enlace a WhatsApp. |
| **Clientes** | Se registran solos al vender/cotizar/pedir; historial de compras por cliente. |
| **Reportes** (dueño) | Lo más y lo menos vendido, ganancia, ticket promedio, mejores clientes, formas de pago, por periodo. |
| **Ajustes** | Dueño: usuarios (crear, restablecer contraseña, desactivar), datos del negocio y logo para el PDF, respaldo. Empleado: aviso de que la contraseña la cambia el dueño. |

## Primer acceso

- Usuario: `admin`
- Contraseña: `admin123`

**Cámbiala** en *Ajustes → Mi contraseña* después de entrar.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera dist/ para publicar
```

> La cámara (escáner QR) solo funciona en `https://` o `localhost`. Para probar desde el
> celular hay que publicar la app (p. ej. Firebase Hosting) o usar un túnel https.

## Datos

Por ahora la información se guarda **en el navegador de cada dispositivo** (IndexedDB).
Toda la lectura/escritura pasa por `src/data/db.ts`, así que conectar **Firebase**
(Auth + Firestore + Storage) consiste en reemplazar esa capa sin tocar las pantallas.
Mientras tanto, usa *Ajustes → Respaldo de datos* para descargar una copia.

Tecnologías: React + TypeScript + Vite, `qrcode`, `html5-qrcode`, `jspdf`.
