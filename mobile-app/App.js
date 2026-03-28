import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  NativeModules,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Picker } from "@react-native-picker/picker";

const STORAGE_KEY = "abarrotes_mobile_data_v1";
const AUTH_TOKEN_KEY = "abarrotes_mobile_auth_token_v1";
const API_BASE_URL = resolveApiBaseUrl();
const LOCAL_LOGO = require("./assets/logo-abarrotes-rivera.png");
const LOGO_URI = `${API_BASE_URL}/api/branding/logo`;
const LOW_STOCK_LIMIT = 5;
const AUTO_SYNC_INTERVAL_MS = 10000;

function resolveApiBaseUrl() {
  const manualUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (manualUrl) {
    return manualUrl;
  }

  const hostUri =
    Constants?.expoConfig?.hostUri ||
    Constants?.manifest2?.extra?.expoClient?.hostUri ||
    "";
  const hostFromHostUri = String(hostUri).split(":")[0];
  if (hostFromHostUri) {
    return `http://${hostFromHostUri}:4000`;
  }

  const scriptURL = NativeModules?.SourceCode?.scriptURL || "";
  const hostMatch = String(scriptURL).match(
    /(?:exp|exps|https?):\/\/([^/:]+)/i,
  );
  const host = hostMatch?.[1];

  if (host) {
    return `http://${host}:4000`;
  }

  return "http://localhost:4000";
}

const CATEGORIES = [
  "Granos y semillas",
  "Arroz y pastas",
  "Harinas",
  "Aceites y vinagres",
  "Sal, azúcar y endulzantes",
  "Conservas y enlatados",
  "Salsas y aderezos",
  "Especias y condimentos",
  "Dulces y chocolates",
  "Galletas",
  "Frituras y botanas",
  "Chicles y caramelos",
  "Refrescos",
  "Jugos y néctares",
  "Agua embotellada",
  "Café y té",
  "Bebidas en polvo",
  "Lácteos",
  "Huevo",
  "Pan de caja y bollería",
  "Embutidos y carnes frías",
  "Detergentes y jabones",
  "Suavizantes y blanqueadores",
  "Limpiadores multiusos",
  "Papel higiénico y servilletas",
  "Bolsas y desechables",
  "Jabón corporal",
  "Shampoo y cuidado capilar",
  "Pasta dental y cepillos",
  "Desodorantes",
  "Pañales y toallas femeninas",
  "Alimento para perro",
  "Alimento para gato",
  "Accesorios para mascotas",
  "Desechables para fiesta",
  "Varios",
];

const INITIAL_STATE = {
  products: [
    {
      id: createId(),
      name: "Arroz 1kg",
      category: "Arroz y pastas",
      price: 32,
      stock: 20,
    },
    {
      id: createId(),
      name: "Azúcar 1kg",
      category: "Sal, azúcar y endulzantes",
      price: 28,
      stock: 12,
    },
    {
      id: createId(),
      name: "Leche 1L",
      category: "Lácteos",
      price: 25,
      stock: 8,
    },
  ],
  movements: [],
};

export default function App() {
  const [products, setProducts] = useState(INITIAL_STATE.products);
  const [movements, setMovements] = useState(INITIAL_STATE.movements);
  const [loaded, setLoaded] = useState(false);

  const [name, setName] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");

  const [saleProductId, setSaleProductId] = useState("");
  const [saleQty, setSaleQty] = useState("");

  const [search, setSearch] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);

  const [authToken, setAuthToken] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginUser, setLoginUser] = useState("admin");
  const [loginPassword, setLoginPassword] = useState("");
  const [showWelcomeSplash, setShowWelcomeSplash] = useState(false);
  const [currentModule, setCurrentModule] = useState("");
  const [useRemoteLogo, setUseRemoteLogo] = useState(true);

  const logoSource = useMemo(
    () => (useRemoteLogo ? { uri: LOGO_URI } : LOCAL_LOGO),
    [useRemoteLogo],
  );

  useEffect(() => {
    bootstrapAuth();
  }, []);

  useEffect(() => {
    if (!loaded) {
      return;
    }
    const payload = JSON.stringify({ products, movements });
    AsyncStorage.setItem(STORAGE_KEY, payload).catch(() => {
      Alert.alert("Error", "No se pudo guardar la información localmente.");
    });
  }, [products, movements, loaded]);

  useEffect(() => {
    if (!saleProductId && products.length > 0) {
      setSaleProductId(products[0].id);
    }
    if (products.length === 0) {
      setSaleProductId("");
    }
  }, [products, saleProductId]);

  useEffect(() => {
    let splashTimer = null;

    if (isAuthenticated) {
      setShowWelcomeSplash(true);
      splashTimer = setTimeout(() => {
        setShowWelcomeSplash(false);
      }, 3000);
    } else {
      setShowWelcomeSplash(false);
    }

    return () => {
      if (splashTimer) {
        clearTimeout(splashTimer);
      }
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !authToken) {
      return undefined;
    }

    const intervalId = setInterval(() => {
      if (!isSyncing) {
        syncStateFromServer(authToken, { silent: true });
      }
    }, AUTO_SYNC_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [isAuthenticated, authToken, isSyncing]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return products;
    }
    return products.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query),
    );
  }, [products, search]);

  const kpis = useMemo(() => {
    const lowStock = products.filter(
      (item) => item.stock <= LOW_STOCK_LIMIT,
    ).length;
    const inventoryValue = products.reduce(
      (acc, item) => acc + item.price * item.stock,
      0,
    );

    const today = new Date().toISOString().slice(0, 10);
    const salesToday = movements
      .filter((item) => item.saleAmount > 0 && item.date.startsWith(today))
      .reduce((acc, item) => acc + item.saleAmount, 0);

    return {
      totalProducts: products.length,
      lowStock,
      inventoryValue,
      salesToday,
    };
  }, [products, movements]);

  async function bootstrapAuth() {
    try {
      const storedToken = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
      if (!storedToken) {
        setIsAuthenticated(false);
        setLoaded(true);
        return;
      }

      setAuthToken(storedToken);
      setIsAuthenticated(true);
      await hydrateAndSync(storedToken);
    } catch {
      setIsAuthenticated(false);
      setLoaded(true);
    }
  }

  async function onLogin() {
    if (!loginUser.trim() || !loginPassword || isSyncing) {
      Alert.alert("Datos incompletos", "Captura usuario y contraseña.");
      return;
    }

    setIsSyncing(true);
    try {
      const payload = await requestApi(
        "/api/auth/login",
        {
          method: "POST",
          body: JSON.stringify({
            username: loginUser.trim(),
            password: loginPassword,
          }),
        },
        { includeAuth: false },
      );

      await AsyncStorage.setItem(AUTH_TOKEN_KEY, payload.token);
      setAuthToken(payload.token);
      setLoginPassword("");
      setIsAuthenticated(true);
      if (payload.state) {
        applyState(payload.state);
      } else {
        await hydrateAndSync(payload.token);
      }
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setIsSyncing(false);
    }
  }

  async function onLogout() {
    await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
    setAuthToken("");
    setIsAuthenticated(false);
  }

  async function hydrateAndSync(token) {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed.products) && Array.isArray(parsed.movements)) {
          setProducts(parsed.products);
          setMovements(parsed.movements);
        }
      }
    } catch {
      return;
    } finally {
      await syncStateFromServer(token);
    }
  }

  async function syncStateFromServer(token = authToken, options = {}) {
    const silent = options.silent === true;

    setIsSyncing(true);
    try {
      const nextState = await requestApi("/api/state", {}, { token });
      applyState(nextState);
    } catch (error) {
      if (error.statusCode === 401) {
        if (!silent) {
          Alert.alert("Sesión expirada", "Vuelve a iniciar sesión.");
        }
        await onLogout();
        return;
      }

      if (!silent) {
        Alert.alert(
          "Sin conexión al backend",
          "Usando datos locales. Inicia la API en puerto 4000 para sincronizar.",
        );
      }
      setLoaded(true);
    } finally {
      setIsSyncing(false);
    }
  }

  function applyState(nextState) {
    setProducts(Array.isArray(nextState.products) ? nextState.products : []);
    setMovements(Array.isArray(nextState.movements) ? nextState.movements : []);
    setLoaded(true);
  }

  async function onSaveProduct() {
    const parsedPrice = Number(price);
    const parsedStock = Number(stock);

    if (
      !name.trim() ||
      !category ||
      Number.isNaN(parsedPrice) ||
      Number.isNaN(parsedStock)
    ) {
      Alert.alert(
        "Datos incompletos",
        "Captura nombre, categoría, precio y stock válidos.",
      );
      return;
    }

    if (isSyncing) {
      return;
    }

    setIsSyncing(true);
    try {
      const nextState = await requestApi(
        "/api/products",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            category,
            price: parsedPrice,
            stock: parsedStock,
          }),
        },
        { token: authToken },
      );

      applyState(nextState);
      setName("");
      setPrice("");
      setStock("");
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setIsSyncing(false);
    }
  }

  async function onSale() {
    const qty = Number(saleQty);

    if (!saleProductId || Number.isNaN(qty) || qty <= 0) {
      Alert.alert("Venta inválida", "Selecciona producto y cantidad válida.");
      return;
    }

    if (isSyncing) {
      return;
    }

    setIsSyncing(true);
    try {
      const nextState = await requestApi(
        "/api/sales",
        {
          method: "POST",
          body: JSON.stringify({ productId: saleProductId, qty }),
        },
        { token: authToken },
      );
      applyState(nextState);
      setSaleQty("");
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setIsSyncing(false);
    }
  }

  async function removeProduct(id) {
    if (isSyncing) {
      return;
    }

    setIsSyncing(true);
    try {
      const nextState = await requestApi(
        `/api/products/${id}`,
        {
          method: "DELETE",
        },
        { token: authToken },
      );
      applyState(nextState);
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setIsSyncing(false);
    }
  }

  async function removeMovement(id) {
    if (isSyncing) {
      return;
    }

    Alert.alert("Eliminar movimiento", "¿Quieres eliminar este movimiento?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => {
          setIsSyncing(true);
          try {
            const nextState = await requestApi(
              `/api/movements/${id}`,
              {
                method: "DELETE",
              },
              { token: authToken },
            );
            applyState(nextState);
          } catch (error) {
            Alert.alert("Error", error.message);
          } finally {
            setIsSyncing(false);
          }
        },
      },
    ]);
  }

  async function removeAllMovements() {
    if (isSyncing) {
      return;
    }

    Alert.alert(
      "Borrar todos",
      "¿Seguro que quieres eliminar todos los movimientos?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar todo",
          style: "destructive",
          onPress: async () => {
            setIsSyncing(true);
            try {
              const nextState = await requestApi(
                "/api/movements",
                {
                  method: "DELETE",
                },
                { token: authToken },
              );
              applyState(nextState);
            } catch (error) {
              Alert.alert("Error", error.message);
            } finally {
              setIsSyncing(false);
            }
          },
        },
      ],
    );
  }

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <View style={styles.authContainer}>
          <View style={styles.authCard}>
            <Image
              source={logoSource}
              style={styles.authLogo}
              onError={() => setUseRemoteLogo(false)}
            />
            <Text style={styles.authTitle}>Acceso Abarrotes</Text>
            <Text style={styles.authSubtitle}>
              Inicia sesión para administrar inventario y ventas.
            </Text>

            <LabeledInput label="Usuario">
              <TextInput
                value={loginUser}
                onChangeText={setLoginUser}
                placeholder="admin"
                placeholderTextColor="#6b8f7a"
                autoCapitalize="none"
                style={styles.input}
              />
            </LabeledInput>

            <LabeledInput label="Contraseña">
              <TextInput
                value={loginPassword}
                onChangeText={setLoginPassword}
                placeholder="••••••••"
                placeholderTextColor="#6b8f7a"
                secureTextEntry
                style={styles.input}
              />
            </LabeledInput>

            <PrimaryButton
              title={isSyncing ? "Entrando..." : "Entrar"}
              onPress={onLogin}
            />
            <Text style={styles.authHint}>
              Usuario demo: admin · Contraseña demo: admin123
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (showWelcomeSplash) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <View style={styles.welcomeSplash}>
          <Text style={styles.welcomeTitle}>BIENVENIDOS</Text>
          <Image
            source={logoSource}
            style={styles.welcomeLogo}
            onError={() => setUseRemoteLogo(false)}
          />
          <Text style={styles.welcomeSubtitle}>
            SISTEMA DE ADMINISTRACIÓN ABARROTES RIVERA
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerBrandRow}>
            <Image
              source={logoSource}
              style={styles.headerLogo}
              onError={() => setUseRemoteLogo(false)}
            />
            <Text style={styles.headerTitle}>Administración de Abarrotes</Text>
          </View>
          <Text style={styles.headerSubtitle}>
            Control de inventario y ventas
            {isSyncing ? " · Sincronizando..." : ""}
          </Text>
          <TouchableOpacity onPress={onLogout} style={styles.logoutButton}>
            <Text style={styles.logoutButtonText}>Cerrar sesión</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.kpiGrid}>
          <KpiCard label="Productos" value={String(kpis.totalProducts)} />
          <KpiCard label="Stock bajo" value={String(kpis.lowStock)} />
          <KpiCard
            label="Valor inventario"
            value={formatCurrency(kpis.inventoryValue)}
          />
          <KpiCard label="Ventas hoy" value={formatCurrency(kpis.salesToday)} />
        </View>

        <View style={styles.menuWelcomeBox}>
          <Text style={styles.menuWelcomeTitle}>Bienvenidos</Text>
          <Image
            source={logoSource}
            style={styles.menuWelcomeLogo}
            onError={() => setUseRemoteLogo(false)}
          />
          <Text style={styles.menuWelcomeSubtitle}>
            Escoge el módulo al que quieres ingresar.
          </Text>
        </View>

        <View style={styles.modulesNav}>
          <ModuleButton
            title="Agregar producto"
            active={currentModule === "product"}
            onPress={() => setCurrentModule("product")}
          />
          <ModuleButton
            title="Registrar venta"
            active={currentModule === "sale"}
            onPress={() => setCurrentModule("sale")}
          />
          <ModuleButton
            title="Inventario"
            active={currentModule === "inventory"}
            onPress={() => setCurrentModule("inventory")}
          />
          <ModuleButton
            title="Movimientos"
            active={currentModule === "movements"}
            onPress={() => setCurrentModule("movements")}
          />
        </View>

        {currentModule === "product" ? (
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Agregar / Actualizar producto</Text>
            <LabeledInput label="Nombre">
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Ej. Frijol 1kg"
                placeholderTextColor="#6b8f7a"
                style={styles.input}
              />
            </LabeledInput>

            <LabeledInput label="Categoría">
              <View style={styles.pickerWrap}>
                <Picker selectedValue={category} onValueChange={setCategory}>
                  {CATEGORIES.map((item) => (
                    <Picker.Item key={item} label={item} value={item} />
                  ))}
                </Picker>
              </View>
            </LabeledInput>

            <View style={styles.row}>
              <View style={styles.col}>
                <LabeledInput label="Precio">
                  <TextInput
                    value={price}
                    onChangeText={setPrice}
                    keyboardType="numeric"
                    placeholder="0.00"
                    placeholderTextColor="#6b8f7a"
                    style={styles.input}
                  />
                </LabeledInput>
              </View>
              <View style={styles.col}>
                <LabeledInput label="Stock">
                  <TextInput
                    value={stock}
                    onChangeText={setStock}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor="#6b8f7a"
                    style={styles.input}
                  />
                </LabeledInput>
              </View>
            </View>

            <PrimaryButton title="Guardar producto" onPress={onSaveProduct} />
          </View>
        ) : null}

        {currentModule === "sale" ? (
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Registrar venta</Text>

            <LabeledInput label="Producto">
              <View style={styles.pickerWrap}>
                <Picker
                  selectedValue={saleProductId}
                  onValueChange={setSaleProductId}
                >
                  {products.map((item) => (
                    <Picker.Item
                      key={item.id}
                      label={`${item.name} (Stock: ${item.stock})`}
                      value={item.id}
                    />
                  ))}
                </Picker>
              </View>
            </LabeledInput>

            <LabeledInput label="Cantidad">
              <TextInput
                value={saleQty}
                onChangeText={setSaleQty}
                keyboardType="numeric"
                placeholder="1"
                placeholderTextColor="#6b8f7a"
                style={styles.input}
              />
            </LabeledInput>

            <PrimaryButton title="Registrar venta" onPress={onSale} />
          </View>
        ) : null}

        {currentModule === "inventory" ? (
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Inventario</Text>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar producto o categoría..."
              placeholderTextColor="#6b8f7a"
              style={styles.input}
            />

            {filteredProducts.length === 0 ? (
              <Text style={styles.empty}>No hay productos para mostrar.</Text>
            ) : (
              filteredProducts.map((item) => {
                const lowStock = item.stock <= LOW_STOCK_LIMIT;
                return (
                  <View key={item.id} style={styles.inventoryItem}>
                    <View style={styles.inventoryMain}>
                      <Text style={styles.itemName}>{item.name}</Text>
                      <Text style={styles.itemMeta}>{item.category}</Text>
                      <Text style={styles.itemMeta}>
                        {formatCurrency(item.price)} · Stock: {item.stock}
                      </Text>
                    </View>

                    <View style={styles.inventoryActions}>
                      <Text
                        style={[
                          styles.badge,
                          lowStock ? styles.badgeLow : styles.badgeOk,
                        ]}
                      >
                        {lowStock ? "Bajo" : "OK"}
                      </Text>
                      <TouchableOpacity
                        style={styles.deleteButton}
                        onPress={() => removeProduct(item.id)}
                      >
                        <Text style={styles.deleteButtonText}>Eliminar</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        ) : null}

        {currentModule === "movements" ? (
          <View style={styles.panel}>
            <View style={styles.panelHeaderRow}>
              <Text style={styles.panelTitle}>Movimientos recientes</Text>
              <TouchableOpacity
                style={styles.deleteButton}
                onPress={removeAllMovements}
              >
                <Text style={styles.deleteButtonText}>Borrar todos</Text>
              </TouchableOpacity>
            </View>
            {movements.length === 0 ? (
              <Text style={styles.empty}>Sin movimientos todavía.</Text>
            ) : (
              <FlatList
                scrollEnabled={false}
                data={movements.slice(0, 10)}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <View style={styles.moveItem}>
                    <View style={styles.moveMain}>
                      <Text style={styles.moveText}>{item.description}</Text>
                      <Text style={styles.moveDate}>
                        {new Date(item.date).toLocaleString("es-MX")}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.deleteButton}
                      onPress={() => removeMovement(item.id)}
                    >
                      <Text style={styles.deleteButtonText}>Eliminar</Text>
                    </TouchableOpacity>
                  </View>
                )}
              />
            )}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function ModuleButton({ title, active, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.moduleButton, active ? styles.moduleButtonActive : null]}
    >
      <Text
        style={[
          styles.moduleButtonText,
          active ? styles.moduleButtonTextActive : null,
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

function KpiCard({ label, value }) {
  return (
    <View style={styles.kpiCard}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>{value}</Text>
    </View>
  );
}

function LabeledInput({ label, children }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

function PrimaryButton({ title, onPress }) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.primaryButton}>
      <Text style={styles.primaryButtonText}>{title}</Text>
    </TouchableOpacity>
  );
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(amount || 0);
}

function createId() {
  return `${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
}

async function requestApi(path, options = {}, config = {}) {
  const includeAuth = config.includeAuth ?? true;
  const token = config.token;

  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (includeAuth && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const error = new Error(
      payload?.error || "Error de sincronización con backend.",
    );
    error.statusCode = response.status;
    throw error;
  }

  return payload;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f5fff9",
  },
  authContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  authCard: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#d7f5e1",
    backgroundColor: "#ffffff",
    padding: 16,
    gap: 10,
  },
  authLogo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignSelf: "center",
    borderWidth: 2,
    borderColor: "#d7f5e1",
    backgroundColor: "#f4fdf7",
    marginBottom: 4,
  },
  authTitle: {
    color: "#14532d",
    fontWeight: "800",
    fontSize: 22,
  },
  authSubtitle: {
    color: "#4b6358",
    fontSize: 14,
  },
  authHint: {
    color: "#4b6358",
    fontSize: 12,
    marginTop: 4,
  },
  welcomeSplash: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    backgroundColor: "#f5fff9",
  },
  welcomeTitle: {
    color: "#0f5132",
    fontSize: 38,
    fontWeight: "800",
    letterSpacing: 3,
    textAlign: "center",
  },
  welcomeSubtitle: {
    marginTop: 10,
    color: "#3f594d",
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    maxWidth: 300,
  },
  welcomeLogo: {
    marginTop: 24,
    width: 126,
    height: 126,
    borderRadius: 63,
    borderWidth: 3,
    borderColor: "rgba(22, 101, 52, 0.22)",
    backgroundColor: "#f4fdf7",
  },
  container: {
    padding: 16,
    paddingBottom: 24,
    gap: 12,
  },
  header: {
    backgroundColor: "#14532d",
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  headerBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerLogo: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: "#dcfce7",
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  headerTitle: {
    color: "#ffffff",
    fontWeight: "800",
    fontSize: 22,
  },
  headerSubtitle: {
    marginTop: 4,
    color: "#dcfce7",
    fontSize: 14,
  },
  logoutButton: {
    marginTop: 10,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#dcfce7",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  logoutButtonText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  modulesNav: {
    marginTop: 2,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  menuWelcomeBox: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d7f5e1",
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 18,
    alignItems: "center",
    gap: 10,
  },
  menuWelcomeTitle: {
    color: "#0f5132",
    fontWeight: "800",
    fontSize: 26,
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  menuWelcomeLogo: {
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 3,
    borderColor: "rgba(22, 101, 52, 0.22)",
    backgroundColor: "#f4fdf7",
  },
  menuWelcomeSubtitle: {
    color: "#3f594d",
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  moduleButton: {
    borderWidth: 1,
    borderColor: "#bdeacb",
    backgroundColor: "#f7fff9",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  moduleButtonActive: {
    backgroundColor: "#15803d",
    borderColor: "#15803d",
  },
  moduleButtonText: {
    color: "#14532d",
    fontWeight: "700",
    fontSize: 12,
  },
  moduleButtonTextActive: {
    color: "#ffffff",
  },
  kpiCard: {
    width: "48.5%",
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#d7f5e1",
    padding: 12,
  },
  kpiLabel: {
    color: "#4b6358",
    fontSize: 12,
    textTransform: "uppercase",
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  kpiValue: {
    marginTop: 6,
    color: "#14532d",
    fontWeight: "800",
    fontSize: 18,
  },
  panel: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d7f5e1",
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  panelTitle: {
    color: "#14532d",
    fontWeight: "800",
    fontSize: 17,
  },
  panelHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  field: {
    gap: 6,
  },
  label: {
    color: "#14532d",
    fontSize: 13,
    fontWeight: "700",
  },
  input: {
    borderWidth: 1,
    borderColor: "#c7ecd5",
    borderRadius: 12,
    backgroundColor: "#fbfffd",
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#0b1a14",
  },
  pickerWrap: {
    borderWidth: 1,
    borderColor: "#c7ecd5",
    borderRadius: 12,
    backgroundColor: "#fbfffd",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    gap: 10,
  },
  col: {
    flex: 1,
  },
  primaryButton: {
    marginTop: 2,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
    backgroundColor: "#15803d",
  },
  primaryButtonText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 15,
  },
  empty: {
    color: "#4b6358",
    fontSize: 14,
    paddingVertical: 8,
  },
  inventoryItem: {
    borderWidth: 1,
    borderColor: "#d7f5e1",
    borderRadius: 12,
    backgroundColor: "#fcfffd",
    padding: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  inventoryMain: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    color: "#0b1a14",
    fontWeight: "800",
    fontSize: 15,
  },
  itemMeta: {
    color: "#4b6358",
    fontSize: 13,
  },
  inventoryActions: {
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: 8,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: "800",
    overflow: "hidden",
  },
  badgeOk: {
    color: "#166534",
    backgroundColor: "#dcfce7",
  },
  badgeLow: {
    color: "#854d0e",
    backgroundColor: "#fef9c3",
  },
  deleteButton: {
    borderWidth: 1,
    borderColor: "#ef4444",
    borderRadius: 8,
    backgroundColor: "#fff1f1",
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  deleteButtonText: {
    color: "#b91c1c",
    fontWeight: "700",
    fontSize: 12,
  },
  moveItem: {
    borderWidth: 1,
    borderColor: "#d7f5e1",
    borderRadius: 12,
    backgroundColor: "#f7fff9",
    padding: 10,
    marginBottom: 8,
    gap: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  moveMain: {
    flex: 1,
    gap: 4,
  },
  moveText: {
    color: "#0b1a14",
    fontSize: 13,
  },
  moveDate: {
    color: "#4b6358",
    fontSize: 12,
  },
});
