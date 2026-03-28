# Abarrotes Admin Mobile (React Native + Expo)

Para un flujo más simple desde la raíz del proyecto, revisa [README.md](../README.md).

## Requisitos

- Node.js 18 o superior
- App **Expo Go** en tu celular (iOS/Android)
- Backend ejecutándose en `http://localhost:4000`

## Iniciar sincronización (recomendado)

1. Levanta el backend primero:
   ```bash
   cd ../backend
   npm install
   npm start
   ```
2. En otra terminal, vuelve a móvil y levanta Expo:
   ```bash
   cd ../mobile-app
   npm install
   npm start
   ```

Si usas **celular físico**, la app ahora detecta automáticamente la IP del host de Expo
y usa `http://<tu-ip-local>:4000`.

Si quieres forzar una URL manual, inicia Expo así:

```bash
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.20:4000 npm start
```

## Ejecutar

1. Entra a la carpeta móvil:
   ```bash
   cd mobile-app
   ```
2. Instala dependencias:
   ```bash
   npm install
   ```
3. Inicia Expo:
   ```bash
   npm start
   ```
4. Escanea el QR con Expo Go.

## Abrir en simulador

- iOS (macOS + Xcode):
  ```bash
  npm run ios
  ```
- Android (Android Studio):
  ```bash
  npm run android
  ```

## Funciones incluidas

- Alta/actualización de productos
- Lista de categorías de abarrotes
- Registro de ventas
- KPI de productos, stock bajo, valor de inventario y ventas del día
- Búsqueda de inventario
- Eliminación de productos
- Movimientos recientes
- Sincronización con backend compartido (web + móvil)
- Cache local con AsyncStorage para respaldo
