require("dotenv").config();
const express = require("express");
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET
const cors = require("cors");
const pool = require("./db");
const app = express();
const PORT = process.env.PORT || 5000;
app.use(cors());
app.use(express.json());

app.post("/api/login", async (req, res) => {
  const { correo, password, contrasena } = req.body;
  const passIngresada = contrasena || password;

  try {
    // 1. Buscar el usuario
    const resultado = await pool.query("SELECT * FROM usuarios WHERE correo = $1", [correo]);
    if (resultado.rows.length === 0) {
      return res.status(400).json({ success: false, message: "Usuario no encontrado." });
    }

    const usuario = resultado.rows[0];

    // 2. COMPARAR CONTRASEÑA ENCRIPTADA 🔐
    const passwordCorrecta = await bcrypt.compare(passIngresada, usuario.contrasena);
    if (!passwordCorrecta) {
      return res.status(400).json({ success: false, message: "Contraseña incorrecta." });
    }

    // 3. GENERAR TOKEN 🎟️
    const token = jwt.sign(
      { id: usuario.id, correo: usuario.correo },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      success: true,
      message: "Inicio de sesión exitoso",
      usuario: { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo },
      token: token
    });

  } catch (error) {
    console.error("Error en login:", error);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
});

app.get("/api/contactos/:usuarioId", async (req, res) => {
  const { usuarioId } = req.params;
  try {
    const resultado = await pool.query(
      "SELECT * FROM contactos WHERE usuario_id = $1 ORDER BY id DESC",
      [usuarioId],
    );
    res.json({ success: true, contactos: resultado.rows });
  } catch (err) {
    console.error("Error al obtener contactos:", err.message);
    res.status(500).json({ success: false, message: "Error en el servidor" });
  }
});

app.post("/api/contactos", async (req, res) => {
  const { usuario_id, nombre, telefono, relacion } = req.body;
  try {
    const nuevoContacto = await pool.query(
      "INSERT INTO contactos (usuario_id, nombre, telefono, relacion) VALUES ($1, $2, $3, $4) RETURNING *",
      [usuario_id, nombre, telefono, relacion],
    );
    res.json({ success: true, contacto: nuevoContacto.rows[0] });
  } catch (err) {
    console.error("Error al insertar contacto:", err.message);
    res.status(500).json({ success: false, message: "Error en el servidor" });
  }
});

app.put("/api/contactos/:id", async (req, res) => {
  const { id } = req.params;
  const { nombre, telefono, relacion } = req.body;
  try {
    await pool.query(
      "UPDATE contactos SET nombre = $1, telefono = $2, relacion = $3 WHERE id = $4",
      [nombre, telefono, relacion, id],
    );
    res.json({
      success: true,
      message: "Contacto modificado en la base de datos",
    });
  } catch (err) {
    console.error("Error al actualizar contacto:", err.message);
    res.status(500).json({ success: false, message: "Error en el servidor" });
  }
});

app.delete("/api/contactos/:id", async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query("DELETE FROM contactos WHERE id = $1", [id]);
    res.json({
      success: true,
      message: "Contacto eliminado de la base de datos",
    });
  } catch (err) {
    console.error("Error al eliminar contacto:", err.message);
    res.status(500).json({ success: false, message: "Error en el servidor" });
  }
});

app.post("/api/panico", async (req, res) => {
  const { usuario_id, latitud, longitud } = req.body;
  if (isNaN(latitud) || isNaN(longitud)) {
    return res.status(400.0).json({ error: "La ubicación aún se está cargando. Espera un momento." });
  }
  console.log("Datos recibidos del frontend:", req.body);
  try {
    await pool.query(
      "INSERT INTO historial_alertas (usuario_id, tipo, descripcion, estado) VALUES ($1, 'Pánico', 'El botón de pánico ha sido activado por la usuaria.', 'Activo')",
      [usuario_id],
    );
    const latNum = parseFloat(latitud) || 0.0;
    const lonNum = parseFloat(longitud) || 0.0;
    await pool.query(
      "INSERT INTO ubicaciones (usuario_id, latitud, longitud) VALUES ($1, $2, $3)",
      [usuario_id, latNum, lonNum],
    );
    res.json({
      success: true,
      message:
        "¡Alerta registrada y ubicación guardada con éxito en la base de datos!",
    });
  } catch (err) {
    console.error("Error al procesar el botón de pánico:", err.message);
    res
      .status(500)
      .json({ success: false, message: "Error interno al procesar la alerta" });
  }
});

app.get("/api/historial/:usuarioId", async (req, res) => {
  const { usuarioId } = req.params;
  try {
    const resultado = await pool.query(
      "SELECT * FROM historial_alertas WHERE usuario_id = $1 ORDER BY id DESC",
      [usuarioId],
    );
    res.json({ success: true, historial: resultado.rows });
  } catch (err) {
    console.error("Error al obtener el historial:", err.message);
    res
      .status(500)
      .json({ success: false, message: "Error interno en el servidor" });
  }
});

app.get("/api/ubicacion/ultima/:usuarioId", async (req, res) => {
  const { usuarioId } = req.params;
  try {
    const resultado = await pool.query(
      "SELECT * FROM ubicaciones WHERE usuario_id = $1 ORDER BY id DESC LIMIT 1",
      [usuarioId],
    );
    if (resultado.rows.length > 0) {
      res.json({ success: true, ubicacion: resultado.rows[0] });
    } else {
      res.json({
        success: false,
        message: "No hay ubicaciones registradas aún.",
      });
    }
  } catch (err) {
    console.error("Error al obtener la ubicación:", err.message);
    res.status(500).json({ success: false, message: "Error en el servidor" });
  }
});

app.post("/api/usuario/actualizar/:id", async (req, res) => {
  const { id } = req.params;
  const { nombre, correo, foto } = req.body;
  try {
    const resultado = await pool.query(
      "UPDATE usuarios SET nombre = $1, correo = $2, foto = $3 WHERE id = $4 RETURNING id, nombre, correo, foto",
      [nombre, correo, foto, id],
    );
    if (resultado.rows.length > 0) {
      res.json({
        success: true,
        message: "Perfil actualizado",
        user: resultado.rows[0],
      });
    } else {
      res
        .status(404)
        .json({ success: false, message: "Usuario no encontrado" });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error interno" });
  }
});

app.post("/api/registro", async (req, res) => {
  const { nombre, correo, password, contrasena, telefono } = req.body;
  const passParaGuardar = contrasena || password;

  try {
    // 1. Validar si ya existe el correo
    const existe = await pool.query("SELECT * FROM usuarios WHERE correo = $1", [correo]);
    if (existe.rows.length > 0) {
      return res.status(400).json({ success: false, message: "Este correo ya está registrado." });
    }

    // 2. ENCRIPTAR LA CONTRASEÑA 🔐
    const salt = await bcrypt.genSalt(10);
    const passwordEncriptada = await bcrypt.hash(passParaGuardar, salt);

    // 3. Guardar en la Base de Datos con la contraseña encriptada
    const nuevoUsuario = await pool.query(
      "INSERT INTO usuarios (nombre, correo, contrasena) VALUES ($1, $2, $3) RETURNING id, nombre, correo",
      [nombre, correo, passwordEncriptada]
    );

    const usuarioCreado = nuevoUsuario.rows[0];

    // 4. GENERAR EL TOKEN JWT 🎟️ (Válido por 7 días)
    const token = jwt.sign(
      { id: usuarioCreado.id, correo: usuarioCreado.correo },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    // 5. Responder con el usuario Y el token
    return res.json({
      success: true,
      message: "Usuario registrado con éxito",
      usuario: usuarioCreado,
      token: token // <--- Enviamos el token al frontend
    });

  } catch (error) {
    console.error("Error en registro:", error);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor Backend corriendo en el puerto ${PORT}`);
});
