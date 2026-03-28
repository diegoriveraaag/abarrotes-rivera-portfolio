# Backend Abarrotes (API + SQLite)

Para un flujo más simple desde la raíz del proyecto, revisa [README.md](../README.md).

## Ejecutar backend

```bash
cd backend
npm install
npm start
```

API por defecto: `http://localhost:4000`

## Endpoints

- `GET /api/health`
- `POST /api/auth/login`
- `GET /api/state` (requiere token Bearer)
- `POST /api/products` (requiere token Bearer)
- `POST /api/sales` (requiere token Bearer)
- `DELETE /api/products/:id` (requiere token Bearer)

## Usuario inicial de acceso

- Usuario: `admin`
- Contraseña: `admin123`

## Nota de sincronización móvil

En React Native, si usas celular físico, cambia `API_BASE_URL` en `mobile-app/App.js` por la IP local de tu Mac, por ejemplo:
`http://192.168.1.20:4000`
