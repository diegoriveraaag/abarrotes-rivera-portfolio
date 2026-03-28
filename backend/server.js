const express = require("express");
const cors = require("cors");
const path = require("path");
const crypto = require("crypto");
const sqlite3 = require("sqlite3").verbose();

const PORT = process.env.PORT || 4000;
const LOW_STOCK_LIMIT = 5;

const dbPath = path.join(__dirname, "abarrotes.db");
const db = new sqlite3.Database(dbPath);
const sessions = new Map();

const app = express();
app.use(cors());
app.use(express.json());

function run(query, params = []) {
  return new Promise((resolve, reject) => {
    db.run(query, params, function onRun(err) {
      if (err) {
        reject(err);
        return;
      }
      resolve(this);
    });
  });
}

function all(query, params = []) {
  return new Promise((resolve, reject) => {
    db.all(query, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(rows);
    });
  });
}

function get(query, params = []) {
  return new Promise((resolve, reject) => {
    db.get(query, params, (err, row) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(row);
    });
  });
}

function createId() {
  return `${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

async function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) {
    return false;
  }

  const [salt, key] = storedHash.split(":");
  const candidateHash = await hashPassword(password, salt);
  const candidateKey = candidateHash.split(":")[1];

  return crypto.timingSafeEqual(
    Buffer.from(key, "hex"),
    Buffer.from(candidateKey, "hex"),
  );
}

function createSession(user) {
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  sessions.set(token, {
    id: user.id,
    name: user.name,
    username: user.username,
    createdAt: now,
    expiresAt: now + 1000 * 60 * 60 * 12,
  });
  return token;
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length)
    : "";

  if (!token) {
    res.status(401).json({ error: "Falta token de autenticación." });
    return;
  }

  const session = sessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    sessions.delete(token);
    res.status(401).json({ error: "Sesión inválida o expirada." });
    return;
  }

  req.user = session;
  next();
}

async function bootstrap() {
  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      passwordHash TEXT NOT NULL,
      createdAt TEXT NOT NULL
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      stock INTEGER NOT NULL
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS movements (
      id TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      saleAmount REAL NOT NULL,
      date TEXT NOT NULL
    )
  `);

  const usersCountRow = await get("SELECT COUNT(*) AS total FROM users");
  if (usersCountRow.total === 0) {
    const passwordHash = await hashPassword("admin123");
    await run(
      "INSERT INTO users (id, name, username, passwordHash, createdAt) VALUES (?, ?, ?, ?, ?)",
      [
        createId(),
        "Administrador",
        "admin",
        passwordHash,
        new Date().toISOString(),
      ],
    );
  }

  const countRow = await get("SELECT COUNT(*) AS total FROM products");
  if (countRow.total === 0) {
    const seedProducts = [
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
    ];

    for (const item of seedProducts) {
      await run(
        "INSERT INTO products (id, name, category, price, stock) VALUES (?, ?, ?, ?, ?)",
        [item.id, item.name, item.category, item.price, item.stock],
      );
    }
  }
}

async function getState() {
  const products = await all(
    "SELECT id, name, category, price, stock FROM products ORDER BY name ASC",
  );
  const movements = await all(
    "SELECT id, description, saleAmount, date FROM movements ORDER BY date DESC LIMIT 30",
  );

  return {
    products,
    movements,
    meta: {
      lowStockLimit: LOW_STOCK_LIMIT,
      updatedAt: new Date().toISOString(),
    },
  };
}

async function addMovement(description, saleAmount = 0) {
  await run(
    "INSERT INTO movements (id, description, saleAmount, date) VALUES (?, ?, ?, ?)",
    [createId(), description, saleAmount, new Date().toISOString()],
  );
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/branding/logo", (_req, res) => {
  const logoPath = path.join(__dirname, "..", "logo-abarrotes-rivera.png");
  res.sendFile(logoPath, (error) => {
    if (error) {
      res.status(404).json({ error: "Logo no encontrado." });
    }
  });
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const username = String(req.body?.username || "")
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || "");

    if (!username || !password) {
      res.status(400).json({ error: "Usuario y contraseña son requeridos." });
      return;
    }

    const user = await get(
      "SELECT id, name, username, passwordHash FROM users WHERE lower(username) = lower(?)",
      [username],
    );

    if (!user) {
      res.status(401).json({ error: "Credenciales inválidas." });
      return;
    }

    const isValidPassword = await verifyPassword(password, user.passwordHash);
    if (!isValidPassword) {
      res.status(401).json({ error: "Credenciales inválidas." });
      return;
    }

    const token = createSession(user);
    const state = await getState();
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
      },
      state,
    });
  } catch (error) {
    res.status(500).json({ error: "No se pudo iniciar sesión." });
  }
});

app.get("/api/state", requireAuth, async (_req, res) => {
  try {
    const state = await getState();
    res.json(state);
  } catch (error) {
    res.status(500).json({ error: "No se pudo obtener el estado." });
  }
});

app.post("/api/products", requireAuth, async (req, res) => {
  try {
    const { name, category, price, stock } = req.body;
    const parsedPrice = Number(price);
    const parsedStock = Number(stock);

    if (
      !name ||
      !category ||
      Number.isNaN(parsedPrice) ||
      Number.isNaN(parsedStock)
    ) {
      res.status(400).json({ error: "Datos de producto inválidos." });
      return;
    }

    const normalizedName = String(name).trim();
    const existing = await get(
      "SELECT id, name FROM products WHERE lower(name) = lower(?)",
      [normalizedName],
    );

    if (existing) {
      await run(
        "UPDATE products SET category = ?, price = ?, stock = ? WHERE id = ?",
        [category, parsedPrice, parsedStock, existing.id],
      );
      await addMovement(`Actualizaste producto: ${existing.name}`);
    } else {
      await run(
        "INSERT INTO products (id, name, category, price, stock) VALUES (?, ?, ?, ?, ?)",
        [createId(), normalizedName, category, parsedPrice, parsedStock],
      );
      await addMovement(`Agregaste producto: ${normalizedName}`);
    }

    res.json(await getState());
  } catch (error) {
    res.status(500).json({ error: "No se pudo guardar el producto." });
  }
});

app.post("/api/sales", requireAuth, async (req, res) => {
  try {
    const { productId, qty } = req.body;
    const parsedQty = Number(qty);

    if (!productId || Number.isNaN(parsedQty) || parsedQty <= 0) {
      res.status(400).json({ error: "Datos de venta inválidos." });
      return;
    }

    const product = await get(
      "SELECT id, name, price, stock FROM products WHERE id = ?",
      [productId],
    );

    if (!product) {
      res.status(404).json({ error: "Producto no encontrado." });
      return;
    }

    if (product.stock < parsedQty) {
      res
        .status(400)
        .json({ error: "No hay stock suficiente para esta venta." });
      return;
    }

    await run("UPDATE products SET stock = stock - ? WHERE id = ?", [
      parsedQty,
      product.id,
    ]);
    const amount = parsedQty * product.price;
    await addMovement(
      `Venta: ${parsedQty} x ${product.name} ($${amount.toFixed(2)})`,
      amount,
    );

    res.json(await getState());
  } catch (error) {
    res.status(500).json({ error: "No se pudo registrar la venta." });
  }
});

app.delete("/api/products/:id", requireAuth, async (req, res) => {
  try {
    const product = await get("SELECT id, name FROM products WHERE id = ?", [
      req.params.id,
    ]);

    if (!product) {
      res.status(404).json({ error: "Producto no encontrado." });
      return;
    }

    await run("DELETE FROM products WHERE id = ?", [product.id]);
    await addMovement(`Eliminaste producto: ${product.name}`);
    res.json(await getState());
  } catch (error) {
    res.status(500).json({ error: "No se pudo eliminar el producto." });
  }
});

app.delete("/api/movements/:id", requireAuth, async (req, res) => {
  try {
    const movement = await get("SELECT id FROM movements WHERE id = ?", [
      req.params.id,
    ]);

    if (!movement) {
      res.status(404).json({ error: "Movimiento no encontrado." });
      return;
    }

    await run("DELETE FROM movements WHERE id = ?", [movement.id]);
    res.json(await getState());
  } catch (error) {
    if (error?.code === "SQLITE_BUSY") {
      res.status(409).json({
        error:
          "La base está en uso por otra aplicación (por ejemplo DB Browser). Cierra esa app e inténtalo de nuevo.",
      });
      return;
    }

    res.status(500).json({ error: "No se pudo eliminar el movimiento." });
  }
});

app.delete("/api/movements", requireAuth, async (_req, res) => {
  try {
    await run("DELETE FROM movements");
    res.json(await getState());
  } catch (error) {
    if (error?.code === "SQLITE_BUSY") {
      res.status(409).json({
        error:
          "La base está en uso por otra aplicación (por ejemplo DB Browser). Cierra esa app e inténtalo de nuevo.",
      });
      return;
    }

    res.status(500).json({ error: "No se pudieron eliminar los movimientos." });
  }
});

async function startServer(port) {
  try {
    const server = app.listen(port, () => {
      console.log(`API de abarrotes en http://localhost:${port}`);
    });

    server.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        console.error(
          `Puerto ${port} ocupado. Cierra el proceso que lo usa y vuelve a iniciar la API.`,
        );
        process.exit(1);
      } else {
        console.error("Error al iniciar el servidor:", err);
        process.exit(1);
      }
    });
  } catch (error) {
    console.error("No se pudo iniciar el servidor:", error);
    process.exit(1);
  }
}

bootstrap()
  .then(() => {
    startServer(PORT);
  })
  .catch((error) => {
    console.error("No se pudo inicializar la base de datos:", error);
    process.exit(1);
  });
