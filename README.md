# Sistema de Abarrotes Rivera

Aplicación de inventario y ventas para tienda de abarrotes, con:

- Panel web para administración.
- App móvil (Expo/React Native) para operación en campo.
- API REST con Node.js + Express + SQLite.

## Resumen para reclutadores

Este proyecto demuestra:

- Diseño e implementación full stack.
- Integración de cliente web y cliente móvil contra un backend compartido.
- Autenticación con token Bearer.
- Persistencia local con SQLite.
- Flujo de trabajo con scripts de automatización para desarrollo.

## Stack técnico

- Frontend web: HTML, CSS, JavaScript.
- App móvil: React Native + Expo.
- Backend: Node.js + Express.
- Base de datos: SQLite.

## Funcionalidades principales

- Inicio/cierre de sesión.
- Alta y baja de productos.
- Registro de ventas.
- Cálculo de KPIs (productos, stock bajo, valor de inventario, ventas del día).
- Historial de movimientos y eliminación de movimientos.
- Búsqueda de inventario.
- Sincronización entre web y móvil con la misma API.

## Estructura del proyecto

```text
.
├── index.html
├── styles.css
├── app.js
├── backend/
│   ├── server.js
│   └── package.json
├── mobile-app/
│   ├── App.js
│   └── package.json
└── scripts/
```

## Credenciales demo

- Usuario: admin
- Contraseña: admin123

## Cómo ejecutar (paso a paso)

### 1) Instalar dependencias

En la raíz del proyecto:

```bash
npm run backend:install
npm run mobile:install
```

### 2) Iniciar backend

```bash
npm run backend:start
```

API por defecto:

```text
http://localhost:4000
```

### 3) Probar app móvil (Expo)

En otra terminal:

```bash
npm run mobile:start
```

Si usas celular físico, puedes actualizar IP automáticamente:

```bash
npm run mobile:set-ip
```

### 4) Flujo rápido en un solo comando

```bash
npm run dev:mobile
```

### 5) Abrir versión web

Abre [index.html](index.html) en el navegador y usa las credenciales demo.
Si prefieres, puedes abrirlo con Live Server.

## Scripts útiles

- `npm run health`: valida que la API esté activa.
- `npm run state`: muestra estado global en JSON.
- `npm run db:products`: muestra productos guardados.
- `npm run db:movements`: muestra movimientos guardados.
- `npm run clean:deps`: limpia dependencias locales.

## Endpoints principales

- GET /api/health
- POST /api/auth/login
- GET /api/state
- POST /api/products
- POST /api/sales
- DELETE /api/products/:id
- DELETE /api/movements/:id
- DELETE /api/movements

## Contenido del repositorio

En este repositorio incluí el código fuente completo de la solución:

- Frontend web: [index.html](index.html), [styles.css](styles.css), [app.js](app.js)
- Backend: [backend](backend)
- Aplicación móvil: [mobile-app](mobile-app)
- Scripts de apoyo: [scripts](scripts)
- Configuración y documentación: [package.json](package.json), [README.md](README.md), [.gitignore](.gitignore)
- Recurso visual principal: [logo-abarrotes-rivera.png](logo-abarrotes-rivera.png)

Los archivos locales de entorno, dependencias y base de datos de desarrollo se excluyen automáticamente mediante [.gitignore](.gitignore).

## Notas de calidad

- El repositorio está preparado para separar datos locales (SQLite) del código fuente.
- La carpeta de scripts simplifica tareas repetitivas y mejora la experiencia de ejecución.
